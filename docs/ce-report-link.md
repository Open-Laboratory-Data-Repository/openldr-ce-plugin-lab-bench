# Opening an issued edition in CE Reports

In the Laboratory Reports register, select an edition and choose **Open edition … in CE Reports**. Use **Back to lab report** to return to the same sheet.

An amendment keeps the DiagnosticReport ID and can reuse Observation IDs. Each release identifies its edition with the FHIR identifier system `urn:openldr:issued-edition`. CE records the plugin ID, edition key and resource history versions in the same transaction as the release. A retry with the same resources reuses the recorded versions. CE refuses a different payload under the same edition key.

When opening a report, CE reads the recorded versions and checks the viewer’s clinical permissions. If the release predates edition recording, a required historical value is missing, or access is restricted, the sheet keeps the local copy visible. A temporary connection failure offers Retry.
