# Direct referrals between a spoke and a hub

Plan 3 of the lab deployment design. A spoke sends a dispatched test to its hub. Hub staff match it to a local patient and assay. The spoke retrieves the released report for local verification. When the link is down, staff can carry the existing file with the sample. National routing is outside this plan.

## What already works

The gap would be absent if a bench operator could send and retrieve a referral without preparing a specimen mapping file. The Studio action exports a file at `ui/referral.jsx:26`. The transfer script reads a mapping at `scripts/referral-transfer.mjs:8` and requires the destination patient, facility and test at line 47. Keep both existing workflows available during rollout.

Use CE's approved sink connector. CE checks the plugin grant and connector approval, then gives the running WebAssembly code the config and allowed host at `packages/bootstrap/src/plugin-broker.ts:615` through line 636. Studio can pass the connector ID as the third invoke argument at `packages/plugin-ui-sdk/src/bootstrap.ts:81`. The spoke stores the hub access key only in the connector. On the hub, a key inherits the account's permissions and data scope at `apps/server/src/access-key-auth.ts:48` and line 59. Each spoke needs its own hub account.

## Review focus

1. Two spokes refer to the same performing facility. A spoke can see only the state and released return for its own referral. Knowing a referral or specimen ID grants no access.
2. A hub commits a submission, then the reply is lost. A retry or file delivery must resolve to the same test. A submission alone does not acknowledge specimen receipt.
3. The dispatch file contains a name and birth date. Neither establishes identity. The receiving operator selects the local patient and assay before accessioning. No guessed patient links.
4. The hub can be online while the spoke has no Studio window open. Pending work survives restarts. Give the lab a scheduled command and an immediate manual check.
5. A released result returns once, with its original edition and signatory. Local verification still uses the existing workflow.

## Task 1. Prove the hub account boundary

- [ ] **Failing test.** Add `scripts/referral-link-check.mjs` with a permissions scenario. Give two synthetic hub accounts different IDs and the same hub facility scope. Give each only the new `bench.referral_exchange` permission. Give neither account bench operation, intake, review, administration, nor a role that opens all plugin actions. Verify both keys can call the new status action for their own submissions. The other account's ID and an unknown ID must return the same unavailable result. Verify the other account cannot read the specimen, report, queue, patient or aggregate counts through existing actions. Check direct broker storage and CE clinical routes with both accounts too. Use real authenticated requests. A test returning unauthorized for everything does not count.
- [ ] **Run.** Run `node scripts/referral-link-check.mjs permissions` against the configured dev hub. Require the two restricted tokens and a separate hub operator token from the environment. Print only scenario names and pass or fail. Missing credentials must fail the run.
- [ ] **Code.** In `manifest.template.json`, declare the exchange permission. Add it to the UI capability gate so CE admits the account. Require it on exactly two remote entrypoints. Keep existing action permissions, including those on `referral_receive` and `referral_edition` at line 1143. Define these broker signatures:

  ~~~ts
  referral_link_submit({ packet: DispatchV1 }): { state: "pending" | "received" }
  referral_link_status({ referral: string }): { state: "pending" | "received" | "released", accession?: string, packet?: ReturnV1 }
  ~~~

  Here DispatchV1 and ReturnV1 mean the existing JSON emitted by `src/referrals.rs:127` and line 139. Return only the external accession after receipt and the return packet after release. Resolve the owner from CE's authenticated `caller().userId` as in `src/lib.rs:80`. Both actions require an enabled hub mapping for that account and receiving facility. Disregard caller-supplied owner IDs. Keep patient search, staff queues and matching on separately authorized staff actions. A key rotation for the same account retains its receipts.
- [ ] **Run again.** Repeat the two-account check after Task 2 provides storage. Check the complete authorization matrix on the installed bundle before proceeding to rollout.
- [ ] **Commit.** `feat(lab-bench): restrict direct referral exchange to the sending account`

## Task 2. Match link and file deliveries at hub reception

