import "./table-language";
import { PatientLookup, ReceptionQueues } from "./reception";
import {
  registerColumns,
  registerSummary,
  compactColumns,
} from "./register-columns";
import { RegisterToolbar } from "./register-toolbar";
import { Referral, ReceiveReferral, PendingReferrals } from "./referral";
import { Statistics } from "./statistics";
import { Eqa } from "./eqa";
import { DepartmentTabs } from "./department-tabs";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { LabSetup } from "./setup";
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Bleed } from "@/components/ui/bleed";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  Table,
  TableHead,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  Actions,
  Feedback,
  Heading,
  SheetActions,
  SearchBox,
  Status,
} from "./controls";
import { CatalogEntry, Intake, Specimen } from "./details";
import {
  Registration,
  PatientProfile,
  CaseDetail,
  ReportDetail,
  Waiting,
} from "./registers";
import { Guide } from "./guide";
import { useQuery, invoke, stages } from "./data";
import { QualityDetail, QualitySetup } from "./quality";

const desks = {
  reception: {
    title: "Reception",
    stages: ["ordered", "returned", "rejected"],
  },
  patients: { title: "Patients", op: "patients" },
  orders: { title: "Orders", op: "requisitions" },
  entry: { title: "Result entry", stages: ["received", "running", "held"] },
  review: { title: "Review", stages: ["handoff", "completed", "publishing"] },
  reports: { title: "Reports", op: "editions" },
  quality: { title: "Quality", op: "quality_list" },
  referrals: {
    title: "Referrals",
    stages: ["referred", "referral_testing", "referral_returned"],
  },
  catalog: { title: "Test catalog", op: "directory" },
};
function App() {
  const returnedEdition = window.openldr.edition;
  const [view, setView] = useState(returnedEdition ? "reports" : "reception"),
    [stage, filterStage] = useState("all"),
    [query, search] = useState(""),
    [page, paginate] = useState(0),
    [limit, resize] = useState(10),
    [refresh, reload] = useState(0),
    [sheet, open] = useState(returnedEdition ? { mode: "report", id: returnedEdition } : null),
    [filters, setFilters] = useState({}),
    [sorts, setSorts] = useState([]),
    [visibleIds, setVisibleIds] = useState(null);
  const rowTrigger = useRef(null);
  const desk = desks[view],
    patientBrowse = window.openldr?.capabilities?.includes("patients.view");
  const deskOnly =
    window.openldr?.capabilities?.includes("bench.intake") &&
    !window.openldr?.capabilities?.includes("bench.operate");
  const categories = useQuery(
    ["catalog", "entry", "review"].includes(view) ? "directory" : null,
    {
      kind: "section",
    },
  );
  const counts = useQuery("overview", {}, refresh);
  const detail = useQuery(
    sheet?.mode === "detail" ? (deskOnly ? "desk_specimen" : "specimen") : null,
    { id: sheet?.id },
    refresh,
  );
  const scopedStages = stage === "all" ? desk.stages : [stage];
  const schemes = view === "quality" && stage === "schemes";
  const pendingRejections = view === "review" && stage === "rejection_delivery";
  const list = useQuery(
    schemes
      ? "eqa_schemes"
      : pendingRejections
        ? "rejections"
        : desk.op || (deskOnly ? "desk_queue" : "queue"),
    {
      q: query,
      limit,
      offset: page * limit,
      ...(desk.stages ? { stages: scopedStages } : {}),
      ...(view === "patients"
        ? { exact: !patientBrowse || filters.match === "identifier" }
        : {}),
      ...(view === "catalog" ? { kind: "test" } : {}),
      ...(view === "entry" ? { searchField: "sample_label" } : {}),
      filters,
      sorts,
    },
    refresh,
  );
  function go(next) {
    setView(next);
    filterStage("all");
    paginate(0);
    search("");
    setFilters({});
    setSorts([]);
    setVisibleIds(null);
  }
  function selectStage(s) {
    if (
      view === "quality" ||
      stage === "rejection_delivery" ||
      s === "rejection_delivery"
    ) {
      setFilters({});
      setSorts([]);
      setVisibleIds(null);
      search("");
    }
    filterStage(s);
    paginate(0);
  }
  function setSearch(s) {
    search(s);
    paginate(0);
  }
  function show(mode, extra = {}) {
    open({ mode, ...extra });
  }
  const openLine = (id) => show("detail", { id }),
    openCase = (id) => show("case", { id }),
    openPatient = (p) => show("patient", { patient: p });
  function afterLine(notice, id) {
    open({ mode: "detail", id, notice });
    reload((n) => n + 1);
  }
  function afterCase(notice, id) {
    open({ mode: "case", id, notice });
    reload((n) => n + 1);
  }
  const rowOpen = (r) => {
    if (schemes) show("scheme", { id: r.id });
    else if (pendingRejections) show("rejection", { row: r });
    else if (view === "patients")
      openPatient({ ref: r.pluginRef, name: r.name, birthDate: r.birthDate });
    else if (view === "orders") openCase(r.id);
    else if (view === "reports" || view === "quality")
      show(view === "reports" ? "report" : "control", { id: r.id });
    else if (view === "referrals") show("referral", { row: r });
    else if (view === "catalog") show("catalog", { row: r });
    else openLine(r.id);
  };
  const register = schemes
    ? "schemes"
    : pendingRejections
      ? "rejections"
      : view;
  const columns = registerColumns(register);
  const visible = visibleIds || columns.map((c) => c.id);
  const displayed = columns.filter((c) => visible.includes(c.id));
  const {
    first,
    companion,
    detail: mobileDetail,
  } = compactColumns(register, displayed);
  const priorityFilter = [
    "urgent",
    "Priority",
    [
      ["urgent", "Urgent"],
      ["routine", "Routine"],
    ],
  ];
  const sectionFilter = [
    "section",
    "Section",
    (categories.data?.rows || []).map((c) => [c.code, c.display || c.code]),
  ];
  const fields = schemes
    ? [
        ["provider", "Provider"],
        ["site", "Facility"],
      ]
    : pendingRejections
      ? [
          ["assay", "Test"],
          ["site", "Ordering site"],
        ]
      : {
          orders: [
            ["site", "Ordering site"],
            ["requester", "Requested by"],
            priorityFilter,
          ],
          reports: [
            ["assay", "Test"],
            ["signed_by", "Approved by"],
            [
              "editionState",
              "Edition",
              [
                ["current", "Current"],
                ["superseded", "Superseded"],
              ],
            ],
          ],
          quality: [
            [
              "kind",
              "Program type",
              [
                ["control", "Internal control"],
                ["proficiency", "Proficiency sample"],
              ],
            ],
            ["assay", "Test"],
            ["site", "Facility"],
          ],
          patients: patientBrowse
            ? [["match", "Match by", [["identifier", "Exact identifier"]]]]
            : [],
          entry: [
            ["accession", "Order accession"],
            ["assay", "Test"],
            sectionFilter,
            priorityFilter,
          ],
          review: [
            ["assay", "Test"],
            ["owner_name", "Last handled by"],
            sectionFilter,
            priorityFilter,
          ],
          referrals: [
            ["site", "Sending facility"],
            ["assay", "Referred test"],
          ],
          catalog: [
            [
              "category",
              "Section",
              (categories.data?.rows || []).map((c) => [
                c.code,
                c.display || c.code,
              ]),
            ],
            [
              "loinc",
              "LOINC mapping",
              [
                ["linked", "Mapped"],
                ["none", "Unmapped"],
              ],
            ],
          ],
        }[view] || [
          ["accession", "Accession"],
          ["assay", "Test"],
          ["site", "Facility"],
          ["section", "Section"],
        ];
  const searchLabel = {
    patients:
      patientBrowse && filters.match !== "identifier"
        ? "Search patient name or ID"
        : "Exact patient identifier",
    catalog: "Search test name or code",
    entry: "Search specimen label",
    review: pendingRejections
      ? "Search rejected accession"
      : "Search review accession",
    referrals: "Search referral accession",
    orders: "Search requisition number",
    reports: "Search report accession",
    quality: schemes ? "Search scheme name" : "Search program or lot",
  }[view];
  const choices =
    view === "quality"
      ? [
          ["all", "Control lots and samples"],
          ["schemes", "Proficiency schemes"],
        ]
      : desk.stages
        ? [
            [
              "all",
              {
                entry: "All testing stages",
                review: "All review stages",
                referrals: "All referral stages",
              }[view] || "All stages",
            ],
            ...desk.stages.map((s) => [
              s,
              stages[s] + (counts.data ? " (" + counts.data[s] + ")" : ""),
            ]),
            ...(view === "review" &&
            window.openldr.capabilities.includes("bench.review")
              ? [["rejection_delivery", "Final rejections"]]
              : []),
          ]
        : null;
  const rows = list.data?.rows || [],
    total = list.data?.count ?? list.data?.total ?? 0;
  const permissions = window.openldr?.capabilities || [];
  const operate = permissions.includes("bench.operate");
  const intake = operate || permissions.includes("bench.intake");
  const review = permissions.includes("bench.review");
  const registration = intake && (patientBrowse || permissions.includes("patients.find"))
    ? [["Register patient", "registration"]]
    : [];
  const local = {
    reception: intake && [
      ...registration,
      ["Create order", "order"],
      ["Receive walk-in", "receive"],
    ],
    patients: registration,
    orders: intake && [
      ["Create order", "order"],
      ["Find earlier test orders", "archive"],
    ],
    quality: review && [
      ["Add quality program", "qualitySetup"],
      ["Enrol proficiency scheme", "enrol"],
    ],
    referrals: operate && [["Receive referral file", "receiveReferral"], ["Pending referrals", "pendingReferrals"]],
    reports: operate && [["Lab activity report", "statistics"]],
  }[view] || [];
  const actions = [
    ...local.map(([name, mode]) => [name, () => show(mode)]),
    ["Refresh", () => reload((n) => n + 1)],
    ...(permissions.includes("bench.configure")
      ? [["Settings", () => show("setup")]]
      : []),
    ["User guide", () => show("guide")],
  ];
  return (
    <main className="laboratory">
      <Tabs value={view} onValueChange={go} className="labtabs">
        <div className="tabbar">
          <DepartmentTabs
            active={view}
            navigate={go}
            departments={Object.entries(desks).filter(
              ([key]) =>
                !deskOnly ||
                ["reception", "patients", "orders", "catalog"].includes(key),
            )}
          />
          <Actions label="Laboratory actions" items={actions} separateBefore={local.length ? "Refresh" : undefined} />
        </div>
        <TabsContent value={view} className="workspace">
          <section className="ledger">
            <RegisterToolbar
              key={view}
              label={searchLabel}
              search={query}
              onSearch={setSearch}
              fields={fields}
              filters={filters}
              onFilters={(v) => {
                setFilters(v);
                paginate(0);
              }}
              columns={columns}
              visible={visible}
              onVisible={setVisibleIds}
              sorts={sorts}
              onSorts={
                ["patients", "catalog"].includes(view)
                  ? null
                  : (v) => {
                      setSorts(v);
                      paginate(0);
                    }
              }
              leading={
                view === "reception" && (
                  <PatientLookup
                    openPatient={openPatient}
                    register={() => show("registration")}
                  />
                )
              }
              trailing={
                view === "reception" && (
                  <ReceptionQueues
                    stage={stage}
                    localStages={desk.stages}
                    counts={counts.data}
                    deskOnly={deskOnly}
                    selectStage={selectStage}
                    navigate={(next, s) => {
                      go(next);
                      selectStage(s);
                    }}
                  />
                )
              }
              choices={view === "reception" ? null : choices}
              choice={stage}
              choiceLabel={view === "quality" ? "Quality register" : "Stage"}
              onChoice={selectStage}
            />
            {rows.length ? (
              <Table wrapperClassName="min-h-0 flex-1">
                <TableHeader>
                  <TableRow>
                    {displayed.map((col) => (
                      <TableHead
                        key={col.id}
                        className={
                          col === first || col === companion
                            ? ""
                            : "detail-column"
                        }
                      >
                        {col.labelKey}
                      </TableHead>
                    ))}
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const name = columns[0].render(r);
                    const summary =
                      first === columns[0] && registerSummary(register, r);
                    const key = r.id || r.pluginRef || r.code;
                    function openRecord(trigger) {
                      rowTrigger.current = trigger;
                      rowOpen(r);
                    }
                    return (
                      <TableRow
                        key={key}
                        className="record-row"
                        onClick={(event) => {
                          if (
                            !event.currentTarget.contains(event.target) ||
                            event.target.closest(
                              "button, a, [role=menuitem]",
                            ) ||
                            window.getSelection()?.toString()
                          )
                            return;
                          openRecord(
                            event.currentTarget.querySelector(".rowlink"),
                          );
                        }}
                      >
                        {displayed.map((col) => (
                          <TableCell
                            key={col.id}
                            className={
                              col === first || col === companion
                                ? ""
                                : "detail-column"
                            }
                          >
                            {col === first ? (
                              <>
                                <Button
                                  variant="ghost"
                                  className={
                                    "rowlink " +
                                    (col.id === "accession" ? "accession" : "")
                                  }
                                  aria-label={String(name)}
                                  onClick={(event) =>
                                    openRecord(event.currentTarget)
                                  }
                                >
                                  {col.render(r) ?? "Unrecorded"}
                                </Button>
                                {summary && <small>{summary}</small>}
                                {mobileDetail && (
                                  <span className="mobileassay">
                                    {mobileDetail.render(r)}
                                  </span>
                                )}
                              </>
                            ) : (
                              (col.render(r) ?? "Unrecorded")
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="actioncell">
                          <Actions
                            label={"Actions for " + name}
                            items={[["Open record", () => rowOpen(r)]]}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <Feedback
                query={list}
                empty={
                  query || Object.keys(filters).length
                    ? "No matching records."
                    : "No records in this queue."
                }
              />
            )}
            <TablePagination
              page={page}
              pageSize={limit}
              total={total}
              onPageChange={paginate}
              onPageSizeChange={(n) => {
                resize(n);
                paginate(0);
              }}
            />
          </section>
        </TabsContent>
      </Tabs>
      <Sheet
        open={Boolean(sheet)}
        onOpenChange={(v) => {
          if (!v) open(null);
        }}
      >
        <SheetContent
          hideClose
          className="benchsheet"
          onCloseAutoFocus={(event) => {
            const trigger = rowTrigger.current;
            rowTrigger.current = null;
            if (trigger?.isConnected) {
              event.preventDefault();
              trigger.focus();
            }
          }}
        >
          <SheetActions>
            {sheet?.notice && (
              <p className="notice" role="status">
                {sheet.notice}
              </p>
            )}
            {sheet?.mode === "rejection" && (
              <RejectionDelivery
                row={sheet.row}
                openLine={openLine}
                sent={() => {
                  open(null);
                  reload((n) => n + 1);
                }}
              />
            )}
            {sheet?.mode === "registration" && (
              <Registration
                complete={(p) => {
                  open({
                    mode: "patient",
                    patient: p,
                    notice: "Patient registered",
                  });
                  reload((n) => n + 1);
                }}
              />
            )}
            {sheet?.mode === "patient" && (
              <PatientProfile
                patient={sheet.patient}
                createOrder={(p) => show("order", { patient: p })}
                openCase={openCase}
              />
            )}
            {["order", "receive"].includes(sheet?.mode) && (
              <Intake
                mode={sheet.mode}
                initialPatient={sheet.patient}
                complete={afterCase}
              />
            )}
            {sheet?.mode === "case" && (
              <CaseDetail id={sheet.id} openLine={openLine} />
            )}
            {sheet?.mode === "detail" &&
              (detail.data ? (
                <Specimen
                  deskOnly={deskOnly}
                  key={detail.data.row.id + ":" + detail.data.row.revision}
                  row={detail.data.row}
                  actor={detail.data.callerId}
                  complete={afterLine}
                  openReferral={(row) => show("referral", { row })}
                  openOrder={openCase}
                  openReport={(r) => show("latest", { row: r })}
                />
              ) : (
                <Waiting query={detail} title="Test record" />
              ))}
            {sheet?.mode === "report" && (
              <ReportDetail id={sheet.id} openLine={openLine} />
            )}
            {sheet?.mode === "latest" && (
              <Latest row={sheet.row} openLine={openLine} />
            )}
            {sheet?.mode === "catalog" && <CatalogEntry row={sheet.row} />}
            {sheet?.mode === "pendingReferrals" && <PendingReferrals match={(submission, receivingSite)=>show("receiveReferral",{submission,receivingSite})}/>}
            {sheet?.mode === "receiveReferral" && (
              <ReceiveReferral submission={sheet.submission} receivingSite={sheet.receivingSite} canRegister={registration.length > 0}
                complete={(id) => afterCase("Referral received", id)}
              />
            )}
            {sheet?.mode === "statistics" && <Statistics />}
            {sheet?.mode === "referral" && (
              <Referral
                row={sheet.row}
                complete={(id) => afterLine("Referral updated", id)}
              />
            )}
            {sheet?.mode === "guide" && <Guide />}
            {sheet?.mode === "setup" && (
              <LabSetup
                saved={() => {
                  open(null);
                  reload((n) => n + 1);
                }}
              />
            )}
            {sheet?.mode === "archive" && (
              <Archive deskOnly={deskOnly} openLine={openLine} />
            )}
            {["enrol", "scheme", "newCycle", "cycle"].includes(sheet?.mode) && (
              <Eqa
                key={[sheet.mode, sheet.id, refresh].join("-")}
                mode={sheet.mode}
                id={sheet.id}
                refresh={refresh}
                show={(mode, id, changed) => {
                  if (changed) reload((n) => n + 1);
                  show(mode, { id });
                }}
              />
            )}
            {sheet?.mode === "qualitySetup" && (
              <QualitySetup
                saved={(id) => {
                  reload((n) => n + 1);
                  show("control", { id });
                }}
              />
            )}
            {sheet?.mode === "control" && <QualityDetail id={sheet.id} />}
          </SheetActions>
        </SheetContent>
      </Sheet>
    </main>
  );
}
function RejectionDelivery({ row, openLine, sent }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    try {
      const r = await invoke("send_rejection", { id: row.id });
      if (r.state === "sent") sent();
      else setError(r.message || "Still pending.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title={row.accession}
        desc={[row.assay, row.site].filter(Boolean).join(" · ")}
        items={[
          ["Send rejection to CE", retry, busy],
          ["Open test record", () => openLine(row.specimen)],
        ]}
      />
      <p>
        {
          row.resource?.extension?.[0]?.extension?.find(
            (e) => e.url === "reason",
          )?.valueString
        }
      </p>
      {(error || row.last_error) && (
        <p role="alert">{error || row.last_error}</p>
      )}
    </>
  );
}
function Latest({ row, openLine }) {
  const query = useQuery("edition_latest", { id: row.id });
  return query.data ? (
    <ReportDetail id={query.data.id} openLine={openLine} />
  ) : (
    <Waiting query={query} title="Issued report" />
  );
}
function Archive({ openLine, deskOnly }) {
  const [q, set] = useState(""),
    [page, turn] = useState(0),
    query = useQuery(deskOnly ? "desk_queue" : "queue", {
      q,
      limit: 10,
      offset: page * 10,
    });
  return (
    <>
      <Heading title="Find test orders" />
      <SearchBox
        label="Find accession"
        value={q}
        onChange={(s) => {
          set(s);
          turn(0);
        }}
      />
      {query.data?.rows.length ? (
        <Bleed className="sheet-rows linelist">
          {query.data.rows.map((r) => (
            <Button variant="ghost" key={r.id} onClick={() => openLine(r.id)}>
              <span>
                {r.accession}
                <small>{r.assay}</small>
              </span>
              <Status stage={r.stage} />
            </Button>
          ))}
        </Bleed>
      ) : (
        <Feedback query={query} empty="No matching tests." />
      )}
      <div>
        <Button variant="ghost" disabled={!page} onClick={() => turn(page - 1)}>
          Previous
        </Button>
        <Button
          variant="ghost"
          disabled={(page + 1) * 10 >= (query.data?.count || 0)}
          onClick={() => turn(page + 1)}
        >
          Next
        </Button>
      </div>
    </>
  );
}
window.openldr.ready.then(() => createRoot(document.getElementById("bench")).render(<App />));
