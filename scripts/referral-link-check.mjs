import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

async function permissions() {
  const required = (key) => {
    assert.ok(process.env[key], "Missing " + key);
    return process.env[key];
  };
  const hub = new URL(required("BENCH_HUB_URL"));
  assert.ok(hub.protocol === "https:" || (hub.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(hub.hostname)));
  const tokens = ["BENCH_SPOKE_A_TOKEN", "BENCH_SPOKE_B_TOKEN", "BENCH_HUB_OPERATOR_TOKEN"].map(required);
  assert.equal(new Set(tokens).size, 3);
  const files = ["BENCH_DISPATCH_A_FILE", "BENCH_DISPATCH_B_FILE"].map(required);
  const packets = await Promise.all(files.map(async (file) => JSON.parse(await readFile(file, "utf8"))));
  assert.notEqual(packets[0].referral, packets[1].referral);
  assert.equal(packets[0].destination, packets[1].destination);

  async function broker(token, op) {
    const response = await fetch(new URL("/api/plugins/lab-bench/broker", hub), {
      method: "POST", redirect: "error", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({op}),
    });
    assert.ok(response.ok, "Broker unavailable");
    return response.json();
  }
  const invoke = (token, entrypoint, input) => broker(token, {kind: "invoke", entrypoint, input});
  const success = (result) => {
    assert.equal(result.ok, true);
    assert.ok(result.data && !result.data.error);
    return result.data;
  };
  success(await invoke(tokens[2], "overview", {}));
  for (const [index, packet] of packets.entries()) {
    assert.ok(["pending", "received"].includes(success(await invoke(tokens[index], "referral_link_submit", {packet})).state));
    assert.ok(["pending", "received", "released"].includes(success(await invoke(tokens[index], "referral_link_status", {referral: packet.referral})).state));
  }
  for (const index of [0, 1]) {
    const token = tokens[index];
    for (const referral of [packets[1-index].referral, randomBytes(32).toString("hex")]) {
      const result = await invoke(token, "referral_link_status", {referral});
      assert.equal(result.ok, true);
      assert.ok(result.data?.error === "Referral unavailable.");
      assert.equal(Object.keys(result.data).length, 1);
    }
    const clinical = await fetch(new URL("/api/patients", hub), {
      headers: { Authorization: "Bearer " + token }, redirect: "error",
    });
    assert.equal(clinical.status, 403);
    for (const entrypoint of ["overview", "patients", "queue", "specimen", "report_detail", "registration"]) {
      assert.equal((await invoke(token, entrypoint, {})).ok, false);
    }
    assert.equal((await broker(token, {kind:"storage.list", collection:"referrals", limit:1})).ok, false);
  }
}

try {
  assert.equal(process.argv[2], "permissions");
  await permissions();
  console.log("permissions PASS");
} catch {
  console.error("permissions FAIL");
  process.exitCode = 1;
}
