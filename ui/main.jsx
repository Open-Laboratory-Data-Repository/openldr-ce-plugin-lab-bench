import { LabSetup } from "./setup";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ClipboardList,
  FileCheck2,
  FlaskConical,
  Inbox,
  Microscope,
  ScanLine,
  ShieldCheck,
  Users,
  UserRoundSearch,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Actions, Feedback, SearchBox, Status } from "./controls";
import { CatalogEntry, Intake, Specimen } from "./details";
import {
  Registration,
  PatientProfile,
  CaseDetail,
  ReportDetail,
  Waiting,
} from "./registers";
import { Guide } from "./guide";
import { useQuery, invoke, stages, dateOf, titleOf } from "./data";
import { QualityDetail, QualitySetup } from "./quality";

const desks = {
  reception: {
    title: "Reception",
    icon: Inbox,
    heading: "Specimen arrivals",
    description:
      "Look up an accession, receive a specimen or arrange a redraw.",
    stages: ["ordered", "returned", "rejected"],
  },
  patients: {
    title: "Patients",
    icon: Users,
    heading: "Patient register",
    description:
      "Find a patient in CE to open their laboratory history or place an order.",
    op: "patients",
  },
  orders: {
    title: "Orders",
    icon: ClipboardList,
    heading: "Requisition register",
    description: "Track the tests requested together by a facility.",
    op: "requisitions",
  },
  entry: {
    title: "Result entry",
    icon: Microscope,
    heading: "Testing queue",
    description: "Claim a test, enter results or continue a saved draft.",
    stages: ["received", "running", "held"],
  },
  review: {
    title: "Review",
    icon: ShieldCheck,
    heading: "Result review",
    description:
      "Check submitted values, return a result or issue the reviewed report.",
    stages: ["handoff", "completed", "publishing"],
  },
  reports: {
    title: "Reports",
    icon: FileCheck2,
    heading: "Issued reports",
    description: "Read signed editions and download the report sent to CE.",
    op: "editions",
  },
  quality: {
    title: "Quality",
    icon: Activity,
    heading: "Quality register",
    description:
      "Record control measurements and proficiency samples against their assigned limits.",
    op: "quality_list",
  },
  catalog: {
    title: "Test catalog",
    icon: BookOpen,
    heading: "Available tests",
    description:
      "Find enabled tests, specimen requirements and expected reporting times.",
    op: "directory",
  },
};
function App() {
  const [view, setView] = useState("reception"),
    [stage, filterStage] = useState("all"),
    [query, search] = useState(""),
    [page, paginate] = useState(0),
    [limit, resize] = useState(10),
    [refresh, reload] = useState(0),
    [sheet, open] = useState(null),
    [patientSearch, setPatientSearch] = useState(""),
    [lookup, findPatient] = useState(""),
    [section, setSection] = useState("");
  const desk = desks[view],
    patientBrowse = window.openldr?.capabilities?.includes("patients.view");
  const deskOnly =
    window.openldr?.capabilities?.includes("bench.intake") &&
    !window.openldr?.capabilities?.includes("bench.operate");
  const counts = useQuery("overview", {}, refresh);
  const detail = useQuery(
    sheet?.mode === "detail" ? (deskOnly ? "desk_specimen" : "specimen") : null,
    { id: sheet?.id },
    refresh,
  );
  const patient = useQuery(
    view === "reception" && lookup ? "patient_find" : null,
    { identifier: lookup },
  );
  const scopedStages = stage === "all" ? desk.stages : [stage];
  const list = useQuery(
    desk.op || (deskOnly ? "desk_queue" : "queue"),
    {
      q: query,
      limit,
      offset: page * limit,
      ...(desk.stages ? { stages: scopedStages } : {}),
      ...(view === "patients" ? { exact: !patientBrowse } : {}),
      ...(view === "catalog" ? { kind: "test" } : {}),
      ...(view === "entry" && section ? { section } : {}),
    },
    refresh,
  );
  function go(next) {
    setView(next);
    filterStage("all");
    paginate(0);
    search("");
    setSection("");
  }
  function selectStage(s) {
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
    if (view === "patients")
      openPatient({ ref: r.pluginRef, name: r.name, birthDate: r.birthDate });
    else if (view === "orders") openCase(r.id);
    else if (view === "reports" || view === "quality")
      show(view === "reports" ? "report" : "control", { id: r.id });
    else if (view === "catalog") show("catalog", { row: r });
    else openLine(r.id);
  };
  const names = {
    patients: ["Patient", "Birth date", "Managing facility"],
    orders: ["Requisition", "Requested tests", "Ordering site"],
    reports: ["Accession", "Report", "Approved by"],
    catalog: ["Test", "Section", "Expected time"],
    quality: ["Program / lot", "Test", "Assigned range"],
  };
  const headers = names[view] || ["Accession", "Test / section", "Stage"];
  const rows = list.data?.rows || [],
    total = list.data?.count ?? list.data?.total ?? 0;
  function cells(r) {
    if (view === "patients")
      return [
        r.name || "Unnamed patient",
        r.birthDate || "Unknown",
        r.managingFacility?.display || "Unrecorded",
      ];
    if (view === "orders") return [r.accession, r.tests.join(" · "), r.site];
    if (view === "reports") return [r.accession, r.assay, r.signed_by];
    if (view === "catalog")
      return [
        titleOf(r),
        r.category || "Unspecified",
        r.expectedTatHours == null ? "Unspecified" : r.expectedTatHours + " h",
      ];
    if (view === "quality")
      return [r.accession, r.assay, r.low + " – " + r.high + " " + r.unit];
    return [r.accession, r.assay, <Status stage={r.stage} />];
  }
  const subtitle = (r) =>
    view === "patients"
      ? ""
      : view === "quality"
        ? r.kind === "control"
          ? "Internal control"
          : "Proficiency sample"
        : view === "catalog"
          ? r.testCode
          : view === "reports"
            ? (r.superseded_by ? "Superseded · " : "") +
              "Edition " +
              r.edition +
              " · " +
              dateOf(r.issued)
            : view === "orders"
              ? dateOf(r.created_at)
              : r.site;
  const actions = [
    ["Register patient", () => show("registration")],
    ["Create order", () => show("order")],
    ["Receive walk-in", () => show("receive")],
    ...(view === "quality" &&
    window.openldr?.capabilities?.includes("bench.review")
      ? [["Add quality program", () => show("qualitySetup")]]
      : []),
    ["Refresh", () => reload((n) => n + 1)],
    ...(window.openldr?.capabilities?.includes("bench.configure")
      ? [["Lab setup", () => show("setup")]]
      : []),
    ["User guide", () => show("guide")],
  ];
  const Icon = desk.icon;
  return (
    <main className="laboratory">
      <header className="mast">
        <div className="identity">
          <div className="brandmark">
            <FlaskConical size={22} />
          </div>
          <div>
            <h1>Laboratory</h1>
          </div>
        </div>
        <Actions label="Laboratory actions" primary items={actions} />
      </header>
      <nav aria-label="Laboratory departments" className="departments">
        {Object.entries(desks)
          .filter(
            ([key]) =>
              !deskOnly ||
              ["reception", "patients", "orders", "catalog"].includes(key),
          )
          .map(([key, { title, icon: Mark }]) => (
            <Button
              key={key}
              variant="ghost"
              aria-current={key === view ? "page" : undefined}
              onClick={() => go(key)}
            >
              <Mark size={15} />
              {title}
            </Button>
          ))}
      </nav>
      <div className="workspace">
        <section className="sectionintro">
          <div>
            <span className="deskicon">
              <Icon size={19} />
            </span>
            <h2>{desk.title}</h2>
          </div>
          <p>{desk.description}</p>
        </section>
        {view === "reception" && (
          <section className="deskgrid">
            <div className="lookup">
              <div className="linehead">
                <UserRoundSearch size={20} />
                <h3>Patient check-in</h3>
              </div>
              <div className="lookupform">
                <Label htmlFor="lookup">Patient identifier</Label>
                <div>
                  <Input
                    id="lookup"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") findPatient(patientSearch.trim());
                    }}
                    placeholder="Scan or enter an exact identifier"
                    value={patientSearch}
                    onChange={(e) => {
                      setPatientSearch(e.target.value);
                      findPatient("");
                    }}
                  />
                  <Button
                    onClick={() => findPatient(patientSearch.trim())}
                    variant="outline"
                    aria-label="Find patient"
                    disabled={!patientSearch.trim()}
                  >
                    <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
              {lookup &&
                (patient.error ? (
                  <p role="alert">{patient.error}</p>
                ) : !patient.data ? (
                  <small>Searching…</small>
                ) : patient.data.rows.length ? (
                  patient.data.rows.map((p) => (
                    <Button
                      key={p.ref}
                      variant="ghost"
                      onClick={() => openPatient(p)}
                    >
                      {p.name} · {p.birthDate}
                      <ArrowUpRight size={14} />
                    </Button>
                  ))
                ) : (
                  <small>No match. Register the patient from Actions.</small>
                ))}
            </div>
            <div className="dispatch">
              <h3>Department queues</h3>
              {(deskOnly
                ? [
                    ["reception", "ordered", "Expected"],
                    ["reception", "returned", "Returned"],
                    ["reception", "rejected", "Redraws"],
                  ]
                : [
                    ["entry", "received", "Ready for testing"],
                    ["review", "handoff", "Awaiting review"],
                    ["review", "completed", "Ready to issue"],
                  ]
              ).map(([desk, s, label]) => (
                <Button
                  key={s}
                  variant="ghost"
                  onClick={() => {
                    go(desk);
                    selectStage(s);
                  }}
                >
                  <span>{label}</span>
                  <b>{counts.data?.[s] ?? "…"}</b>
                  <ArrowRight size={14} />
                </Button>
              ))}
            </div>
          </section>
        )}
        <section className="ledger">
          <div className="toolbar">
            <div className="linehead">
              <h2>{desk.heading}</h2>
              <span className="count">{list.data ? total : "…"}</span>
            </div>
            <SearchBox
              value={query}
              label={
                view === "patients"
                  ? patientBrowse
                    ? "Search patients"
                    : "Exact patient identifier"
                  : view === "catalog"
                    ? "Search tests"
                    : view === "quality"
                      ? "Find program or lot"
                      : "Find accession"
              }
              onChange={setSearch}
            />
          </div>
          {desk.stages && (
            <div className="statusfilters">
              <Button
                variant={stage === "all" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => selectStage("all")}
              >
                All
              </Button>
              {desk.stages.map((s) => (
                <Button
                  variant={stage === s ? "secondary" : "ghost"}
                  size="sm"
                  key={s}
                  onClick={() => selectStage(s)}
                >
                  {stages[s]} <small>{counts.data?.[s] ?? ""}</small>
                </Button>
              ))}
              {view === "entry" && (
                <Input
                  value={section}
                  aria-label="Filter by section code"
                  placeholder="Section code"
                  onChange={(e) => {
                    setSection(e.target.value);
                    paginate(0);
                  }}
                />
              )}
            </div>
          )}
          {view === "orders" && (
            <div className="regswitch">
              <Button size="sm" variant="ghost" onClick={() => show("archive")}>
                Find earlier test orders <ArrowUpRight size={13} />
              </Button>
            </div>
          )}
          {rows.length ? (
            <Table wrapperClassName="min-h-0 flex-1">
              <TableHeader>
                <TableRow>
                  {headers.map((h) => (
                    <TableHead key={h}>{h}</TableHead>
                  ))}
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const [a, b, c] = cells(r);
                  return (
                    <TableRow key={r.id || r.pluginRef || r.code}>
                      <TableCell>
                        <Button
                          variant="ghost"
                          className={
                            "rowlink " + (r.accession ? "accession" : "")
                          }
                          onClick={() => rowOpen(r)}
                        >
                          {a}
                        </Button>
                        <small>
                          {r.urgent && "Urgent · "}
                          {subtitle(r)}
                        </small>
                        <span className="mobileassay">{b}</span>
                      </TableCell>
                      <TableCell>{b}</TableCell>
                      <TableCell>{c}</TableCell>
                      <TableCell className="actioncell">
                        <Actions
                          label={"Actions for " + a}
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
                query ? "No matching records." : "No records in this queue."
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
      </div>
      <Sheet
        open={Boolean(sheet)}
        onOpenChange={(v) => {
          if (!v) open(null);
        }}
      >
        <SheetContent className="benchsheet">
          {sheet?.notice && (
            <p className="notice" role="status">
              {sheet.notice}
            </p>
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
          {sheet?.mode === "qualitySetup" && (
            <QualitySetup
              saved={(id) => {
                reload((n) => n + 1);
                show("control", { id });
              }}
            />
          )}
          {sheet?.mode === "control" && <QualityDetail id={sheet.id} />}
        </SheetContent>
      </Sheet>
    </main>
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
      <SheetTitle>Find test orders</SheetTitle>
      <SearchBox
        label="Find accession"
        value={q}
        onChange={(s) => {
          set(s);
          turn(0);
        }}
      />
      {query.data?.rows.length ? (
        <div className="linelist">
          {query.data.rows.map((r) => (
            <Button variant="ghost" key={r.id} onClick={() => openLine(r.id)}>
              <span>
                {r.accession}
                <small>{r.assay}</small>
              </span>
              <Status stage={r.stage} />
            </Button>
          ))}
        </div>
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
createRoot(document.getElementById("bench")).render(<App />);
