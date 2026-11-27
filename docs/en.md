# Laboratory

Use the laboratory desks to follow a patient, requisition, specimen and issued report. The top-right menu follows the selected tab. Reception offers registration, ordering and walk-in receipt. Open a record for actions on that patient, test or report.

## Check in a patient

1. In Reception, enter the exact patient identifier and choose Find patient.
2. Open a match and check the name and birth date. If there is no match, choose Register patient from Actions.
3. Enter the facility, identifier, name and birth date. Choose Register patient in the sheet menu.
4. From the patient's sheet, choose Create order.

## Order and receive tests

1. Scan the accession. Select the ordering facility and each requested test. To remove a selected test, click its row.
2. Enter the requester and mark urgent orders. Choose Create order. The requisition shows all requested tests.
3. Open a test. Confirm the specimen label and type. Record the collection time if known. Choose Receive specimen.
4. For an exception, enter the reason. Use Return to site for paperwork or Reject specimen for a collection problem. Receive redraw links a new label to the rejected test.

## Enter and review results

1. Open a received test in Result entry and choose Start work. Use the section filter to find your bench.
2. Enter the results and choose Save draft or Submit result for review.
3. Open Review as a different operator. Choose Accept result or enter a reason and choose Return for correction.
4. Choose Issue report to CE. A CE account with unrestricted facility access handles delivery. A failed send stays in Review.

For a numeric test, check the patient’s matched reference interval. You can select another catalog interval that applies. Review shows the saved interval and its comparison with the measurement. If the catalog changes after submission, return the result and submit it again.

## Read or amend a report

1. Open Reports and select the issued edition. Download report saves a text copy.
2. To correct a released result, open its test record, enter the reason and choose Amend report.
3. Submit the corrected values for independent review and issue the next edition. The original is marked superseded.

## Record quality checks

1. In Quality, choose Add quality program. Select the test, facility and control lot or proficiency sample. Enter its assigned unit and limits.
2. Open the program, enter a measurement and choose Record measurement.
3. Open an out-of-limit reading to record the corrective action. The run history keeps the measurement and resolution.

Reception searches for an exact patient ID. Scan or type the ID, then press Enter or use the search button. Choose a match to open the patient record. Queues shows arrival stages and shortcuts to testing and review. Use Filter to narrow arrivals by accession, test, facility or section.

## Release or reject a specimen

Under Settings, enable automatic release for eligible submissions. The default is off. The CE test must allow release without verification. Critical results, amendments and transcribed referrals need review. Under Reception, use Reject without redraw for a final rejection. Review → Final rejections lists deliveries awaiting an unrestricted operator. Open the item to send it to CE.

## Refer a test and receive the result

Open a received test, choose Refer to another lab and enter the destination and tracking reference. Use Referrals to record receipt or exchange the referral file. The receiving lab selects its local patient and test. It can return the issued edition to the sender. Verify the transcription locally before release.

## Run proficiency assessments and review control lots

In Quality, use the register selector to open Proficiency schemes. Enrol the scheme, register a cycle, add its tests and record results. Record review, submission receipt and provider feedback. Document corrective action for an unsatisfactory result before closure. Open an internal control lot to see its measurements against the lab's target and standard deviation.

## Work with files

In Result entry, open a claimed test and export its offline worksheet. Open the worksheet in Laboratory files. Save the completed file, then import it into the same test in Studio. Inspect the preview and save the draft. A change to the test revision requires a fresh export. The same import accepts one final HL7 ORU result file. In Reports, export a printable edition and open it in Laboratory files to print or save a PDF. Use Lab activity report for totals by date and test.

## Find and open a record

When the tabs no longer fit, use the department selector above the toolbar. Your current department stays selected.

The ⋯ beside a sheet title contains its actions and Close. You can also press Escape or click outside the sheet.

Click anywhere in a register row to open its sheet. With the keyboard, focus the record name and press Enter. The ⋯ menu also opens the record.

In Patients, search by name or ID. Use Filter for an exact identifier. Orders searches requisition numbers and filters by ordering site, requester or priority. In Result entry, scan a specimen label. The order accession is available under Filter. Review searches the accession and filters by test, last handler, section or priority. Switch to Final rejections to see pending rejection deliveries.

Reports searches issued accessions. Filter editions by signer, test or whether the edition is current. In Quality, select the register before searching for a lot, program or scheme. Referrals searches the referring accession and shows the reference lab and tracking number. The test catalog searches test names and codes and filters by section or LOINC mapping.

In Settings, choose the performing lab by facility name or code. Add or edit a list entry through its menu, then choose Save settings. Turning an entry off keeps earlier records readable. For a return, amendment, referral or corrective action, select a code and description. An entry such as Other asks for an explanation.

When linking a patient, choose Patient to open the picker. With browse access, search by name or identifier, or page through the list. With find access only, submit an exact identifier. Check the patient details before linking. To undo a reason before saving, open the reason list and choose Clear selection. This also clears its explanation.

## Open an issued laboratory edition

1. In Laboratory, open Reports. Find the accession and select the edition you want to read.
2. Choose **Open edition … in CE Reports**. Check the edition number, issue time and reported values. **Earlier version** means CE holds a later version of the report.
3. Choose **Back to lab report** to return to that edition. If CE says the edition is unavailable, you can still read the laboratory’s issued copy in the sheet.

## Check a referral route every five minutes

On the receiving hub, bind a dedicated exchange account to the sending site. At the sending site, trust the hub certificate after checking its fingerprint with the hub administrator. Create an HTTPS connector using the hub account and access key. Approve the connector for Lab Bench and enable plugin network access. In Laboratory settings, choose the performing facility, open **Referral route**, enter the destination code, select the connector and save. Reopen the route to copy the workflow route and connector IDs.

Create a separate account on the sending site. Restrict it to the performing facility and grant **Poll referral status**. In network settings enable **Let workflows call this OpenLDR** and copy the local origin shown there. Import `config/referral-poll-workflow.json` in Workflows, once per route. It imports disabled. Open **Check referral**, replace LOCAL_ORIGIN in the URL and replace ROUTE_ID and CONNECTOR_ID in the request body. In the headers field enter the following JSON, replacing LOCAL_KEY with the local polling account's access key. Save before enabling the schedule.

```json
{"Content-Type":"application/json","Authorization":"Bearer LOCAL_KEY"}
```

Run the workflow and check its history. Each run checks at most one referral. The cursor advances before the network call so another specimen can proceed after a failure. A hub operator must match the submission to the local patient and test. A signed hub report comes back for local verification. During an outage, use **Check now** or **Export dispatch file**. When rotating keys, update the hub key in the connector and the polling key in the workflow headers.

The hub reviewer needs permission to review bench results, access to Lab Bench, unrestricted facility scope and either patients.find or patients.view to issue the report.

When staff dispatch a specimen with a saved route, Lab Bench prepares the packet immediately. The next scheduled check for that specimen sends it. For a dispatch created before route setup or before this feature, choose **Check now** once. A failed check shows its time on the referral sheet. A successful check clears the notice. CE seals the workflow headers when you save. Export a template with the headers field empty. Never distribute a live key with an exported workflow.

File exports and retries use the packet as prepared. Later edits to patient details do not change it. If preparation fails at dispatch, a staff member with patient access can choose **Check now** to prepare it.
