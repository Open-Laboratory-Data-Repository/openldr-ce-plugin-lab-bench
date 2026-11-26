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

Point a CE local registry at the published `lab-bench` folder. Refresh Marketplace and install the signed version. Use the publisher key trusted by your install. Grant `bench.operate` to operators. Give reviewers both `bench.operate` and `bench.review`. A reviewer must be a different person from the submitter. Patient matching also needs CE patient access. The CE facility scope applies to records and counts.

For an end-to-end check on the development server, set `BENCH_FACILITY` and `BENCH_TEST` to existing identifiers. Pick a synthetic test with no configured result parameters. Provide a second operator’s access token as `BENCH_REVIEWER_TOKEN`. Set `BENCH_OPERATOR_TOKEN` when the server requires an operator token. Run `node scripts/live-check.mjs`. It creates one record prefixed `BENCH-QA-` and exercises its full history.

## Access and storage

Reception staff can use `bench.intake` without permission to read result values. Operators use `bench.operate`. Reviewers also need `bench.review`. A second person must approve a submission. Administrators with `bench.configure` and unrestricted facility access can set the performing laboratory and reception lists under Actions. The CE host enforces patient and facility access. Only unrestricted callers can send FHIR resources to CE.

CE owns patient identities, facilities, terminology and the test catalog. A requisition groups up to 24 tests. Each test has an independent specimen history, result and release. Data created before grouped requisitions remains accessible through **Orders → Find earlier test orders**. An immutable result snapshot records each issued edition in plugin storage. CE holds the current DiagnosticReport, its order, specimen, observations and provenance.

Quality checks compare measurements against the limits entered by the lab or proficiency provider. Staff record their corrective action beside an exception. The plugin does not automatically release results or gate patient testing on quality runs.
