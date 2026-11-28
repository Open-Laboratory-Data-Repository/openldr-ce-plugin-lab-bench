import { referralError } from "./referral-error.mjs";
import { readPacket, referralKind, savePacket } from "./packets";
import { PatientField } from "./patient";
import { useState } from "react";

import { DirectoryField } from "./details";
import { Registration } from "./registers";
import { Button } from "@/components/ui/button";
import { Pager } from "./settings-lists";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Heading } from "./controls";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ReasonField, completeChoice } from "./reason-field";
import { invoke, useQuery } from "./data";
export function Referral({ row, complete }) {
  const [dest, select] = useState(null),
    [reason, note] = useState(null),
    [ref, reference] = useState(""),
    [summary, record] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [packet, setPacket] = useState(null);
  const reasons = useQuery("setup_get", {}).data?.lists.referrals;
  const r = row.referral;
  const transferable = ["referred", "referral_testing"].includes(row.stage);
  const route = useQuery(transferable ? "referral_route_get" : null, {facility:row.facility,destination:r?.facility_code});
  const [progress, setProgress] = useState("");
  const problem = transferable && r?.poll_problem;
  const savedProgress = problem
    ? (problem.state === "offline" ? "Hub connection failed" : "Referral needs attention") +
      " since " + new Date(problem.at).toLocaleString() + ". Choose Check now for details."
    : row.stage === "referral_returned"
    ? "Report returned for local verification."
    : row.stage === "referral_testing"
      ? "Received at the reference laboratory."
      : row.stage === "referred" && r?.exchange?.submitted
        ? "Awaiting a match at the hub."
        : "";
  async function syncReferral() {
    setProgress("");
    wait(true);
    fail("");
    try {
      const next = await invoke("referral_link_sync", {id:row.id}, {connectorId:route.data.connector});
      setProgress(next.message || ({pending:"Awaiting a match at the hub.",received:"Received at the hub.",returned:"Report returned for local verification."}[next.state]));
      if (next.state === "returned" || (next.state === "received" && row.stage === "referred")) complete(row.id);
    } catch (e) {
      fail(referralError(e.message));
    } finally {
      wait(false);
    }
  }
  async function exportDispatch() {
    try {
      await savePacket(
        await invoke("referral_export", { id: row.id }),
        row.accession + "-dispatch",
      );
    } catch (e) {
      fail(e.message);
    }
  }
  async function importReturn() {
    wait(true);
    try {
      await invoke("referral_apply", {
        id: row.id,
        revision: row.revision,
        packet,
      });
      complete(row.id);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }

  async function act(action) {
    wait(true);
    try {
      await invoke("referral", {
        id: row.id,
        revision: row.revision,
        action,
        destination: dest?.value,
        reasonChoice: reason,
        tracking: ref,
        reference: ref,
        summary,
      });
      complete(row.id);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  const items =
    {
      received: [
        [
          "Dispatch to reference lab",
          "dispatch",
          !dest || !ref || !completeChoice(reasons, reason),
        ],
      ],
      referred: [
        ["Confirm arrival", "acknowledge", !ref],
        ["Recall referral", "recall", !completeChoice(reasons, reason)],
      ],
      referral_testing: [
        ["Record returned report", "record_return", !ref || !summary],
      ],
      referral_returned: [["Enter returned results", "transcribe"]],
    }[row.stage] || [];
  return (
    <>
      <Heading
        title={row.accession}
        desc={row.assay + " · Referral"}
        items={[
          ...items.map(([l, a, d]) => [l, () => act(a), d || busy]),
          ...(transferable
            ? [
                ...(route.data ? [["Check now", syncReferral, busy]] : []),
                ["Export dispatch file", exportDispatch],
                ["Accept returned file", importReturn, !packet || busy],
              ]
            : []),
        ]}
      />
      {!error && (progress || savedProgress) && <p role="status">{progress || savedProgress}</p>}
      {route.error && <p role="alert">{route.error}</p>}
      {r && (
        <dl className="facts">
          <dt>Reference lab</dt>
          <dd>{r.site}</dd>
          <dt>Tracking</dt>
          <dd>{r.tracking}</dd>
          <dt>Reason</dt>
          <dd>{r.reason}</dd>
          {r.external_report && (
            <>
              <dt>Report</dt>
              <dd>{r.external_report}</dd>
              <dt>Reported result</dt>
              <dd>{r.summary}</dd>
            </>
          )}
        </dl>
      )}
      <div className="fields">
        {row.stage === "received" && (
          <DirectoryField
            kind="facility"
            label="Destination facility"
            selection={dest}
            set={select}
          />
        )}
        {["received", "referred", "referral_testing"].includes(row.stage) && (
          <>
            <Label htmlFor="hop-ref">
              {row.stage === "received"
                ? "Transport reference"
                : row.stage === "referred"
                  ? "Receiving accession"
                  : "External report ID"}
            </Label>
            <Input
              id="hop-ref"
              value={ref}
              onChange={(e) => reference(e.target.value)}
            />
          </>
        )}
        {["received", "referred"].includes(row.stage) && (
          <>
            <ReasonField
              id="hop-reason"
              label={
                row.stage === "referred"
                  ? "Recall reason"
                  : "Reason for referral"
              }
              items={reasons}
              value={reason}
              set={note}
            />
          </>
        )}
        {row.stage === "referral_testing" && (
          <>
            <Label htmlFor="hop-result">Reference lab result</Label>
            <Textarea
              id="hop-result"
              value={summary}
              onChange={(e) => record(e.target.value)}
            />
          </>
        )}
        {transferable && (
          <>
            <Label htmlFor="return-file">Returned report file</Label>
            <Input
              id="return-file"
              type="file"
              accept=".json"
              onChange={async (e) => {
                setPacket(null);
                try {
                  setPacket(
                    await readPacket(
                      e.target.files[0],
                      "openldr.laboratory.return.v1",
                    ),
                  );
                  fail("");
                } catch (e) {
                  fail(e.message);
                }
              }}
            />
            {packet && (
              <p className="col-span-full">
                {packet.accession} · {packet.signed_by} · {packet.summary}
              </p>
            )}
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function ReceiveReferral({ complete, submission, receivingSite, canRegister }) {
  const [packet, setPacket] = useState(submission?.packet || null),
    [person, selectPerson] = useState(null),
    [site, selectSite] = useState(receivingSite || null),
    [test, selectTest] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  const [registering, register] = useState(false);
  const [confirmed, confirm] = useState(false);
  async function load(file) {
    try {
      setPacket(null);
      selectPerson(null);
      selectTest(null);
      setPacket(await readPacket(file, referralKind));
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  async function receive() {
    wait(true);
    try {
      const r = await invoke(submission ? "referral_link_match" : "referral_receive", {
        ...(submission ? {submission: submission.id, revision: submission.revision, confirmSender: confirmed} : {packet}),
        patientRef: person.ref,
        facility: site.value,
        test: test.value,
      });
      complete(r.caseId);
    } catch (e) {
      fail(e.message);
      wait(false);
    }
  }
  return (
    <>
      {!registering && <Heading
        title={submission ? "Match pending referral" : "Receive referral file"}
        desc="Match the patient and test against your own CE register."
        items={[
          [
            "Create receiving order",
            receive,
            busy || registering || !packet || !person || !site || !test || (submission && !confirmed),
          ],
          ...(canRegister && packet && site && !registering ? [["Register patient", () => register(true), busy]] : []),
        ]}
      />}
      {!submission && <div className="fields">
        <Label htmlFor="incoming">Dispatch file</Label>
        <Input
          id="incoming"
          type="file"
          accept=".json"
          disabled={registering || busy}
          onChange={(e) => load(e.target.files[0])}
        />
      </div>}
      {packet && (
        <>
          <p>
            {packet.patient} · {packet.birthDate} · {packet.source}
          </p>
          <p>
            {packet.assay} · {packet.testCode} · {packet.accession}
          </p>
          {registering ? <Registration fixedSite={site} cancel={() => register(false)} complete={(p) => {selectPerson(p); register(false);}} /> : <div className="fields">
            <PatientField selected={person} pick={selectPerson} />
            {!submission && <DirectoryField
              kind="facility"
              label="Receiving facility"
              selection={site}
              set={selectSite}
            />}
            <DirectoryField
              kind="test"
              label="Local test"
              selection={test}
              set={selectTest}
            />
            {submission && <>
              <span>Confirm sender</span>
              <Switch aria-label={`Confirm sender ${submission.owner_name || submission.owner} at ${packet.source}`} checked={confirmed} onCheckedChange={confirm}/>
              <p id="referral-sender" className="col-span-full break-words">
                {submission.owner_name || "Account name unavailable"} ({submission.owner}) · {packet.source} to {site.label}
              </p>
            </>}
          </div>}
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}

export function PendingReferrals({match}) {
  const performer = useQuery("setup_get", {}).data?.performer;
  const [override, setSite] = useState(undefined);
  const site = override === undefined && performer ? {value:performer.id,label:performer.name} : override;
  const [page, turn] = useState(0);
  const [size, resize] = useState(10);
  const result = useQuery(site ? "referral_link_pending" : null, {facility: site?.value, limit:size, offset:page*size});
  return <>
    <Heading title="Pending referrals"/>
    <DirectoryField kind="facility" label="Receiving facility" selection={site} set={(s)=>{setSite(s); turn(0);}}/>
    {result.error && <p role="alert">{result.error}</p>}
    {result.data && <>
      {!result.data.rows.length && <p>No pending referrals.</p>}
      {result.data.rows.length > 0 && <Table className="w-full table-fixed">
        <TableHeader><TableRow><TableHead>Referral</TableHead><TableHead>Submission</TableHead></TableRow></TableHeader>
        <TableBody>{result.data.rows.map((r) => <TableRow key={r.id}>
          <TableCell className="whitespace-normal break-words">
            <Button variant="link" className="h-auto max-w-full whitespace-normal p-0 text-left" onClick={() => match(r,site)}>
              {r.packet.accession} · {r.packet.referral.slice(-8)}
            </Button>
            <div>{r.packet.patient}</div><div>{r.packet.assay}</div>
          </TableCell>
          <TableCell className="whitespace-normal break-words">
            <div>{r.packet.source}</div>
            <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString()}</time>
          </TableCell>
        </TableRow>)}</TableBody>
      </Table>}
      <Pager page={page} size={size} turn={turn} resize={resize} total={result.data.count}/>
    </>}
  </>;
}
