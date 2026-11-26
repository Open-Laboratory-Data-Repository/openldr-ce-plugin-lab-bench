import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CodingSelect } from "../ui/option-picker";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { readPacket, reportKind, safeName, worksheetKind } from "../ui/packets";
import { Measurements, intervalLabel } from "../ui/measurements";
function save(p) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName(p.accession) + "-completed.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function Form({ p, update }) {
  function change(i, v) {
    const answers = [...p.answers];
    answers[i] = v;
    update({ ...p, answers });
  }
  return (
    <>
      <h2>{p.assay}</h2>
      <p>
        Accession {p.accession} · Revision {p.revision}
      </p>
      <div className="fields">
        {p.fields.map((f, i) => {
          const id = "a" + i,
            v = p.answers[i];
          let control;
          if (f.resultType === "coded" || f.resultType === "multicoded")
            control = (
              <CodingSelect
                id={id}
                label={f.label}
                options={f.choices}
                selected={v}
                multiple={f.resultType === "multicoded"}
                change={(values) => change(i, values)}
              />
            );
          else if (f.resultType === "boolean")
            control = (
              <Select
                value={v || "unset"}
                onValueChange={(x) => change(i, x === "unset" ? null : x)}
              >
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ["unset", "Unanswered"],
                    ["true", "Yes"],
                    ["false", "No"],
                  ].map(([v, t]) => (
                    <SelectItem key={v} value={v}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          else
            control = (
              <Input
                id={id}
                type={f.resultType === "date" ? "date" : "text"}
                value={v ?? ""}
                onChange={(e) => change(i, e.target.value)}
              />
            );
          return (
            <div className="fieldpair" key={i}>
              <Label htmlFor={id}>
                {f.label} {f.unit}
              </Label>
              <div>
                {control}
                {f.band && <small>{intervalLabel(f.band)}</small>}
              </div>
            </div>
          );
        })}
      </div>
      {!p.fields.length && (
        <>
          <Label htmlFor="result">Reported result</Label>
          <Textarea
            id="result"
            value={p.result}
            onChange={(e) => update({ ...p, result: e.target.value })}
          />
        </>
      )}
      <Button variant="outline" onClick={() => save(p)}>
        Save worksheet for Studio
      </Button>
    </>
  );
}
function App() {
  const [p, set] = useState(null),
    [error, fail] = useState("");
  async function open(file) {
    try {
      const data = await readPacket(file);
      if (![reportKind, worksheetKind].includes(data.kind))
        throw Error(
          "Choose a printable edition or result worksheet exported by Laboratory.",
        );
      if (
        typeof data.accession !== "string" ||
        (data.kind === worksheetKind &&
          (!Array.isArray(data.fields) || !Array.isArray(data.answers))) ||
        (data.kind === reportKind && !Array.isArray(data.measurements))
      )
        throw Error("Incomplete laboratory file.");
      set(data);
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <main className="portable">
      <div className="filebar">
        <h1>Laboratory files</h1>
        <Label htmlFor="file">Open worksheet or printable edition</Label>
        <Input
          id="file"
          type="file"
          accept=".json"
          onChange={(e) => open(e.target.files[0])}
        />
        {!p && (
          <p>Files open on this device. Save this page to use it offline.</p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {p?.kind === worksheetKind && <Form p={p} update={set} />}
      {p?.kind === reportKind && (
        <article>
          <header>
            <p>{p.site}</p>
            <h1>{p.assay}</h1>
            <strong>
              {p.superseded
                ? "Superseded edition"
                : p.edition > 1
                  ? "Amended report"
                  : "Final report"}{" "}
              · Edition {p.edition}
            </strong>
          </header>
          <dl className="facts">
            {[
              ["Patient", p.patient],
              ["Birth date", p.birthDate],
              ["Accession", p.accession],
              ["Authorised by", p.signer],
              ["Issued", p.issued],
            ].map(([k, v]) => (
              <div className="fieldpair" key={k}>
                <dt>{k}</dt>
                <dd>{v || "Unrecorded"}</dd>
              </div>
            ))}
          </dl>
          <Measurements values={p.measurements} narrative={p.narrative} />
          {p.reason && <p>Amendment · {p.reason}</p>}
          <p className="identifier">{p.reportId}</p>
          <Button
            className="noprint"
            variant="outline"
            onClick={() => window.print()}
          >
            Print or save PDF
          </Button>
        </article>
      )}
    </main>
  );
}
createRoot(document.getElementById("app")).render(<App />);
