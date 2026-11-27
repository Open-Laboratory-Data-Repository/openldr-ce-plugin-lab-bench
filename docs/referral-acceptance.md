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
