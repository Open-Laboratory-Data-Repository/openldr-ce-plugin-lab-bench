import { useState } from "react";

import { Bleed } from "@/components/ui/bleed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { TablePagination } from "@/components/ui/table-pagination";
import { DirectoryField } from "./details";
import { Heading, SheetEmpty } from "./controls";
import { ReasonField, completeChoice } from "./reason-field";
import { Waiting } from "./registers";
import { dateOf, invoke, useQuery } from "./data";

export function Eqa({ mode, id, show, refresh }) {
  const [draft, setDraft] = useState({}),
    [facility, site] = useState(null),
    [test, select] = useState(null),
    [page, turn] = useState(0),
    [size, setSize] = useState(10),
    [busy, wait] = useState(false),
    [err, fail] = useState("");
  const lists = useQuery(mode === "cycle" ? "setup_get" : null, {}).data?.lists;
  const read = useQuery(
    mode === "scheme" ? "eqa_scheme" : mode === "cycle" ? "eqa_cycle" : null,
    { id, limit: size, offset: page * size },
    refresh,
  );
  const field = (key, label, type = "text") => (
    <div className="fieldpair" key={key}>
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        type={type}
        value={draft[key] ?? ""}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
    </div>
  );
  const manage = window.openldr.capabilities.includes("bench.review");
  async function save(op, data, next) {
    wait(true);
    fail("");
    try {
      const r = await invoke(op, { id, ...data });
      show(next, r.id || id, true);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const error = err && (
    <p role="alert" className="error">
      {err}
    </p>
  );
  if (mode === "enrol" || mode === "newCycle") {
    const enrol = mode === "enrol";
    return (
      <>
        <Heading
          title={enrol ? "Enrol proficiency scheme" : "Register cycle"}
          desc={
            enrol
              ? "Use the provider’s scheme details."
              : "Use the reference supplied with the sample."
          }
          items={[
            [
              "Save",
              () =>
                save(
                  enrol ? "eqa_enrol" : "eqa_new",
                  { ...draft, facility: facility?.value },
                  enrol ? "scheme" : "cycle",
                ),
              busy,
            ],
          ]}
        />
        <div className="fields">
          {enrol ? (
            <>
              <DirectoryField
                kind="facility"
                label="Facility"
                selection={facility}
                set={site}
              />
              {field("name", "Scheme")}
              {field("provider", "Provider")}
              {field("contact", "Provider contact")}
            </>
          ) : (
            <>
              {field("code", "Cycle reference")}
              {field("received", "Received", "date")}
            </>
          )}
        </div>
        {error}
      </>
    );
  }
  if (!read.data)
    return <Waiting query={read} title="Proficiency assessment" />;
  if (mode === "scheme") {
    const { scheme: s, cycles } = read.data;
    return (
      <>
        <Heading
          title={s.accession}
          desc={s.provider + " · " + s.site}
          items={
            manage ? [["Register cycle", () => show("newCycle", s.id)]] : null
          }
        />
        <p>{s.contact}</p>
        <h3>Cycles</h3>
        {cycles.rows.length ? (
          <Bleed className="sheet-rows linelist">
            {cycles.rows.map((c) => (
              <Button
                key={c.id}
                variant="ghost"
                onClick={() => show("cycle", c.id)}
              >
                {c.accession} · {c.phase}
              </Button>
            ))}
          </Bleed>
        ) : (
          <SheetEmpty>No cycles registered.</SheetEmpty>
        )}
        <TablePagination
          page={page}
          pageSize={size}
          total={cycles.count}
          onPageChange={turn}
          onPageSizeChange={(v) => {
            setSize(v);
            turn(0);
          }}
        />
      </>
    );
  }
  const c = read.data,
    act = (action, more = {}) =>
      save("eqa_save", { action, revision: c.revision, ...more }, "cycle");
  const feedback = c.analytes.map((a) => ({
    test: a.test,
    target:
      draft[a.test + "target"] !== undefined && draft[a.test + "target"] !== ""
        ? Number(draft[a.test + "target"])
        : null,
    sd: draft[a.test + "sd"] ? Number(draft[a.test + "sd"]) : null,
    gradeChoice: draft[a.test + "grade"],
    corrective: Boolean(draft[a.test + "corrective"]),
  }));
  const options = {
    testing: [
      [
        "Add measurement",
        () =>
          act("add", {
            test: test?.value,
            value: draft.value ? Number(draft.value) : null,
            unit: draft.unit,
          }),
        !test || !draft.unit || !draft.value,
      ],
      ["Mark reviewed", () => act("review"), !c.analytes.length],
    ],
    reviewed: [
      [
        "Record submission",
        () => act("submit", { receipt: draft.receipt }),
        !draft.receipt,
      ],
      ["Return to testing", () => act("reopen")],
    ],
    submitted: [
      [
        "Save provider feedback",
        () => act("feedback", { feedback }),
        feedback.some((f) => !completeChoice(lists?.grades, f.gradeChoice)),
      ],
    ],
    feedback: [
      [
        "Close cycle",
        () => act("close", { reasonChoice: draft.resolution }),
        (draft.resolution || c.analytes.some((a) => a.feedback?.corrective)) &&
          !completeChoice(lists?.corrective, draft.resolution),
      ],
    ],
    closed: [],
  }[c.phase];
  return (
    <>
      <Heading
        title={c.accession}
        desc={"Proficiency cycle · " + c.phase}
        items={
          manage && options.length
            ? options.map(([l, f, d]) => [l, f, d || busy])
            : null
        }
      />
      <dl className="facts">
        <dt>Sample received</dt>
        <dd>{c.received}</dd>
        <dt>Analytes</dt>
        <dd>{c.analytes.length}</dd>
      </dl>
      {manage && c.phase === "testing" && (
        <div className="fields">
          <DirectoryField
            kind="test"
            label="Test"
            selection={test}
            set={select}
          />
          {field("value", "Measured value", "number")}
          {field("unit", "Unit")}
        </div>
      )}
      {!c.analytes.length && <SheetEmpty>No measurements recorded.</SheetEmpty>}
      {c.analytes.map((a) => (
        <section key={a.test}>
          <h3>{a.name}</h3>
          <p>
            {a.value} {a.unit}
          </p>
          {manage && c.phase === "testing" && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => act("remove", { test: a.test })}
            >
              Remove measurement
            </Button>
          )}
          {manage && c.phase === "submitted" && (
            <div className="fields">
              {field(a.test + "target", "Provider target", "number")}
              {field(a.test + "sd", "Assigned SD", "number")}
              <ReasonField
                id={a.test + "-grade"}
                label="Provider grade"
                items={lists?.grades}
                value={draft[a.test + "grade"]}
                set={(v) => setDraft({ ...draft, [a.test + "grade"]: v })}
              />
              <Label htmlFor={a.test + "corrective"}>
                Corrective action required
              </Label>
              <Checkbox
                id={a.test + "corrective"}
                checked={!!draft[a.test + "corrective"]}
                onCheckedChange={(v) =>
                  setDraft({ ...draft, [a.test + "corrective"]: v === true })
                }
              />
            </div>
          )}
          {a.feedback && (
            <p>
              {a.feedback.grade} · z {a.feedback.z.toFixed(2)} · bias{" "}
              {a.feedback.bias == null
                ? "undefined at zero target"
                : a.feedback.bias.toFixed(1) + "%"}
              {a.feedback.corrective ? " · Corrective action required" : ""}
            </p>
          )}
        </section>
      ))}
      {manage && c.phase === "reviewed" && (
        <div className="fields">{field("receipt", "Submission reference")}</div>
      )}
      {manage && c.phase === "feedback" && (
        <div className="fields">
          <ReasonField
            id="resolution"
            label="Corrective action taken"
            items={lists?.corrective}
            value={draft.resolution}
            set={(v) => setDraft({ ...draft, resolution: v })}
          />
        </div>
      )}
      {error}
      <h3>Cycle history</h3>
      {!c.history.length && <SheetEmpty>No cycle history recorded.</SheetEmpty>}
      <ol className="sheet-rows history">
        {c.history.toReversed().map((h, i) => (
          <li key={i}>
            <strong>{h.phase}</strong>
            <span>
              {dateOf(h.at)} · {h.by}
            </span>
            {h.receipt || h.resolution}
          </li>
        ))}
      </ol>
    </>
  );
}
