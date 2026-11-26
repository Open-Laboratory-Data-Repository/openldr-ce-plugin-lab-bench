import { RemotePicker } from "./option-picker";
import { ReasonField, completeChoice, itemName } from "./reason-field";
import { ShieldCheck } from "lucide-react";
import { savePacket } from "./packets";
import { exportWorksheet, WorksheetImport } from "./worksheet";
import { Measurements, NarrativeResult } from "./measurements";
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
import { Check, History, X } from "lucide-react";
import { Heading, SheetEmpty, Status } from "./controls";
import { invoke, useQuery, titleOf, dateOf, verbs } from "./data";
export function DirectoryField({ kind, label, selection, set }) {
  return (
    <>
      <Label htmlFor={kind}>{label}</Label>
      <RemotePicker
        id={kind}
        label={label}
        placeholder={"Choose " + label.toLowerCase()}
        args={{ kind }}
        selected={
          selection
            ? [
                {
                  id: selection.value,
                  code: selection.value,
                  name: selection.label,
                },
              ]
            : []
        }
        onPick={(r) =>
          set({
            value: r.id || r.code,
            label: r.name || titleOf(r),
            types: r.lab?.specimenTypes ?? r.specimenTypes ?? [],
          })
        }
      />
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
        {tests.length > 0 && (
          <div
            className="sheet-rows linelist col-span-full"
            aria-label="Selected tests"
            role="group"
          >
            {tests.map((t) => (
              <Button
                variant="ghost"
                key={t.value}
                aria-label={"Remove " + t.label}
                onClick={() =>
                  setTests(tests.filter((i) => i.value !== t.value))
                }
              >
                <span>{t.label}</span>
                <X size={14} aria-hidden="true" />
              </Button>
            ))}
          </div>
        )}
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
  openReferral,
  openReport,
  deskOnly = false,
}) {
  const [reasonChoice, write] = useState(null),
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
    [
      "ordered",
      "rejected",
      "returned",
      "received",
      "handoff",
      "running",
      "released",
    ].includes(row.stage)
      ? "setup_get"
      : null,
    {},
  );
  const [sampleCondition, setCondition] = useState("");
  const reasons = settings.data?.lists.reasons;
  const reasonReady = completeChoice(reasons, reasonChoice);
  const pickedType =
    sampleType ||
    (types.data?.options?.length === 1 ? types.data.options[0] : null);
  const conditions = (settings.data?.lists.conditions || []).filter(
    (r) =>
      r.active &&
      (!r.sampleTypes.length ||
        r.sampleTypes.some(
          (t) => t.system === pickedType?.system && t.code === pickedType?.code,
        )),
  );
  const rejectList = useQuery(
    ["ordered", "received", "rejected"].includes(row.stage)
      ? "reject_reasons"
      : null,
    {},
  );
  const [rejectReason, selectReject] = useState(null),
    [link, setLink] = useState(null);
  const reviewer = window.openldr.capabilities.includes("bench.review");
  const mine = actor === row.owner;
  const schema = useQuery(
    row.stage === "running" && mine ? "result_form" : null,
    { id: row.id },
  );
  const [ranges, setRanges] = useState({});
  function selectedRange(field, index) {
    if (index in ranges) return ranges[index];
    if (row.draft?.signature === schema.data?.signature && row.draft?.ranges)
      return row.draft.ranges[index];
    const previous = row.result_values?.find(
      (v) => v.system === field.system && v.code === field.code,
    )?.band;
    return (
      field.bands?.find(
        (b) => JSON.stringify(b) === JSON.stringify(previous),
      ) ?? null
    );
  }
  async function act(action) {
    pending(true);
    fail("");
    try {
      const outcome = await invoke(
        deskOnly
          ? "desk_action"
          : action === "release"
            ? "release"
            : ["accept", "return", "amend"].includes(action)
              ? "review"
              : "advance",
        {
          action,
          rejectReason,
          patientRef: link?.ref,
          sampleLabel,
          sampleType,
          sampleConditionCode: sampleCondition,
          collectedAt: collectedAt
            ? new Date(collectedAt).toISOString()
            : undefined,
          id: row.id,
          revision: row.revision,
          reasonChoice,
          result,
          signature: schema.data?.signature,
          ranges: schema.data?.fields.map(selectedRange),
          answers: schema.data?.fields.map((p, i) =>
            answers[i] === undefined
              ? initialValue(
                  row,
                  p,
                  i,
                  schema.data.signature,
                  schema.data.legacySignature,
                )
              : answers[i],
          ),
        },
      );
      const notice =
        action === "handoff" && outcome.stage === "released"
          ? "Automatically released to CE"
          : verbs[action];
      const delivery = outcome.delivery;
      complete(
        [
          notice,
          outcome.message,
          delivery?.state === "sent"
            ? "Rejection sent to CE"
            : delivery?.message,
        ]
          .filter(Boolean)
          .join(" · "),
        row.id,
      );
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  const [importing, setImporting] = useState(false);
  async function downloadWorksheet() {
    try {
      pending(true);
      await exportWorksheet(
        row,
        schema.data,
        answers,
        schema.data.fields.map(selectedRange),
        result,
      );
    } catch (e) {
      fail(e.message);
    } finally {
      pending(false);
    }
  }
  if (importing && schema.data)
    return (
      <WorksheetImport row={row} schema={schema.data} complete={complete} />
    );
  const canReview =
    row.stage === "handoff" &&
    (!mine || settings.data?.self_review) &&
    window.openldr.capabilities.includes("bench.review");
  const options = {
    ordered: [
      ["Receive specimen", "arrive"],
      ["Return to site", "return_order", !reasonReady],
      ["Reject specimen", "reject", !rejectReason],
      ["Reject without redraw", "reject_final", !rejectReason],
      ["Cancel test", "cancel", !reasonReady],
    ],
    returned: [
      ["Accept correction", "correct", !reasonReady],
      ["Cancel test", "cancel", !reasonReady],
    ],
    rejected: [
      ["Receive redraw", "redraw", !sampleLabel.trim()],
      [
        "Finalise rejection",
        "reject_final",
        !row.reject_reason && !rejectReason,
      ],
    ],
    referred: [],
    referral_testing: [],
    referral_returned: [],
    rejected_final: [],
    cancelled: [],
    released: reviewer ? [["Amend report", "amend", !reasonReady]] : [],
    publishing: reviewer ? [["Retry delivery", "release"]] : [],
    received: [
      ["Start work", "claim"],
      ["Reject specimen", "reject", !rejectReason],
      ["Reject without redraw", "reject_final", !rejectReason],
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
          ["Place on hold", "hold", !reasonReady],
        ]
      : [],
    handoff: canReview
      ? [
          ["Accept result", "accept"],
          ["Return for correction", "return", !reasonReady],
        ]
      : [],
    completed: reviewer
      ? [["Issue report to CE", "release", !row.patient_ref]]
      : [],
  }[row.stage];
  return (
    <>
      <Heading
        title={row.accession}
        desc={row.assay}
        items={[
          ...(options || []).filter(
            ([, a]) =>
              !deskOnly ||
              [
                "arrive",
                "reject",
                "reject_final",
                "redraw",
                "return_order",
                "correct",
                "cancel",
              ].includes(a),
          ),
          ...(!row.patient_ref
            ? [["Link patient", "link_patient", !link]]
            : []),
        ]
          .map(([label, action, disabled]) => [
            label,
            () => act(action),
            busy || disabled,
          ])
          .concat(
            row.inbound && row.stage === "released"
              ? [
                  [
                    "Export referral return",
                    async () => {
                      try {
                        await savePacket(
                          await invoke("referral_edition", { id: row.id }),
                          row.accession + "-return",
                        );
                      } catch (e) {
                        fail(e.message);
                      }
                    },
                  ],
                ]
              : [],
          )
          .concat(
            row.stage === "running" && mine
              ? [
                  [
                    "Export offline worksheet",
                    downloadWorksheet,
                    busy || !schema.data,
                  ],
                  [
                    "Import worksheet or analyser file",
                    () => setImporting(true),
                    busy || !schema.data,
                  ],
                ]
              : [],
          )
          .concat(
            !deskOnly &&
              [
                "received",
                "referred",
                "referral_testing",
                "referral_returned",
              ].includes(row.stage)
              ? [
                  [
                    row.stage === "received"
                      ? "Refer to another lab"
                      : "Open referral",
                    () => openReferral(row),
                  ],
                ]
              : [],
          )}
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
      {!row.patient_ref && (
        <div className="fields">
          <PatientField selected={link} pick={setLink} />
        </div>
      )}
      {row.referral?.summary && (
        <section>
          <h3>Reference lab report</h3>
          <p>
            {row.referral.site} · {row.referral.external_report}
          </p>
          <p className="reading">{row.referral.summary}</p>
        </section>
      )}
      {row.last_delivery_error && <p role="alert">{row.last_delivery_error}</p>}
      {row.stage === "running" &&
        mine &&
        schema.data?.verification === false &&
        settings.data?.auto_release && (
          <p className="notice">
            Eligible results issue on submission. Critical values and amendments
            go to Review.
          </p>
        )}
      {row.stage === "running" && mine ? (
        <ResultFields
          row={row}
          schema={schema}
          answers={answers}
          setAnswers={setAnswers}
          selectedRange={selectedRange}
          pickRange={(i, v) => setRanges((prev) => ({ ...prev, [i]: v }))}
          result={result}
          record={record}
        />
      ) : (
        row.result_text && (
          <section>
            <h3>Result as reported</h3>
            <Measurements
              values={row.result_values}
              narrative={row.result_text}
            />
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
            choose={(v) => {
              chooseType(v);
              setCondition("");
            }}
          />
          {conditions.length > 0 && (
            <>
              <Label htmlFor="sample-condition">Condition</Label>
              <Select value={sampleCondition} onValueChange={setCondition}>
                <SelectTrigger id="sample-condition">
                  <SelectValue placeholder="Choose condition" />
                </SelectTrigger>
                <SelectContent>
                  {conditions.map((s) => (
                    <SelectItem key={s.code} value={s.code}>
                      {s.code} · {itemName(s)}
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
      {rejectList.data?.rows?.length > 0 && (
        <div className="fields">
          <Label htmlFor="reject-code">Rejection reason</Label>
          <Select
            value={
              rejectReason
                ? JSON.stringify([rejectReason.system, rejectReason.code])
                : ""
            }
            onValueChange={(v) =>
              selectReject(
                rejectList.data.rows.find(
                  (r) => JSON.stringify([r.system, r.code]) === v,
                ) ?? null,
              )
            }
          >
            <SelectTrigger id="reject-code">
              <SelectValue placeholder="Select a CE reason" />
            </SelectTrigger>
            <SelectContent>
              {rejectReason && <SelectItem value="clear">Clear selection</SelectItem>}
              {rejectList.data.rows.map((r) => (
                <SelectItem
                  key={r.system + r.code}
                  value={JSON.stringify([r.system, r.code])}
                >
                  {r.code} · {r.display || r.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {((row.stage === "running" && mine) ||
        canReview ||
        ["ordered", "returned", "received", "rejected"].includes(row.stage) ||
        (row.stage === "released" && reviewer)) && (
        <div className="fields">
          <ReasonField
            id="reason"
            label="Reason for exception or amendment"
            items={reasons}
            value={reasonChoice}
            set={write}
          />
        </div>
      )}
      {row.stage === "handoff" && !canReview && (
        <p className="review-note">
          <ShieldCheck size={16} aria-hidden="true" />
          Awaiting review by another authorised operator.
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
            {history.data.rows.length === 0 && (
              <SheetEmpty>No activity recorded.</SheetEmpty>
            )}
            <ol className="sheet-rows history">
              {history.data.rows.map((e) => (
                <li key={e.id}>
                  <strong>{verbs[e.action]}</strong>
                  <span>
                    {e.actor} · {dateOf(e.created_at)}
                  </span>
                  {e.note && <p>{e.note}</p>}
                  {e.result_text && <NarrativeResult>{e.result_text}</NarrativeResult>}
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
      <Heading title={titleOf(row)} desc={row.testCode} />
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
