import { readPacket, referralKind, savePacket } from "./packets";
import { PatientField } from "./patient";
import { useState } from "react";

import { DirectoryField } from "./details";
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
                ["Export dispatch file", exportDispatch],
                ["Accept returned file", importReturn, !packet || busy],
              ]
            : []),
        ]}
      />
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

export function ReceiveReferral({ complete }) {
  const [packet, setPacket] = useState(null),
    [person, selectPerson] = useState(null),
    [site, selectSite] = useState(null),
    [test, selectTest] = useState(null),
    [err, fail] = useState(""),
    [busy, wait] = useState(false);
  async function load(file) {
    try {
      setPacket(null);
      setPacket(await readPacket(file, referralKind));
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  async function receive() {
    wait(true);
    try {
      const r = await invoke("referral_receive", {
        packet,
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
      <Heading
        title="Receive referral file"
        desc="Match the patient and test against your own CE register."
        items={[
          [
            "Create receiving order",
            receive,
            busy || !packet || !person || !site || !test,
          ],
        ]}
      />
      <div className="fields">
        <Label htmlFor="incoming">Dispatch file</Label>
        <Input
          id="incoming"
          type="file"
          accept=".json"
          onChange={(e) => load(e.target.files[0])}
        />
      </div>
      {packet && (
        <>
          <p>
            {packet.patient} · {packet.birthDate} · {packet.source}
          </p>
          <p>
            {packet.assay} · {packet.testCode} · {packet.accession}
          </p>
          <div className="fields">
            <PatientField selected={person} pick={selectPerson} />
            <DirectoryField
              kind="facility"
              label="Receiving facility"
              selection={site}
              set={selectSite}
            />
            <DirectoryField
              kind="test"
              label="Local test"
              selection={test}
              set={selectTest}
            />
          </div>
        </>
      )}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
