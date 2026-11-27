// Use an isolated hub with two bound sending accounts. Both dispatches must target its
// facility and use the same enabled local assay and patient birth date. BENCH_HUB_PATIENT_REF
// is the plugin reference returned by registration. BENCH_HUB_OTHER_TEST is a different,
// enabled local assay. The receipt scenario creates synthetic registrations and receipts.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import { checkReturn } from "./referral-return-check.mjs";

let scenario = "configuration";
async function run(mode) {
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
  if (mode === "receipt") {
    const facility = required("BENCH_HUB_FACILITY");
    const test = required("BENCH_HUB_TEST");
    const staff = (name, input) => invoke(tokens[2],name,input).then(success);
    const otherTest = required("BENCH_HUB_OTHER_TEST");
    scenario = "registration missing fields";
    const registration = {facility, given:"Fixture",family:"Referral",birthDate:packets[0].birthDate,identifier:"EX-"+randomBytes(10).toString("hex")};
    const register = (input) => invoke(tokens[2],"registration",input);
    assert.ok((await register({...registration,given:""})).data?.error);
    scenario = "registration retry and duplicate identifier";
    const newPatient = success(await register(registration));
    assert.equal(success(await register(registration)).ref,newPatient.ref);
    assert.ok((await register({...registration,family:"Different"})).data?.error);
    for (const order of ["file first", "link first", "simultaneous"]) {
      scenario = "receipt " + order;
      const referral = randomBytes(32).toString("hex");
      const packet = {...packets[0],referral};
      const match = {facility,patientRef:order === "link first" ? newPatient.ref : patient,test};
      const receive = () => staff("referral_receive",{...match,packet});
      const submit = (index) => invoke(tokens[index],"referral_link_submit",{packet:{...packets[index],referral}}).then(success);
      const status = (index) => invoke(tokens[index],"referral_link_status",{referral}).then(success);
      if (order === "file first") await receive();
      assert.deepEqual(await submit(0),{state:"pending"});
      assert.deepEqual(await submit(0),{state:"pending"});
      await submit(1);
      const rows = [];
      for (let offset=0; ;offset+=100) {
        const page = await staff("referral_link_pending",{facility,limit:100,offset});
        rows.push(...page.rows.filter(r=>r.packet.referral===referral));
        if (offset+page.rows.length>=page.count || !page.rows.length) break;
      }
      assert.equal(rows.length,2);
      const [a,b] = [0,1].map(i=>rows.find(r=>r.packet.source===packets[i].source));
      assert.ok(a && b && a.id!==b.id);
      const link = (r) => staff("referral_link_match",{...match,submission:r.id,revision:r.revision,confirmSender:true});
      const [linked,file] = order==="simultaneous" ? await Promise.all([link(a),receive()]) : [await link(a), await receive()];
      const wrongTest = await invoke(tokens[2],"referral_receive",{...match,test:otherTest,packet});
      assert.equal(wrongTest.data?.error,"Choose the matching catalog test or LOINC code.");
      const wrongPatient = await invoke(tokens[2],"referral_receive",{...match,patientRef:match.patientRef===patient ? newPatient.ref : patient,packet});
      assert.equal(wrongPatient.data?.error,"Referral already received with a different match.");
      for (const action of ["queue","requisitions"]) {
        const registerPage=await staff(action,{filters:{accession:file.accession},limit:10});
        assert.equal(registerPage.count,1);
        assert.equal(registerPage.rows[0].accession,file.accession);
      }
      assert.equal(linked.id,file.id);
      assert.equal(linked.caseId,file.caseId);
      assert.equal((await link(a)).id,file.id);
      const refused = await invoke(tokens[2],"referral_link_match",{...match,submission:b.id,revision:b.revision,confirmSender:true});
      assert.equal(refused.ok,true);
      assert.ok(["Another submission owns this receipt.","The dispatch differs from the received specimen."].includes(refused.data?.error));
      assert.deepEqual(await status(1),{state:"pending",referral});
      assert.deepEqual(await status(0),{state:"received",referral,accession:file.accession});
    }
    scenario = "second sending account receives its own accession";
    const referral = randomBytes(32).toString("hex");
    const packet = {...packets[1], referral};
    assert.deepEqual(success(await invoke(tokens[1], "referral_link_submit", {packet})), {state:"pending"});
    let submission;
    for (let offset = 0; !submission; offset += 100) {
      const page = await staff("referral_link_pending", {facility, limit:100, offset});
      submission = page.rows.find(row => row.packet.referral === referral);
      if (offset + page.rows.length >= page.count) break;
    }
    assert.ok(submission);
    const receipt = await staff("referral_link_match", {
      facility, patientRef:patient, test, submission:submission.id,
      revision:submission.revision, confirmSender:true,
    });
    assert.deepEqual(success(await invoke(tokens[1], "referral_link_status", {referral})),
      {state:"received", referral, accession:receipt.accession});
    assert.equal((await invoke(tokens[0], "referral_link_status", {referral})).data?.error, "Referral unavailable.");
    if (process.argv[2] === "all") console.log("Synthetic receipt " + receipt.id + " received; cross-account status denied");
    return;
  }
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

// This scenario temporarily changes a dedicated scratch connector. Use a dispatched,
// unmatched specimen and run only against a loopback spoke with synthetic data.
async function checkSend() {
  const required = (name) => {
    assert.ok(process.env[name], "Missing " + name);
    return process.env[name];
  };
  const spoke = new URL(required("BENCH_SPOKE_URL"));
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(spoke.hostname));
  const token = required("BENCH_SPOKE_OPERATOR_TOKEN");
  const id = required("BENCH_SPOKE_SPECIMEN");
  const connectorId = required("BENCH_SPOKE_CONNECTOR");
  const config = {
    baseUrl: required("BENCH_HUB_ORIGIN"),
    username: required("BENCH_HUB_USERNAME"),
    password: required("BENCH_SPOKE_A_TOKEN"),
  };
  const connectorPath = "/api/connectors/" + encodeURIComponent(connectorId);
  async function api(method, path, body) {
    const response = await fetch(new URL(path, spoke), {
      method, redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const raw = await response.text();
    assert.ok(!raw.includes(config.password) && !raw.includes(token));
    assert.ok(response.ok);
    return JSON.parse(raw);
  }
  const invoke = (entrypoint, bound) => api("POST", "/api/plugins/lab-bench/broker", {
    op: { kind: "invoke", entrypoint, input: { id }, connectorId: bound },
  });
  const sync = () => invoke("referral_link_sync", connectorId);
  const packet = async () => {
    const result = await invoke("referral_export");
    assert.equal(result.ok, true);
    assert.ok(result.data.referral);
    return result.data;
  };
  const initial = await packet();
  const original = await api("GET", connectorPath);
  assert.equal(original.enabled, true);
  assert.equal(original.allowedHost, new URL(config.baseUrl).hostname);
  const patch = (body) => api("PUT", connectorPath, body);
  scenario = "trusted route and repeated check";
  for (let i = 0; i < 2; i++) assert.equal((await sync()).data?.state, "pending");
  try {
    scenario = "different destination";
    await patch({ config: { ...config, baseUrl: "https://wrong-hub.invalid" } });
    assert.equal((await sync()).data?.error, "The approved connector differs from the saved route.");
    scenario = "invalid hub key";
    await patch({ config: { ...config, password: randomBytes(32).toString("hex") } });
    const denied = await sync();
    assert.equal(denied.data?.state, "attention");
    assert.match(denied.data.message, /HTTP (401|403)/);
    scenario = "repeated refusal preserves the revision and failure event";
    const specimen = async () => (await invoke("specimen")).data.row;
    const beforeRetry = await specimen();
    const failureCount = async () => {
      const history = await invoke("history");
      return history.data.rows.filter(event => event.action === "referral_check_failed").length;
    };
    const failures = await failureCount();
    assert.ok(failures > 0);
    assert.equal((await sync()).data?.state, "attention");
    const afterRetry = await specimen();
    assert.equal(afterRetry.revision, beforeRetry.revision);
    assert.deepEqual(afterRetry.referral.poll_problem, beforeRetry.referral.poll_problem);
    assert.equal(await failureCount(), failures);
    scenario = "disabled connector";
    await patch({enabled: false});
    const disabled = await sync();
    assert.equal(disabled.ok, false);
    assert.match(disabled.error, /disabled/);
    assert.deepEqual(await packet(), initial);
  } finally {
    await patch({config, enabled: true});
  }
  scenario = "restored route";
  assert.equal((await sync()).data?.state, "pending");
}

const modes = ["permissions", "receipt", "send", "returns"];
const mode = process.argv[2];
let current = mode;
try {
  assert.ok(mode === "all" || modes.includes(mode));
  if (mode === "all") {
    // Validate the whole fixture before a scenario creates a receipt or edits a connector.
    const keys = ["HUB_URL", "HUB_ORIGIN", "HUB_USERNAME", "SPOKE_URL", "HUB_FACILITY",
      "HUB_TEST", "HUB_OTHER_TEST", "HUB_PATIENT_REF", "DISPATCH_A_FILE", "DISPATCH_B_FILE",
      "SPOKE_CONNECTOR", "SPOKE_ROUTE", "SPOKE_SPECIMEN", "SPOKE_RETURN_SPECIMEN",
      "HUB_SPECIMEN", "POLL_WORKFLOW"];
    const tokens = ["SPOKE_A_TOKEN", "SPOKE_B_TOKEN", "HUB_OPERATOR_TOKEN",
      "SPOKE_OPERATOR_TOKEN", "POLL_TOKEN", "OTHER_POLL_TOKEN"];
    for (const key of [...keys, ...tokens]) assert.ok(process.env["BENCH_" + key]);
    assert.equal(new Set(tokens.map(key => process.env["BENCH_" + key])).size, tokens.length);
    assert.notEqual(new URL(process.env.BENCH_HUB_URL).origin, new URL(process.env.BENCH_SPOKE_URL).origin);
    assert.notEqual(process.env.BENCH_SPOKE_SPECIMEN, process.env.BENCH_SPOKE_RETURN_SPECIMEN);
  }
  for (current of mode === "all" ? modes : [mode]) {
    scenario = "configuration";
    if (current === "send") await checkSend();
    else if (current === "returns") await checkReturn();
    else await run(current);
    console.log(current + " PASS");
  }
  if (mode === "all") console.log("all PASS");
} catch {
  console.error((modes.includes(current) ? current : "configuration") + " " + scenario + " FAIL");
  process.exitCode = 1;
}