- [ ] **Failing tests.** Extend `scripts/referral-link-check.mjs receipt`. Cover link first, file first, simultaneous receipt, replay after a lost reply, two different accounts claiming the same referral, and a conflicting patient or assay. Include an old dispatch file. Count exactly one requisition and one specimen after each successful duplicate delivery.
- [ ] **Run.** `node scripts/referral-link-check.mjs receipt` with synthetic patients and tests from the two installations.
- [ ] **Code.** Add configuration in `src/setup.rs` and `ui/setup.jsx` for administrators to bind a hub account ID to its sending site and receiving facility. Add a facility-scoped plugin table for submissions. Use the existing referral ID and receiving facility as its unique identity. Store the authenticated owner, dispatch packet, state, linked specimen and a revision. Validate packet kind, field lengths and destination before insert. An identical submission by the owner returns existing state. A changed packet, a different owner or a changed destination cannot overwrite the original. Handle an insert conflict by reading and checking the committed row. Do not return its contents to a different account.

  Expose staff actions `referral_link_pending({facility,limit,offset}) -> {rows,count}` and `referral_link_match({referral,facility,patientRef,test,revision}) -> {id,accession,caseId}`. Paginate in stable order with a unique final key. Reuse the existing hub receive sheet in `ui/referral.jsx` for selecting a local patient and test. Prefill the configured facility and show the packet's patient and assay to the receiving operator. No mapping JSON is needed. A mismatched birth date, facility or assay follows `src/referrals.rs:77` through line 97.

  Use one receipt function for file and direct match. Preserve the existing `REF-<referral>` accession and same-patient, same-test conditions at `src/referrals.rs:99` through line 110. Keep the order and specimen writes atomic as in `src/laboratory.rs:184`. If recording the submission link fails after that transaction, retry against the existing receipt. Re-read after concurrent creation before reporting a conflict.

  For a file received before any direct submission, preserve existing offline receipt. Hub staff may associate that receipt with the configured sending account when they verify the sender. An incoming online packet alone cannot claim an earlier file receipt or its report. Require staff confirmation for an unowned receipt and refuse reassignment to a second spoke. Keep rejected or ambiguous matches pending for staff.
- [ ] **Run again.** Run the receipt and permissions scenarios. Interrupt after specimen creation and resume. Verify the linked specimen ID and packet through both workflows.
- [ ] **Commit.** `feat(lab-bench): receive file and linked referrals through the same match`

## Task 3. Send through the approved connector

- [ ] **Failing tests.** Add `scripts/referral-link-check.mjs send`. Exercise a valid route, unavailable hub, wrong facility, revoked key, disabled connector, and a lost response after the hub committed. Refuse a connector for a different destination before sending any patient data. Check logs and response fixtures for the synthetic secret.
- [ ] **Run.** `node scripts/referral-link-check.mjs send`.
- [ ] **Code.** Add `host:connectors` and `net-egress` with no static hosts to the manifest. Use a plugin sink connector with encrypted config keys `baseUrl`, `password` for the hub access key, and `destinationFacilityCode`. CE creates this connector and pins its host at `apps/server/src/connectors-routes.ts:131`. Approve it for lab-bench and enable egress at the spoke. Put the destination-to-connector ID mapping in administrator-controlled spoke settings. Check the destination in the bound connector config against the locally exported packet before every outbound call. Use the configured HTTPS origin and fixed broker path. Refuse redirects. Never take a URL, credential, packet or destination specimen from the browser for an outbound send.

  Extend `ui/data.jsx` to accept optional `{connectorId}` and pass it to the SDK. Add the operator action `referral_link_sync({id: string}, {connectorId: string}) -> {state: "pending" | "received" | "returned" | "offline" | "attention"}`. The second object is the broker invoke option. Read the spoke specimen under the caller's facility scope. First persist the ordinary dispatch through `src/referrals.rs:18`; on retry, reuse its ID. Submit the existing export to the hub, or request status for an already submitted referral. Persist the selected route alongside the referral so future polls use the same hub. A hub change requires staff reconciliation.

  On a transport failure keep the referral pending and offer Retry and Export dispatch file. On denial or a conflicting match, show the cause and keep the referral for operator attention. Do not describe a permissions error as an offline hub. A pending submission leaves the specimen referred. Only a matched hub receipt advances it with the existing acknowledge action at `src/referrals.rs:30`. On a released packet use `referral_apply`; its exact replay and revision checks start at line 151. Refresh the local record on conflict. Never replace a newer recall, redispatch or local return. A report still needs local verification.
