import { test } from "node:test";
import assert from "node:assert/strict";
import { readInstrument } from "../ui/instrument.mjs";

const row = { accession: "TRAINING-01" };
const schema = {
  testCode: "TRAIN",
  fields: [
    {
      code: "COUNT",
      system: "LOCAL",
      label: "Count",
      unit: "10^9/L",
      resultType: "numeric",
    },
  ],
};
function message({
  accession = row.accession,
  testCode = schema.testCode,
  unit = String.raw`10\S\9/L`,
  status = "F",
} = {}) {
  return [
    String.raw`MSH|^~\&|TEST||||20261126||ORU^R01|MSG|P|2.5`,
    ["OBR", "1", "", accession, testCode].join("|"),
    [
      "OBX",
      "1",
      "NM",
      "COUNT^Count^LOCAL",
      "",
      "7",
      unit,
      "",
      "",
      "",
      "",
      status,
    ].join("|"),
  ].join("\r");
}
test("HL7 escaped unit matches the catalog value", () => {
  assert.deepEqual(readInstrument(message(), row, schema, [""]).answers, ["7"]);
});
test("wrong specimen, assay, units and preliminary values cannot enter the draft", () => {
  for (const change of [
    { accession: "OTHER" },
    { testCode: "OTHER" },
    { unit: "g/L" },
    { status: "P" },
  ]) {
    assert.throws(() => readInstrument(message(change), row, schema, [""]));
  }
});
