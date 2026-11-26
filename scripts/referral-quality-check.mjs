import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const {
  BENCH_FACILITY,
  BENCH_DESTINATION_FACILITY,
  BENCH_PATIENT_REF,
  BENCH_TEST,
  BENCH_OPERATOR_TOKEN,
  BENCH_REVIEWER_TOKEN: t,
} = process.env;
if (
  ![
    BENCH_FACILITY,
    BENCH_DESTINATION_FACILITY,
    BENCH_PATIENT_REF,
    BENCH_TEST,
    t,
  ].every(Boolean)
)
  throw Error(
    "Set both training facility IDs, BENCH_PATIENT_REF, BENCH_TEST and BENCH_REVIEWER_TOKEN.",
  );
async function call(entrypoint, input, token = BENCH_OPERATOR_TOKEN) {
  const response = await fetch(
    "http://127.0.0.1:3000/api/plugins/lab-bench/broker",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({ op: { kind: "invoke", entrypoint, input } }),
    },
  );
  const envelope = await response.json();
  if (!response.ok || !envelope.ok || envelope.data?.error)
    throw Error(envelope.data?.error || envelope.error || entrypoint);
  return envelope.data;
}
const stamp = randomUUID().slice(0, 8),
  a = { id: BENCH_FACILITY },
  b = { id: BENCH_DESTINATION_FACILITY },
  p = { ref: BENCH_PATIENT_REF },
  test = { code: BENCH_TEST };
const id = (
  await call("receive", {
    accession: "TRANSFER-" + stamp,
    facility: a.id,
    patientRef: p.ref,
    test: test.code,
  })
).id;
await call("referral", {
  id,
  revision: 1,
  action: "dispatch",
  destination: b.id,
  reasonChoice: { code: "CONFIRM" },
  tracking: "TRAIN-" + stamp,
});
const packet = await call("referral_export", { id });
await assert.rejects(
  () =>
    call("referral_receive", {
      packet,
      facility: a.id,
      patientRef: p.ref,
      test: test.code,
    }),
  /facility/,
);
const input = { packet, facility: b.id, patientRef: p.ref, test: test.code };
const dest = await call("referral_receive", input);
assert.equal((await call("referral_receive", input)).id, dest.id);
await call("referral", {
  id,
  revision: 2,
  action: "acknowledge",
  reference: dest.accession,
});
await call("advance", { id: dest.id, revision: 1, action: "arrive" });
await call("advance", { id: dest.id, revision: 2, action: "claim" });
const schema = await call("result_form", { id: dest.id });
await call("advance", {
  id: dest.id,
  revision: 3,
  action: "handoff",
  signature: schema.signature,
  answers: [],
  result: "Synthetic result returned by receiving laboratory.",
});
await call("review", { id: dest.id, revision: 4, action: "accept" }, t);
await call("release", { id: dest.id, revision: 5 }, t);
const result = await call("referral_edition", { id: dest.id });
await assert.rejects(
  () =>
    call("referral_apply", {
      id,
      revision: 3,
      packet: { ...result, referral: "wrong" },
    }),
  /does not match/,
);
const accepted = await call("referral_apply", {
  id,
  revision: 3,
  packet: result,
});
assert.equal(accepted.stage, "referral_returned");
assert.equal(
  (await call("referral_apply", { id, revision: 3, packet: result })).stage,
  "referral_returned",
);
console.log(
  "Dispatch, repeat receipt, destination order, independent release, return and duplicate return passed.",
);
const qc = await call("quality_create", {
  kind: "control",
  facility: a.id,
  test: test.code,
  name: "QC series " + stamp,
  unit: "training units",
  low: 90,
  high: 110,
  target: 100,
  deviation: 2,
});
for (let i = 0; i < 6; i++) {
  const v = [100, 99, 101, 102, 105, 106][i];
  const result = await call("quality_record", {
    id: qc.id,
    ticket: "r" + i,
    value: v,
    ...(i === 5 ? { paired: 94 } : {}),
  });
  if (i === 5) {
    assert.ok(result.statistics.flags.includes("2:2s"));
    assert.ok(result.statistics.flags.includes("R:4s"));
    await call("quality_close", {
      id: qc.id,
      reading: result.id,
      reasonChoice: {
        code: "OTHER",
        detail: "Training investigation recorded.",
      },
    });
  }
}
const s = await call("eqa_enrol", {
  name: "Studio proficiency " + stamp,
  provider: "Training provider",
  contact: "Training coordinator",
  facility: a.id,
});
const c = await call("eqa_new", {
  id: s.id,
  code: "Round " + stamp,
  received: new Date().toISOString().slice(0, 10),
});
let rev = 1;
const act = (action, extra = {}) =>
  call("eqa_save", { id: c.id, revision: rev++, action, ...extra });
await act("add", { test: test.code, value: 11, unit: "training units" });
await act("review");
await act("submit", { receipt: "Training submission receipt" });
await act("feedback", {
  feedback: [
    {
      test: test.code,
      target: 10,
      sd: 1,
      gradeChoice: { code: "OTHER", detail: "Training feedback" },
      corrective: true,
    },
  ],
});
await assert.rejects(() =>
  call("eqa_save", { id: c.id, revision: rev, action: "close" }),
);
await act("close", {
  reasonChoice: { code: "OTHER", detail: "Reviewed the calibration record." },
});
const cycle = await call("eqa_cycle", { id: c.id });
assert.equal(cycle.analytes[0].feedback.z, 1);
assert.equal(cycle.analytes[0].feedback.bias, 10);
console.log(
  "Sequential QC, same-run replicate, corrective action and EQA enrolment through closure passed.",
);
console.log(
  "Studio training references",
  "TRANSFER-" + stamp,
  "QC series " + stamp,
  "Studio proficiency " + stamp,
);
