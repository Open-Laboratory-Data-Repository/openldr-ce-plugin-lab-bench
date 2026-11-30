import { reportKind, savePacket } from "./packets";
import { Measurements, NarrativeResult, intervalLabel, readingLabel } from "./measurements";
import { useEffect, useState } from "react";
import { ArrowUpRight, TestTube2 } from "lucide-react";
import { Bleed } from "@/components/ui/bleed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/spinner";
import { DirectoryField } from "./details";
import { Heading } from "./controls";
import { Feedback, Status } from "./controls";
import { invoke, useQuery, dateOf } from "./data";

export function Waiting({ query, title }) {
  return (
    <>
      <Heading title={title} />
      {query.error ? (
        <div role="alert" className="error">
          {query.error}
        </div>
      ) : (
        <LoadingState />
      )}
    </>
  );
}
export function Registration({ complete, fixedSite, cancel }) {
  const [form, set] = useState({
      given: "",
      family: "",
      birthDate: "",
      identifier: "",
    }),
    [gender, setGender] = useState(""),
    [site, change] = useState(fixedSite || null),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const genders = useQuery("directory", { kind: "administrative-gender" });
  const choices = genders.data?.rows || [];
  async function save() {
    pending(true);
    fail("");
    try {
      complete(await invoke("registration", { ...form, ...(gender && { gender }), facility: site.value }));
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  return (
    <>
      <Heading
        title="Register patient"
        desc="Create the patient in the CE register using the facility’s identifier."
        items={[
          ...(cancel ? [["Cancel", cancel, busy]] : []),
          [
            "Register patient",
            save,
            busy || !site || Object.values(form).some((v) => !v.trim()),
          ],
        ]}
      />
      <div className="fields">
        {Object.entries({
          given: "Given name",
          family: "Family name",
          birthDate: "Birth date",
          identifier: "Patient identifier",
        }).map(([k, label]) => (
          <Field
            key={k}
            id={k}
            label={label}
            type={k === "birthDate" ? "date" : "text"}
            value={form[k]}
            set={(value) => set({ ...form, [k]: value })}
          />
        ))}
        <div className="fieldpair">
          <Label htmlFor="registration-sex">Sex (optional)</Label>
          <Select value={gender} onValueChange={setGender} disabled={!choices.length}>
            <SelectTrigger id="registration-sex"><SelectValue placeholder="Select sex" /></SelectTrigger>
            <SelectContent>
              {choices.map(({ code, display }) => <SelectItem key={code} value={code}>{display || code}</SelectItem>)}
            </SelectContent>
          </Select>
          {gender && <Button type="button" variant="ghost" onClick={() => setGender("")}>Clear sex</Button>}
          {genders.error && <p role="alert">{genders.error}</p>}
        </div>
        {fixedSite ? <p>Receiving facility: {fixedSite.label}</p> : <DirectoryField
          kind="facility"
          label="Facility"
          selection={site}
          set={change}
        />}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}
function Field({ id, label, type, value, set }) {
  return (
    <div className="fieldpair">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
export function PatientProfile({ patient, createOrder, openCase }) {
  const profile = useQuery("patient_profile", { patientRef: patient.ref }),
    [page, turn] = useState(0);
  const recent = useQuery("requisitions", {
    patientRef: patient.ref,
    limit: 5,
    offset: page * 5,
  });
  return (
    <>
      <Heading
        title={profile.data?.name || patient.name || "Patient record"}
        desc="Patient record"
        items={[["Create order", () => createOrder(patient)]]}
      />
      <dl className="facts">
        <dt>Birth date</dt>
        <dd>{profile.data?.birthDate || patient.birthDate || "Unrecorded"}</dd>
        <dt>Facility</dt>
        <dd>{profile.data?.managingFacility?.name || profile.data?.managingFacility?.reference || "Unrecorded"}</dd>
      </dl>
      {profile.error && <p role="alert">{profile.error}</p>}
      <h3>Laboratory orders</h3>
      {recent.data?.rows.length ? (
        <Bleed className="sheet-rows linelist">
          {recent.data.rows.map((r) => (
            <Button variant="ghost" key={r.id} onClick={() => openCase(r.id)}>
              <span>
                <strong>{r.accession}</strong>
                <small>{r.tests.join(", ")}</small>
              </span>
              <ArrowUpRight size={16} />
            </Button>
          ))}
        </Bleed>
      ) : (
        <Feedback query={recent} empty="No orders for this patient." />
      )}
      {(page > 0 || recent.data?.count > 5) && (
        <div>
          <Button
            variant="outline"
            disabled={!page}
            onClick={() => turn(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={(page + 1) * 5 >= recent.data?.count}
            onClick={() => turn(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}
export function CaseDetail({ id, openLine }) {
  const found = useQuery("case_detail", { id });
  if (!found.data) return <Waiting query={found} title="Order details" />;
  const { order, lines } = found.data;
  return (
    <>
      <Heading title={order.accession} desc="Laboratory requisition" />
      <dl className="facts">
        <dt>Ordering site</dt>
        <dd>{order.site}</dd>
        <dt>Requested by</dt>
        <dd>{order.requester || "Unrecorded"}</dd>
        <dt>Priority</dt>
        <dd>{order.urgent ? "Urgent" : "Routine"}</dd>
        <dt>Registered</dt>
        <dd>
          {dateOf(order.created_at)} · {order.operator}
        </dd>
      </dl>
      <h3>
        Requested tests <span className="count">{lines.length}</span>
      </h3>
      <Bleed className="sheet-rows linelist">
        {lines.map((r) => (
          <Button variant="ghost" key={r.id} onClick={() => openLine(r.id)}>
            <TestTube2 size={18} />
            <span>
              <strong>{r.assay}</strong>
              <small>{r.sample_label || r.section || "Specimen"}</small>
            </span>
            <Status stage={r.stage} />
            <ArrowUpRight size={15} />
          </Button>
        ))}
      </Bleed>
    </>
  );
}
function EditionLink({ id, edition }) {
  const api = window.openldr.issuedReports;
  const [state, setState] = useState("checking");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setState("checking");
    if (api) api.available(id).then(available => {
      if (active) setState(available ? "ready" : "unavailable");
    }).catch(() => { if (active) setState("failed"); });
    return () => { active = false; };
  }, [api, id, attempt]);
  if (!api || state === "checking") return null;
  if (state === "unavailable") return <p role="status" className="muted">This edition is unavailable in CE. You can still read the issued copy here.</p>;
  if (state === "failed") return <p role="status">CE could not load this edition. <Button variant="ghost" onClick={() => retry(attempt+1)}>Retry</Button></p>;
  return <Button variant="ghost" className="self-start text-primary" onClick={async () => {
    try { if (!await api.open(id)) setState("unavailable"); } catch { setState("failed"); }
  }}>Open edition {edition} in CE Reports <ArrowUpRight size={15}/></Button>;
}
export function ReportDetail({ id, openLine }) {
  const query = useQuery("report_detail", { id }),
    [error, fail] = useState("");
  const person = useQuery(query.data?.patient_ref ? "patient_profile" : null, {
    patientRef: query.data?.patient_ref,
  });
  if (!query.data) return <Waiting query={query} title="Issued report" />;
  const r = query.data;
  const exportReport = async () => {
    try {
      await window.openldr.files.download({
        filename: "lab-report-" + r.report_id.slice(0, 16) + ".txt",
        mime: "text/plain",
        text: [
          r.assay,
          r.superseded_by ? "SUPERSEDED EDITION" : "Issued report",
          "Patient: " + (person.data?.name || "Unrecorded"),
          "Birth date: " + (person.data?.birthDate || "Unrecorded"),
          "Accession: " + r.accession,
          "Facility: " + r.site,
          "Edition: " + r.edition,
          "Issued: " + r.issued,
          "Reviewer: " + r.signed_by,
          "Report: " + r.report_id,
          r.amend_reason && "Amendment: " + r.amend_reason,
          "",
          r.snapshot?.length
            ? r.snapshot
                .map((v) =>
                  [
                    v.label + ": " + readingLabel(v),
                    v.interpretation,
                    v.band && "Reference interval: " + intervalLabel(v.band),
                  ]
                    .filter(Boolean)
                    .join("\n"),
                )
                .join("\n")
            : r.result_text,
        ]
          .filter((v) => v !== false)
          .join("\n"),
      });
    } catch (e) {
      fail(e.message);
    }
  };
  return (
    <>
      <Heading
        title={r.assay}
        desc={
          r.superseded_by
            ? "Superseded laboratory report"
            : r.edition > 1
              ? "Amended laboratory report"
              : "Final laboratory report"
        }
        items={[
          ["Download report", exportReport, !person.data],
          [
            "Export printable edition",
            async () => {
              try {
                await savePacket(
                  {
                    kind: reportKind,
                    accession: r.accession,
                    assay: r.assay,
                    edition: r.edition,
                    issued: r.issued,
                    signer: r.signed_by,
                    site: r.site,
                    patient: person.data.name,
                    birthDate: person.data.birthDate,
                    superseded: Boolean(r.superseded_by),
                    reason: r.amend_reason,
                    narrative: r.result_text,
                    measurements: r.snapshot || [],
                    reportId: r.report_id,
                  },
                  r.accession + "-edition-" + r.edition,
                );
              } catch (e) {
                fail(e.message);
              }
            },
            !person.data,
          ],
          ["Open test record", () => openLine(r.specimen)],
        ]}
      />
      <dl className="facts">
        <dt>Accession</dt>
        <dd>{r.accession}</dd>
        <dt>Facility</dt>
        <dd>{r.site}</dd>
        <dt>Patient</dt>
        <dd>{person.data?.name || person.error || "Loading…"}</dd>
        <dt>Edition</dt>
        <dd>{r.edition}</dd>
        <dt>Issued</dt>
        <dd>{dateOf(r.issued)}</dd>
        <dt>Reviewed by</dt>
        <dd>{r.signed_by}</dd>
      </dl>
      {r.superseded_by && (
        <NarrativeResult>A later edition supersedes this report.</NarrativeResult>
      )}
      <h3>Reported results</h3>
      <Measurements values={r.snapshot} narrative={r.result_text} />
      {r.amend_reason && <p>Amendment reason · {r.amend_reason}</p>}
      <small>CE DiagnosticReport</small>
      <code className="resourceid">{r.report_id}</code>
      <EditionLink key={r.id} id={r.id} edition={r.edition} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
