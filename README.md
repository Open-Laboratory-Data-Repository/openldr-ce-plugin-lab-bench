# Laboratory

This independent CE plugin covers patient check-in, multi-test requisitions, specimen reception, result entry, independent review and report delivery. Its Studio name is **Laboratory**. Its original marketplace ID and URL remain `lab-bench` and `/studio/x/lab-bench`.

Use **Reception** for patient check-in. Inside the patient's sheet, **Actions → Create order** opens a linked requisition. **Orders** groups its tests together. **Reports** holds issued editions. **Quality** records measurements and corrective actions for control lots and proficiency samples.

[English guide](docs/en.md) · [Guide français](docs/fr.md) · [Guia em português](docs/pt.md) · [Reference coverage](docs/coverage.md)

## Build

Keep this repository next to a checkout named `openldr_ce`. Install that checkout’s workspace dependencies. Install Rust with the `wasm32-wasip1` target and put Cargo on PATH. The build bundles Studio’s shadcn components with the plugin. The installed page loads through CE’s iframe SDK.

```sh
cargo test --locked
PUBLISHER_ID=your-publisher PUBLISHER_NAME="Your lab" node scripts/build.mjs
openldr artifact pack dist --key /path/to/publisher.priv --out /path/to/bundle
openldr artifact publish /path/to/bundle --to /path/to/local-registry
```

Point a CE local registry at the published `lab-bench` folder. Refresh Marketplace and install the signed version. Use the publisher key trusted by your install. Grant `bench.operate` to operators. Give reviewers both `bench.operate` and `bench.review`. Independent verification is the default. Patient matching also needs CE patient access. The CE facility scope applies to records and counts.

For an end-to-end check on the development server, set `BENCH_FACILITY` and `BENCH_TEST` to existing identifiers. Pick a synthetic test with no configured result parameters. Provide a second operator’s access token as `BENCH_REVIEWER_TOKEN`. Set `BENCH_OPERATOR_TOKEN` when the server requires an operator token. Run `node scripts/live-check.mjs`. Set `BENCH_SECOND_TEST` to include a second assay. The check creates a synthetic patient and requisition prefixed `BENCH-QA-`. It issues a result, amends it, and verifies both signed editions.

To exercise Studio itself, run `node scripts/studio-flow.mjs` with the reviewer token and three display names: `BENCH_FACILITY_LABEL`, `BENCH_TEST_LABEL` and `BENCH_SECOND_LABEL`. Use the development facility and two distinct, enabled synthetic assays. The first takes a narrative result. The second supports specimen rejection and redraw. Set `STUDIO_URL` for Tailscale, `CHROMIUM_PATH` for an existing browser, and `BENCH_SCREENSHOTS` to keep captures. It runs at 1440 by 900 and 375 by 812.

The CE CLI exposes the same setup and quality operations. `openldr plugin call lab-bench setup_get` reads the current revision, performing facility, reasons and conditions. Pass that revision and the full lists to `setup_save` when changing settings. `openldr plugin call lab-bench quality_list` lists quality programs visible to the caller.

## Access and storage

Reception staff can use `bench.intake` without permission to read result values. Operators use `bench.operate`. Reviewers also need `bench.review`. Settings can permit documented self-authorisation or automatic release for eligible tests. Both switches default to off. Administrators with `bench.configure` and unrestricted facility access can set the performing laboratory and reception lists under Actions. The CE host enforces patient and facility access. Only unrestricted callers can send FHIR resources to CE.

CE owns patient identities, facilities, terminology and the test catalog. A requisition groups up to 24 tests. Each test has an independent specimen history, result and release. Data created before grouped requisitions remains accessible through **Orders → ⋯ → Find earlier test orders**. An immutable result snapshot records each issued edition in plugin storage. CE holds the current DiagnosticReport, its order, specimen, observations and provenance.

Quality checks compare measurements against the limits entered by the lab or proficiency provider. Staff record their corrective action beside an exception. Quality alerts and corrective actions are tracked separately from patient release.

## Offline files, PDF and referrals

The build creates `portable/dist/laboratory.html`. Open the file locally or serve it with `LAB_FILES_HOST=<tailnet-ip> node scripts/serve-portable.mjs`. The file opens a worksheet or a signed report from the operator’s device. It has no CE credentials and sends no patient data to the server. For a PDF, run `node scripts/render-pdf.mjs edition.json report.pdf` with Chromium installed.

In Laboratory settings, an unrestricted administrator can bind a sending account to the performing lab. Use the hub account ID from the authenticated CE user directory. An administrator with the `users.view` permission can read `GET /api/users`, find the exact username, and copy its `id`. The plugin cannot look up hub users or validate a typed ID. After upgrading a hub that already had referral bindings, open **Bind referral account** and save each enabled binding once. This adds it to the database constraint that reserves its sending site at that facility. Resolve duplicate enabled bindings before saving. The binding row records the latest editor and revision. It does not retain the earlier editors.

For a transfer between trusted installations, export a referral from Studio. At the destination, select the matching local patient, facility and assay. The transfer CLI performs the same exchange. Its mapping JSON takes `origin` and `destination` base URLs, `sourceSpecimen`, `destinationFacility`, `destinationPatient`, and `destinationTest`. Use CE identifiers. Supply each account’s token in `LAB_ORIGIN_TOKEN` and `LAB_DESTINATION_TOKEN`. Remote endpoints require HTTPS. Run `node scripts/referral-transfer.mjs dispatch mapping.json`, save the returned `destinationSpecimen` in the mapping, then run `node scripts/referral-transfer.mjs return mapping.json` after the destination issues its report.

For scheduled exchange, run `node scripts/referral-transfer.mjs sync mapping.json` periodically for an agreed patient and test mapping. It records receipt, waits for a released destination edition on subsequent runs, and imports it for local verification.
