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
const { id, error } = await invoke("order", { accession, test, facility });
assert.ok(id, error);
let revision = 1;
async function change(action, stage, extra = {}, token = operator) {
  const endpoint = ["accept", "return"].includes(action) ? "review" : "advance";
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
await change("hold", "held", { note: "Synthetic check" });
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
await change("return", "held", { note: "Synthetic correction" }, reviewer);
await change("claim", "running");
await change("handoff", "handoff", {
  ...entry,
  result: "Corrected synthetic test result",
});
await change("accept", "completed", {}, reviewer);
const { rows, count } = await invoke("history", { id, limit: 25 });
assert.equal(count, revision);
assert.notEqual(rows[0].actor_id, rows[1].actor_id);
console.log(
  accession +
    " passed ordering, reception, concurrent claims, hold, draft, correction, review and history.",
);
