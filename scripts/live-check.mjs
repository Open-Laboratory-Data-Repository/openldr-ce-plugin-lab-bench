import assert from "node:assert/strict";

// The check leaves one clearly named specimen in the running development Studio.
const origin = "http://127.0.0.1:3000";
const {
  BENCH_TEST: test,
  BENCH_FACILITY: facility,
  BENCH_REVIEWER_TOKEN: reviewer,
  BENCH_OPERATOR_TOKEN: operator,
} = process.env;
if (!test || !facility || !reviewer)
  throw Error(
    "Set BENCH_TEST, BENCH_FACILITY and BENCH_REVIEWER_TOKEN. Use a synthetic narrative test without result parameters.",
  );
async function invoke(entrypoint, input, token = operator) {
  const response = await fetch(origin + "/api/plugins/lab-bench/broker", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ op: { kind: "invoke", entrypoint, input } }),
  });
  const envelope = await response.json();
  assert.equal(envelope.ok, true, envelope.error);
  return envelope.data;
}
const accession = "BENCH-QA-" + Date.now();
const genderOptions = await invoke("directory", { kind: "administrative-gender" });
const gender = genderOptions.rows?.find((row) => row.code === "female")?.code;
assert.ok(gender, "CE must supply a registration sex choice");
const patient = await invoke("registration", {
  facility,
  identifier: accession,
  gender,
  given: "Synthetic",
  family: "Workflow",
  birthDate: "2000-01-01",
});
assert.ok(patient.ref, patient.error);
const registered = await invoke("patient_profile", { patientRef: patient.ref });
// CE projects FHIR Patient.gender into its warehouse sex column.
assert.equal(registered.sex, "F");
const order = { accession, tests: [test], facility, patientRef: patient.ref };
if (process.env.BENCH_SECOND_TEST)
  order.tests.push(process.env.BENCH_SECOND_TEST);
const { id, error, caseId, lines } = await invoke("order", order);
assert.ok(id, error);
assert.equal(lines.length, order.tests.length);
const detail = await invoke("case_detail", { id: caseId });
assert.equal(detail.order.patient_ref, patient.ref);
assert.equal(detail.lines.length, lines.length);
assert.match((await invoke("order", order)).error, /already exists/i);
let revision = 1;
async function change(action, stage, extra = {}, token = operator) {
  const endpoint = ["accept", "return", "amend"].includes(action)
    ? "review"
    : "advance";
  const answer = await invoke(
    endpoint,
    { id, revision, action, ...extra },
    token,
  );
  assert.equal(answer.stage, stage, answer.error);
  revision++;
}
await change("arrive", "received");
const races = await Promise.all(
  [1, 2].map(() => invoke("advance", { id, revision, action: "claim" })),
);
assert.equal(races.filter((r) => r.stage === "running").length, 1);
revision++;
await change("hold", "held", {
  reasonChoice: { code: "OTHER", detail: "Synthetic check" },
});
await change("claim", "running");
const form = await invoke("result_form", { id });
assert.equal(
  form.fields?.length,
  0,
  "Choose a test without configured parameters for this check.",
);
const entry = {
  signature: form.signature,
  answers: [],
  result: "Synthetic test result",
};
await change("save_draft", "running", entry);
await change("handoff", "handoff", entry);
await change(
  "return",
  "held",
  { reasonChoice: { code: "OTHER", detail: "Synthetic correction" } },
  reviewer,
);
await change("claim", "running");
await change("handoff", "handoff", {
  ...entry,
  result: "Corrected synthetic test result",
});
const selfReview = await invoke("review", { id, revision, action: "accept" });
assert.ok(selfReview.error);
await change("accept", "completed", {}, reviewer);
const { rows, count } = await invoke("history", { id, limit: 25 });
assert.equal(count, revision);
assert.notEqual(rows[0].actor_id, rows[1].actor_id);
async function issue(edition) {
  const published = await invoke("release", { id, revision }, reviewer);
  assert.equal(published.edition, edition, published.error);
  const specimen = await invoke("specimen", { id });
  revision = specimen.row.revision;
  const profile = await invoke("patient_profile", { patientRef: patient.ref });
  assert.ok(specimen.row.created_at);
  assert.equal(Date.parse(profile.lastRequestAt), Date.parse(specimen.row.created_at));
  const signed = await invoke("edition_latest", { id });
  assert.equal(signed.report_id, published.reportId);
  return signed;
}
const first = await issue(1);
await change("amend", "running", {
  reasonChoice: { code: "OTHER", detail: "Synthetic amendment" },
});
await change("handoff", "handoff", {
  ...entry,
  result: "Amended synthetic result",
});
await change("accept", "completed", {}, reviewer);
const second = await issue(2);
assert.equal(first.report_id, second.report_id);
assert.notEqual(first.id, second.id);
const original = await invoke("report_detail", { id: first.id });
assert.equal(original.superseded_by, second.id);
assert.equal(original.result_text, first.result_text);
assert.deepEqual(original.snapshot, first.snapshot);
assert.equal(second.result_text, "Amended synthetic result");
console.log(
  accession +
    " passed patient registration, requisition, reception, concurrent claims, corrections, independent review and two report editions.",
);
