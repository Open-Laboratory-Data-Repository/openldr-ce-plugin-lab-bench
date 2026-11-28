# Verify a referral installation

Use two isolated CE installations with the released transport and connector changes. Install the signed Lab Bench bundle on both. The spoke needs its own database, a hostname that matches the hub certificate, and the hub certificate in its server trust list. Check the certificate fingerprint with the hub administrator before running `openldr trust add --address HOST:PORT`. Follow the route and workflow setup in the operator guide for your language.

Use synthetic patients and a dedicated scratch connector. The send check temporarily changes the connector address, credentials and enabled state. Give the receiving hub two different sending accounts restricted to the same receiving facility, with only **Exchange referrals**. Bind each to a distinct sending facility. Give the spoke polling accounts only **Poll referral status**, one scoped to the sending facility and one scoped elsewhere. Keep staff credentials separate.

Set the following environment variables in the local test process. Read access keys from protected files. Keep them out of shell history, workflow exports and test output.

| Variables (all start with BENCH_) | Fixture |
|---|---|
| HUB_URL, SPOKE_URL, HUB_ORIGIN, HUB_USERNAME | Hub and spoke API origins for staff checks, the hub HTTPS origin used by the connector, and its account name. The send check requires a loopback spoke. |
| SPOKE_A_TOKEN, SPOKE_B_TOKEN, HUB_OPERATOR_TOKEN | Two different restricted hub accounts and a separate hub staff account. A is the connector account. |
| SPOKE_OPERATOR_TOKEN, POLL_TOKEN, OTHER_POLL_TOKEN | Spoke staff, the facility poller and the other-facility poller. |
| HUB_FACILITY, HUB_TEST, HUB_OTHER_TEST, HUB_PATIENT_REF | Receiving facility ID, matching local assay, a different enabled assay, and a registered synthetic patient. |
| DISPATCH_A_FILE, DISPATCH_B_FILE | Distinct exported packets with matching patient birth dates and tests, addressed to the same hub. Each packet must match its sending account’s facility binding. |
| SPOKE_ROUTE, SPOKE_CONNECTOR, POLL_WORKFLOW | Route and connector IDs from the route sheet and the enabled workflow ID. Its sealed headers must contain the local poller’s key. |
| SPOKE_SPECIMEN | An unmatched synthetic dispatch for the route. Use it for connector failure and recovery checks. |
| SPOKE_RETURN_SPECIMEN, HUB_SPECIMEN | A different spoke specimen still awaiting its signed hub edition, and the corresponding released specimen on the hub. Prepare a fresh pair before repeating the returns scenario. |

Run `node scripts/referral-link-check.mjs all` from the plugin checkout. The runner checks account isolation, file and linked receipt in both orders, duplicate submissions, connector refusal and recovery, and one local return after overlapping workflow executions. It prints a synthetic receipt ID and the outcome of each scenario. For a single scenario use `permissions`, `receipt`, `send` or `returns`.

Record CE and bundle versions alongside the results. Also verify the timed schedule with Studio closed, rotate the hub access key, and retry a dispatch after a real dropped reply or network timeout. Restore the local workflow network setting and connector configuration. Disable test schedules and revoke fixture keys when verification ends.

## Scratch run on 27 November 2026

Both installations reported CE 0.1.14 for compatibility testing. The hub ran CE `bc84f23b6` with plugin commit `6319bb3`. Its WASM SHA-256 was `d9147e435df1a9802191880a02795da06e1838b4adbe0193f145101a6d8a8322`. The spoke ran CE `acaa24484` with plugin commit `9b9d520`. Its WASM SHA-256 was `f539da32a5755c3f5e5e560fbf3c64313861ef24748c6974e056f4019f517bbe`.

From the scratch fixture root, the following command prepared a new signed return and ran the acceptance suite at plugin checkout `d1da59f`. The wrapper loaded the credentials from local files and selected the same entry point as `node scripts/referral-link-check.mjs all`.

```sh
node spoke/return-fixture.cjs && (cd spoke && node run-all.cjs)
```

```text
independently signed hub release PASS
permissions PASS
Synthetic receipt ccf2959e879fff0cf2622d5fe41ff89fbb980dbf8626d66f2fc6359fa7840ab2 received; cross-account status denied
receipt PASS
send PASS
returns PASS
all PASS
```

- A second hub key for the same account could read its existing submission. Revoking that key denied access. Restoring the original key restored access. A search of 27 scratch logs found no matches for the fixture keys checked.
- The spoke refused an untrusted hub certificate. After trust was configured, retrying the same dispatch reached the hub. A proxy then dropped a reply after the hub committed a submission. The retry sent the identical packet and the hub retained one submission.
- A stalled hub produced a timeout after 10.1 seconds. The dispatch file stayed identical. A successful retry cleared the notice. Two identical refusal states on the final build left the specimen revision and failure event count unchanged.
- The restricted poller submitted 13 of 28 fresh dispatches before a spoke restart. After restart it submitted all 15 remaining dispatches. A separate failing case did not block them.
- Overlapping workflow executions recorded one local return, preserved the signed edition and left it awaiting local verification. The desktop and 375 by 812 browser layouts showed the returned state without horizontal sheet overflow.
- **Before the CE scheduler change, the wall-clock check failed.** The enabled workflow had no schedule-triggered run in 26 checks spaced 15 seconds apart, including the 14:45 UTC boundary. Manual execution of the published workflow passed. The fixture disabled the test schedule and restored its network setting after the check.

On CE commit `8ba2d22d6`, `(cd spoke && node schedule-watch.cjs)` enabled a fresh five-minute workflow. With Studio closed and no restart after saving, the 15:05 UTC run appeared in history with trigger source `schedule` and status `completed`. The check passed again at 15:40 UTC on CE commit `720b5874a`, which stores the due time and queued event in one PostgreSQL transaction. Studio stayed closed and the spoke remained running throughout the check. The fixture disabled the schedule and restored the network setting afterward.

On 2026-11-28 UTC, the reviewer independently ran `spoke/run-all.cjs` with the spoke on CE `720b5874a` and CE main at `29597c5a7`. The runner reported `permissions PASS`, `receipt PASS`, `send PASS`, `returns PASS` and `all PASS`.

**HONEST NON-PROOF.** The shared dev stack ran CE 0.1.13, below the bundle minimum. These checks used two databases and two installations on one PC with a self-signed certificate. They exercised application permissions. PostgreSQL row-level security, separate physical networks and mobile browser chrome remain unverified. Nothing was published.
