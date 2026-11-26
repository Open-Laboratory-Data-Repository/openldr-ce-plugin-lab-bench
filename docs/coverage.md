# Reference coverage

The comparison used the Lab plugin's operator guide and Corlix's desktop pages. It distinguishes the patient workflow from functions already available in the host.

| Area | Reference evidence | Laboratory |
| --- | --- | --- |
| Patients and reception | Lab GUIDE.md lines 27 to 71. Corlix PatientFormPage and OrderCreatePage. | Exact lookup, CE patient registration, patient order history, walk-in and expected specimens. |
| Orders and exceptions | Lab GUIDE.md lines 71 to 125. Corlix OrderDetailPage. | Multi-test requisition, requester, urgency, per-test cancellation or return, correction, rejection and replacement label. Decisions are per test. |
| Testing | Lab GUIDE.md lines 149 to 193. Corlix order result editor. | Section filter, case-sensitive accession, specimen condition, collection and receipt timestamps, catalog-defined fields, matched CE reference interval, saved drafts and correction history. |
| Authorisation and delivery | Lab GUIDE.md lines 194 to 315. Corlix reports and order detail. | Independent review, retryable FHIR delivery, text download and amended editions. One CE report stays current. Original editions remain available. |
| Lab configuration | Lab GUIDE.md lines 237 to 290. | Performing facility and reception lists. Independent verification always applies. Self-authorisation and automatic release are absent. |
| Quality | Corlix QcLotEditorPage, QcRunPage and EqaCycleDetailPage. | Facility-scoped control lots and proficiency samples, assigned limits, run history and corrective action. Westgard sequences, proficiency-cycle enrollment and statistical grading remain gaps. |
| Inter-facility work | Corlix README, Multi-facility section. | Orders name their referring facility, and CE enforces facility access. Cross-install referrals, disconnected synchronization and analyzer drivers remain gaps. |
| Core administration | Corlix UsersPage, FacilityListPage, TestEditorPage, ConnectorsPage and dashboard builder. | CE provides users, facilities, catalog administration, terminology, analytics and connectors. The plugin reads the enabled catalog in Studio. |
| Languages and reports | Lab GUIDE.fr.md and GUIDE.pt.md. Corlix report templates. | Operator guides in English, French and Portuguese. Controls use English. Exports cover clinical text reports. Printable PDF templates and aggregate reports remain gaps. |

HL7 distinguishes the request, individual observations and diagnostic report. The plugin links those resources on delivery. OpenELIS documents sample tracking and separate validation. A rejection and its replacement share a test history here. [FHIR R4 DiagnosticReport](https://hl7.org/fhir/R4/diagnosticreport.html) · [OpenELIS capabilities](https://openelis-global.org/features-and-functionality/)
