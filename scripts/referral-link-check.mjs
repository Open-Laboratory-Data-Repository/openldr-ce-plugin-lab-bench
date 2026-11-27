import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

let scenario = "configuration";
async function permissions() {
  const required = (key) => {
    assert.ok(process.env[key], "Missing " + key);
    return process.env[key];
  };
  const hub = new URL(required("BENCH_HUB_URL"));
  assert.ok(hub.protocol === "https:" || (hub.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(hub.hostname)));
  const tokens = ["BENCH_SPOKE_A_TOKEN", "BENCH_SPOKE_B_TOKEN", "BENCH_HUB_OPERATOR_TOKEN"].map(required);
  assert.equal(new Set(tokens).size, 3);
  const patient = required("BENCH_HUB_PATIENT_REF");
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
  scenario = "hub operator positive control";
  success(await invoke(tokens[2], "overview", {}));
  for (const [index, packet] of packets.entries()) {
    scenario = "own submission and status";
    assert.ok(["pending", "received"].includes(success(await invoke(tokens[index], "referral_link_submit", {packet})).state));
    assert.ok(["pending", "received", "released"].includes(success(await invoke(tokens[index], "referral_link_status", {referral: packet.referral})).state));
  }
  for (const index of [0, 1]) {
    const token = tokens[index];
    scenario = "unavailable status equality";
    for (const referral of [packets[1-index].referral, randomBytes(32).toString("hex")]) {
      const result = await invoke(token, "referral_link_status", {referral});
      assert.equal(result.ok, true);
      assert.ok(result.data?.error === "Referral unavailable.");
      assert.equal(Object.keys(result.data).length, 1);
    }
    for (const [label, path] of [
      ["patient list", "/api/patients"],
      ["patient requests", "/api/patients/" + encodeURIComponent(patient) + "/requests"],
      ["reports", "/api/reports"],
    ]) {
      scenario = label + " denied";
      const clinical = await fetch(new URL(path, hub), {
        headers: { Authorization: "Bearer " + token }, redirect: "error",
      });
      assert.equal(clinical.status, 403);
    }
    for (const entrypoint of ["overview", "statistics", "patients", "queue", "specimen", "report_detail", "registration"]) {
      scenario = entrypoint + " permission denied";
      const result = await invoke(token, entrypoint, {});
      assert.equal(result.ok, false);
      assert.ok(result.error.startsWith("the action " + entrypoint + " of plugin lab-bench needs one of these permissions:"));
    }
    scenario = "direct storage denied";
    const storage = await broker(token, {kind:"storage.list", collection:"referrals", limit:1});
    assert.equal(storage.ok, false);
    assert.equal(storage.error, "operation storage.list is not open to a caller without the plugin's role");
  }
  scenario = "equal referral IDs across accounts";
  const first = randomBytes(32).toString("hex");
  const fresh = randomBytes(32).toString("hex");
  const submit = (index, referral) => invoke(tokens[index], "referral_link_submit", {packet: {...packets[index],referral}}).then(success);
  const status = () => invoke(tokens[0], "referral_link_status", {referral:first}).then(success);
  await submit(0, first);
  const before = await status();
  assert.deepEqual(await submit(1, first), await submit(1, fresh));
  assert.deepEqual(await status(), before);
}

try {
  assert.equal(process.argv[2], "permissions");
  await permissions();
  console.log("permissions PASS");
} catch {
  console.error("permissions " + scenario + " FAIL");
  process.exitCode = 1;
}
