import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SpecimenType } from "./specimen-fields";
import { Checkbox } from "@/components/ui/checkbox";
import { PatientField, PatientName } from "./patient";
import { ResultFields, initialValue } from "./results";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Check, ClipboardList, History, ScanLine } from "lucide-react";
import { Actions, Status } from "./controls";
import { invoke, useQuery, titleOf, dateOf, verbs } from "./data";
export function Heading({ title, desc, icon: Icon, items }) {
  return (
    <SheetHeader className="panelhead">
      <div className="panelicon">
        <Icon size={20} />
      </div>
      <SheetTitle>{title}</SheetTitle>
      <SheetDescription>{desc}</SheetDescription>
      {items && (
        <div>
          <Actions label="Record actions" primary items={items} />
        </div>
      )}
    </SheetHeader>
  );
}
export function DirectoryField({ kind, label, selection, set }) {
  const [q, search] = useState("");
  const [show, open] = useState(false);
  const found = useQuery("directory", { kind, q, limit: 8 });
  return (
    <>
      <Label htmlFor={kind}>{label}</Label>
      <div>
        <Input
          id={kind}
          autoComplete="off"
          value={show ? q : selection?.label || ""}
          placeholder={"Find a " + label.toLowerCase()}
          onFocus={() => open(true)}
          onChange={(e) => {
            search(e.target.value);
            set(null);
          }}
        />
        {show && (
          <div className="choices" aria-label={label + " matches"}>
            {found.error ? (
              <p role="alert">{found.error}</p>
            ) : !found.data ? (
              <small>Searching…</small>
            ) : !found.data.rows.length ? (
              <small>No matches</small>
            ) : (
              found.data.rows.map((r) => {
                const value = r.id || r.code,
                  text = r.name || titleOf(r);
                return (
                  <Button
                    key={value}
                    variant="ghost"
                    onClick={() => {
                      set({
                        value,
                        label: text,
                        types: r.lab?.specimenTypes ?? r.specimenTypes ?? [],
                      });
                      open(false);
                      search("");
                    }}
                  >
                    {text}
                    {selection?.value === value && <Check size={13} />}
                  </Button>
                );
              })
            )}
          </div>
        )}
      </div>
    </>
  );
}
export function Intake({ mode, complete, initialPatient }) {
  const [accession, scan] = useState(""),
    [facility, site] = useState(null),
    [tests, setTests] = useState([]),
    [requester, setRequester] = useState(""),
    [urgent, setUrgent] = useState(false),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  async function save() {
    pending(true);
    fail("");
    try {
      const created = await invoke(mode, {
        accession,
        facility: facility.value,
        tests: tests.map((t) => t.value),
        requester,
        urgent,
        sampleTypes,
        sampleLabel: walkLabel,
        patientRef: patient?.ref,
      });
      complete(
        mode === "order" ? "Order created" : "Specimen received",
        created.caseId,
      );
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  const [patient, pick] = useState(initialPatient ?? null);
  const [sampleTypes, setTypes] = useState({}),
    [walkLabel, setWalkLabel] = useState("");
  const order = mode === "order";
  return (
    <>
      <Heading
        icon={ScanLine}
        title={order ? "Create order" : "Receive specimen"}
        desc={
          order
            ? "Request a test before the specimen arrives."
            : "Register an arriving specimen and its requested test."
        }
        items={[
          [
            order ? "Create order" : "Receive specimen",
            save,
            busy || !accession.trim() || !facility || !tests.length || !patient,
          ],
        ]}
      />
      <div className="fields">
        <Label htmlFor="accession">Accession</Label>
        <Input
          id="accession"
          autoComplete="off"
          maxLength={120}
          placeholder="Scan or enter identifier"
          value={accession}
          onChange={(e) => scan(e.target.value)}
        />
        <DirectoryField
          kind="facility"
          label="Facility"
          selection={facility}
          set={site}
        />
        <DirectoryField
          kind="test"
          label="Tests"
          selection={null}
          set={(value) => {
            if (value && !tests.some((t) => t.value === value.value))
              setTests([...tests, value]);
          }}
        />
        <span />
        <div className="picks">
          {tests.map((t) => (
            <Button
              variant="secondary"
              key={t.value}
              aria-label={"Remove " + t.label}
              onClick={() => setTests(tests.filter((i) => i.value !== t.value))}
            >
              {t.label} ×
            </Button>
          ))}
        </div>
        {mode === "receive" && (
          <>
            <Label htmlFor="walk-label">Specimen label</Label>
            <Input
              id="walk-label"
              placeholder={accession || "Scan label"}
              value={walkLabel}
              onChange={(e) => setWalkLabel(e.target.value)}
            />
            {tests.map((t) => (
              <div className="fieldpair" key={t.value}>
                <span />
                <strong>{t.label}</strong>
                <SpecimenType
                  options={t.types}
                  id={"type-" + t.value}
                  value={sampleTypes[t.value]}
                  choose={(o) => setTypes({ ...sampleTypes, [t.value]: o })}
                />
              </div>
            ))}
          </>
        )}
        <Label htmlFor="requester">Requested by</Label>
        <Input
          id="requester"
          maxLength={200}
          value={requester}
          onChange={(e) => setRequester(e.target.value)}
        />
        <Label htmlFor="urgent">Urgent</Label>
        <Checkbox
          id="urgent"
          checked={urgent}
          onCheckedChange={(n) => setUrgent(n === true)}
        />
        {window.openldr.capabilities.some(
          (c) => c === "patients.view" || c === "patients.find",
        ) && <PatientField selected={patient} pick={pick} />}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
export function Specimen({
  row,
  actor,
  complete,
  openOrder,
  openReport,
  deskOnly = false,
}) {
  const [note, write] = useState(""),
    [result, record] = useState(row.draft?.result ?? row.result_text ?? ""),
    [error, fail] = useState(""),
    [busy, pending] = useState(false),
    [page, paginate] = useState(0);
  const history = useQuery(deskOnly ? "desk_history" : "history", {
    id: row.id,
    limit: 10,
    offset: page * 10,
  });
  const [answers, setAnswers] = useState({});
  const [sampleLabel, setSampleLabel] = useState(
    row.stage === "ordered" ? row.accession : "",
  );
  const [sampleType, chooseType] = useState(null),
    [collectedAt, collect] = useState("");
  const types = useQuery(
    ["ordered", "rejected"].includes(row.stage) ? "sample_types" : null,
    { id: row.id },
  );
  const settings = useQuery(
    ["ordered", "rejected", "received"].includes(row.stage)
      ? "setup_get"
      : null,
    {},
  );
  const [sampleCondition, setCondition] = useState("");
  const reviewer = window.openldr.capabilities.includes("bench.review");
  const mine = actor === row.owner;
  const schema = useQuery(
    row.stage === "running" && mine ? "result_form" : null,
    { id: row.id },
  );
  async function act(action) {
    pending(true);
    fail("");
    try {
      await invoke(
        deskOnly
          ? "desk_action"
          : action === "release"
            ? "release"
            : ["accept", "return", "amend"].includes(action)
              ? "review"
              : "advance",
        {
          action,
          sampleLabel,
          sampleType,
          sampleCondition,
          collectedAt: collectedAt
            ? new Date(collectedAt).toISOString()
            : undefined,
          id: row.id,
          revision: row.revision,
          note,
          result,
          signature: schema.data?.signature,
          answers: schema.data?.fields.map((p, i) =>
            answers[i] === undefined
              ? initialValue(row, p, i, schema.data.signature)
              : answers[i],
          ),
        },
      );
      complete(verbs[action], row.id);
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  const canReview =
    row.stage === "handoff" &&
    !mine &&
    window.openldr.capabilities.includes("bench.review");
  const options = {
    ordered: [
      ["Receive specimen", "arrive"],
      ["Return to site", "return_order", !note.trim()],
      ["Reject specimen", "reject", !note.trim()],
      ["Cancel test", "cancel", !note.trim()],
    ],
    returned: [
      ["Accept correction", "correct", !note.trim()],
      ["Cancel test", "cancel", !note.trim()],
    ],
    rejected: [["Receive redraw", "redraw", !sampleLabel.trim()]],
    cancelled: [],
    released: reviewer ? [["Amend report", "amend", !note.trim()]] : [],
    publishing: reviewer ? [["Retry delivery", "release"]] : [],
    received: [
      ["Start work", "claim"],
      ["Reject specimen", "reject", !note.trim()],
    ],
    held: [["Resume work", "claim"]],
    running: mine
      ? [
          ["Save draft", "save_draft", !schema.data],
          [
            "Submit result for review",
            "handoff",
            !schema.data || (!schema.data.fields.length && !result.trim()),
          ],
          ["Place on hold", "hold", !note.trim()],
        ]
      : [],
    handoff: canReview
      ? [
          ["Accept result", "accept"],
          ["Return for correction", "return", !note.trim()],
        ]
      : [],
    completed: reviewer
      ? [["Issue report to CE", "release", !row.patient_ref]]
      : [],
  }[row.stage];
  return (
    <>
      <Heading
        icon={ClipboardList}
        title={row.accession}
        desc={row.assay}
        items={
          options.filter(
            ([, a]) =>
              !deskOnly ||
              [
                "arrive",
                "reject",
                "redraw",
                "return_order",
                "correct",
                "cancel",
              ].includes(a),
          ).length
            ? options
                .filter(
                  ([, a]) =>
                    !deskOnly ||
                    [
                      "arrive",
                      "reject",
                      "redraw",
                      "return_order",
                      "correct",
                      "cancel",
                    ].includes(a),
                )
                .map(([label, action, disabled]) => [
                  label,
                  () => act(action),
                  busy || disabled,
                ])
            : null
        }
      />
      <dl className="facts">
        <dt>Status</dt>
        <dd>
          <Status stage={row.stage} />
        </dd>
        <dt>Facility</dt>
        <dd>{row.site}</dd>
        {row.case_id && (
          <>
            <dt>Order</dt>
            <dd>
              <Button
                variant="link"
                className="rowlink"
                onClick={() => openOrder(row.case_id)}
              >
                Open requisition
              </Button>
            </dd>
          </>
        )}
        {row.sample_label && (
          <>
            <dt>Specimen label</dt>
            <dd>{row.sample_label}</dd>
          </>
        )}
        {row.edition > 0 && (
          <>
            <dt>Last report</dt>
            <dd>
              <Button
                variant="ghost"
                className="rowlink"
                onClick={() => openReport(row)}
              >
                View edition {row.edition}
              </Button>
            </dd>
          </>
        )}
        {row.sample_type && (
          <>
            <dt>Specimen type</dt>
            <dd>{row.sample_type.display || row.sample_type.code}</dd>
          </>
        )}
        {row.received_at && (
          <>
            <dt>Received</dt>
            <dd>{dateOf(row.received_at)}</dd>
          </>
        )}
        {row.sample_condition && (
          <>
            <dt>Condition</dt>
            <dd>{row.sample_condition}</dd>
          </>
        )}
        {row.received_at && row.expected_hours != null && (
          <>
            <dt>Reporting target</dt>
            <dd>
              {dateOf(
                new Date(
                  Date.parse(row.received_at) +
                    Number(row.expected_hours) * 3600000,
                ),
              )}
            </dd>
          </>
        )}
        <PatientName row={row} />
        <dt>Operator</dt>
        <dd>{row.owner_name || "Unassigned"}</dd>
      </dl>
      {row.stage === "running" && mine ? (
        <ResultFields
          row={row}
          schema={schema}
          answers={answers}
          setAnswers={setAnswers}
          result={result}
          record={record}
        />
      ) : (
        row.result_text && (
          <section>
            <h3>Result as reported</h3>
            <p className="reading">{row.result_text}</p>
          </section>
        )
      )}
      {["ordered", "rejected"].includes(row.stage) && (
        <div className="fields">
          <Label htmlFor="sample-label">
            {row.stage === "rejected"
              ? "Replacement specimen label"
              : "Specimen label"}
          </Label>
          <Input
            id="sample-label"
            value={sampleLabel}
            onChange={(e) => setSampleLabel(e.target.value)}
          />
          <SpecimenType
            options={types.data?.options ?? []}
            value={sampleType}
            choose={chooseType}
          />
          {settings.data?.conditions.length > 0 && (
            <>
              <Label htmlFor="sample-condition">Condition</Label>
              <Select value={sampleCondition} onValueChange={setCondition}>
                <SelectTrigger id="sample-condition">
                  <SelectValue placeholder="Choose condition" />
                </SelectTrigger>
                <SelectContent>
                  {settings.data.conditions.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
          <Label htmlFor="collected">Collected at</Label>
          <Input
            id="collected"
            type="datetime-local"
            value={collectedAt}
            onChange={(e) => collect(e.target.value)}
          />
        </div>
      )}
      {((row.stage === "running" && mine) ||
        canReview ||
        ["ordered", "returned", "received"].includes(row.stage) ||
        (row.stage === "released" && reviewer)) && (
        <section>
          <Label htmlFor="reason">Reason for exception or amendment</Label>
          {settings.data?.reasons.length > 0 && (
            <Select value="" onValueChange={write}>
              <SelectTrigger aria-label="Configured reasons">
                <SelectValue placeholder="Choose a configured reason" />
              </SelectTrigger>
              <SelectContent>
                {settings.data.reasons.map((s) => (
                  <SelectItem value={s} key={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Textarea
            id="reason"
            value={note}
            maxLength={500}
            onChange={(e) => write(e.target.value)}
          />
        </section>
      )}
      {row.stage === "handoff" && !canReview && (
        <p className="notice">
          Another operator with review permission must check this result.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section>
        <h3 className="historytitle">
          <History size={16} /> Activity
        </h3>
        {history.error ? (
          <p role="alert">{history.error}</p>
        ) : !history.data ? (
          <p>Loading history…</p>
        ) : (
          <>
            <ol className="history">
              {history.data.rows.map((e) => (
                <li key={e.id}>
                  <strong>{verbs[e.action]}</strong>
                  <span>
                    {e.actor} · {dateOf(e.created_at)}
                  </span>
                  {e.note && <p>{e.note}</p>}
                  {e.result_text && <p>{e.result_text}</p>}
                </li>
              ))}
            </ol>
            {(page > 0 || history.data.count > 10) && (
              <div>
                <Button disabled={!page} onClick={() => paginate(page - 1)}>
                  Newer
                </Button>
                <Button
                  disabled={(page + 1) * 10 >= history.data.count}
                  onClick={() => paginate(page + 1)}
                >
                  Older
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
export function CatalogEntry({ row }) {
  const types = row.lab.specimenTypes ?? row.specimenTypes;
  return (
    <>
      <Heading icon={ClipboardList} title={titleOf(row)} desc={row.testCode} />
      <dl className="facts">
        <dt>Section</dt>
        <dd>{row.category || "Unspecified"}</dd>
        <dt>Specimen</dt>
        <dd>
          {types.map((t) => t.display || t.code).join(", ") || "Unspecified"}
        </dd>
        <dt>Expected time</dt>
        <dd>
          {row.expectedTatHours == null
            ? "Unspecified"
            : row.expectedTatHours + " h"}
        </dd>
        <dt>LOINC</dt>
        <dd>{row.loinc || "Unlinked"}</dd>
      </dl>
    </>
  );
}
