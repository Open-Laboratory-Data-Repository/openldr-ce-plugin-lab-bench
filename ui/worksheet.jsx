import { readInstrument } from "./instrument.mjs";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Heading } from "./controls";
import { initialValue } from "./results";
import { invoke } from "./data";
import { readPacket, savePacket, worksheetKind } from "./packets";
export async function exportWorksheet(row, schema, answers, ranges, result) {
  const fields = await Promise.all(
    schema.fields.map(async (f, i) => {
      let choices = [];
      if (["coded", "multicoded"].includes(f.resultType)) {
        let offset = 0;
        while (true) {
          const p = await invoke("result_options", {
            id: row.id,
            index: i,
            offset,
          });
          const batch = p.contains || [];
          choices.push(...batch);
          offset += batch.length;
          if (batch.length < 30 || (p.total != null && offset >= p.total))
            break;
          if (offset >= 6000)
            throw Error(
              "This answer list is too large for an offline worksheet. Use Studio.",
            );
        }
      }
      return { ...f, choices };
    }),
  );
  await savePacket(
    {
      kind: worksheetKind,
      id: row.id,
      accession: row.accession,
      assay: row.assay,
      revision: row.revision,
      signature: schema.signature,
      fields,
      answers: fields.map((f, i) =>
        answers[i] === undefined
          ? initialValue(row, f, i, schema.signature, schema.legacySignature)
          : answers[i],
      ),
      ranges,
      result,
    },
    row.accession + "-worksheet",
  );
}
export function WorksheetImport({ row, schema, complete }) {
  const [error, fail] = useState(""),
    [packet, choose] = useState(null),
    [busy, wait] = useState(false);
  async function load(file) {
    try {
      choose(null);
      fail("");
      let p;
      if (/\.(hl7|oru)$/i.test(file?.name || "")) {
        if (file.size > 1024 * 1024)
          throw Error("Result message exceeds 1 MB.");
        const prior = schema.fields.map((f, i) =>
          initialValue(row, f, i, schema.signature, schema.legacySignature),
        );
        const data = readInstrument(await file.text(), row, schema, prior);
        p = {
          ...data,
          id: row.id,
          accession: row.accession,
          revision: row.revision,
          signature: schema.signature,
          result: row.draft?.result || row.result_text || "",
          ranges: row.draft?.ranges,
        };
      } else p = await readPacket(file, worksheetKind);
      if (
        p.id !== row.id ||
        p.accession !== row.accession ||
        p.revision !== row.revision ||
        p.signature !== schema.signature
      )
        throw Error(
          "The specimen, revision or result definition differs. Export a fresh worksheet.",
        );
      if (
        !Array.isArray(p.answers) ||
        p.answers.length !== schema.fields.length ||
        typeof p.result !== "string"
      )
        throw Error("Worksheet fields are incomplete.");
      choose(p);
    } catch (e) {
      fail(e.message);
    }
  }
  async function save() {
    try {
      wait(true);
      await invoke("advance", {
        id: row.id,
        revision: row.revision,
        action: "save_draft",
        answers: packet.answers,
        signature: schema.signature,
        ranges: packet.ranges,
        result: packet.result,
      });
      complete("Imported draft", row.id);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <>
      <Heading
        title="Import result worksheet"
        desc={row.accession + " · " + row.assay}
        items={[["Save imported draft", save, !packet || busy]]}
      />
      <div className="fields">
        <Label htmlFor="worksheet-file">Worksheet or HL7 result file</Label>
        <Input
          type="file"
          id="worksheet-file"
          accept=".json,.hl7,.oru"
          onChange={(e) => load(e.target.files[0])}
        />
      </div>
      {packet && (
        <dl className="sheet-rows measurements">
          {schema.fields.map((f, i) => (
            <div key={i}>
              <dt>{f.label}</dt>
              <dd>
                {Array.isArray(packet.answers[i])
                  ? packet.answers[i].map((v) => v.display || v.code).join(", ")
                  : String(packet.answers[i] ?? "")}
              </dd>
            </div>
          ))}
          {!schema.fields.length && (
            <div>
              <dt>Result</dt>
              <dd>{packet.result}</dd>
            </div>
          )}
        </dl>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