- [ ] **Run again.** Run the send, receipt and permissions scenarios. Compare the exported file before and after a failed direct send. Its referral ID must stay the same.
- [ ] **Commit.** `feat(lab-bench): send referrals through the approved hub connector`

## Task 4. Retrieve releases and show progress

- [ ] **Failing tests.** Add `scripts/referral-link-check.mjs returns`. Close Studio after dispatch, release a synthetic report at the hub, and run the scheduled command twice. Verify one local return, no automatic release, and recovery after a timeout. Include more pending specimens than fit on one page and two overlapping runs.
- [ ] **Run.** `node scripts/referral-link-check.mjs returns`.
- [ ] **Code.** Add the scoped spoke action `referral_link_due({after?: string,limit: number}) -> {rows: Array<{id: string,connectorId: string}>,next?: string}`. Return only unresolved direct referrals visible to this operator. Use an ID cursor and bounded pages. Add `node scripts/referral-poll.mjs` for the site's scheduler. It invokes due, then sync for each result against the spoke. Give it only the spoke URL and restricted spoke operator credential. It never receives hub credentials or specimen mapping files. Use the remote HTTPS and refusal checks in `scripts/referral-transfer.mjs:9`. Document a five-minute schedule, a bounded timeout per request, and how operators run one check immediately. Continue past a failed item and report a nonzero exit for a failed scan. Leave unfinished work eligible for the next run. The CE scheduler at `packages/bootstrap/src/plugin-schedule.ts:84` is specific to another sink.

  Show pending hub match, received, returned for verification, or needs attention on the existing referral sheet. Add Check now and retain the existing dispatch and return file actions. Follow the existing sheet actions and pagination. Include English, French and Portuguese instructions for routing, account setup, scheduling, certificate trust, key rotation, outages and matching. Keep the existing manual transfer script usable.
- [ ] **Run again.** Run the returns scenario, then `cargo test --locked` and `node scripts/build.mjs` with the normal publisher environment. Check the staff actions in Studio at desktop width and 375 by 812.
- [ ] **Commit.** `feat(lab-bench): poll referral releases and show receipt progress`

## Task 5. Verify before rollout

- [ ] **Failing acceptance check.** Add `node scripts/referral-link-check.mjs all` to run all four scenarios. Fail if either spoke token, a staff token or either installation is missing. Do not substitute administrator credentials for a spoke.
- [ ] **Run.** Use the running dev installation for one endpoint and a separately authorized lab installation for the other. Two client sessions against one database cannot prove cross-site transfer. Use two restricted hub identities in the same receiving facility and synthetic records. Do not restart the dev stack.
- [ ] **Code.** Finish only the acceptance runner and operator instructions. Document setup for both installations, account grants, facility bindings, the connector approval and how to verify the TLS certificate on the machine running the spoke server. Print receipt IDs, states, counts and denials. Exclude tokens, patient details and report text.
- [ ] **Run again.** Require both authorized transfers to succeed and both cross-account reads to fail. Repeat after key rotation, file-first receipt and a dropped acknowledgment. Revoke test keys and restore changed shared settings. Record versions and exact commands.
- [ ] **Commit.** `test(lab-bench): verify direct referral isolation and offline recovery`

**HONEST NON-PROOF.** This is an implementation plan. No transfer, denial, retry, TLS handshake, scheduled poll or desktop flow was exercised while writing it. Real broker tests prove the signed-in account boundary. The dev stack's superuser database login cannot prove PostgreSQL row-level security. Two isolated installations and two restricted spoke accounts are required to sign off the transfer.
