import { Status } from "./controls";
import { dateOf, titleOf } from "./data";

function column(id, labelKey, render = (row) => row[id], sortable = true) {
  return { id, labelKey, render, sortable };
}
const accession = column("accession", "Accession");
const test = column("assay", "Test");
const stage = column("stage", "Stage", (row) => <Status stage={row.stage} />);
const facility = column("site", "Facility");
const section = column("section", "Section");
const priority = column("urgent", "Priority", (row) =>
  row.urgent ? "Urgent" : "Routine",
);
const edition = column("edition", "Edition", (row) =>
  row.superseded_by ? row.edition + " · Superseded" : row.edition,
);
const actor = column("owner_name", "Last handled by");
const lists = {
  reception: [accession, test, stage],
  patients: [
    column("name", "Patient", (row) => row.name || "Unnamed patient"),
    column("birthDate", "Birth date"),
    column(
      "facility",
      "Managing facility",
      (row) => row.managingFacility?.name || row.managingFacility?.reference,
    ),
  ],
  orders: [
    column("accession", "Requisition"),
    column("tests", "Requested tests", (row) => row.tests.join(" · "), false),
    column("site", "Ordering site"),
    column("requester", "Requested by"),
    priority,
  ],
  entry: [
    accession,
    test,
    column("sample_label", "Specimen label"),
    section,
    priority,
    stage,
  ],
  review: [accession, test, actor, priority, stage],
  rejections: [
    accession,
    test,
    facility,
    column("state", "Delivery", () => "Pending", false),
  ],
  reports: [
    accession,
    test,
    edition,
    column("signed_by", "Approved by"),
    column("issued", "Issued", (row) => dateOf(row.issued)),
  ],
  quality: [
    column("accession", "Program / lot"),
    test,
    facility,
    column(
      "limits",
      "Assigned range",
      (row) => row.low + " – " + row.high + " " + row.unit,
      false,
    ),
  ],
  schemes: [
    column("accession", "Scheme"),
    column("provider", "Provider"),
    facility,
  ],
  referrals: [
    accession,
    test,
    column("destination", "Reference lab", (row) => row.referral?.site, false),
    column(
      "tracking",
      "Tracking reference",
      (row) => row.referral?.tracking,
      false,
    ),
    stage,
  ],
  catalog: [
    column("test", "Test", titleOf),
    column("testCode", "Test code"),
    column("category", "Section"),
    column("expectedTatHours", "Expected time", (row) =>
      row.expectedTatHours == null ? null : row.expectedTatHours + " h",
    ),
  ],
};
export const registerColumns = (key) => lists[key];
const compactColumn = {
  reception: "stage",
  patients: "birthDate",
  orders: "urgent",
  entry: "stage",
  review: "stage",
  rejections: "state",
  reports: "edition",
  quality: "limits",
  schemes: "site",
  referrals: "stage",
  catalog: "category",
};
export function registerSummary(key, row) {
  switch (key) {
    case "orders":
      return dateOf(row.created_at);
    case "quality":
      return row.kind === "control" ? "Internal control" : "Proficiency sample";
    case "reception":
      return [row.urgent ? "Urgent" : "", row.site].filter(Boolean).join(" · ");
    case "entry":
    case "review":
    case "referrals":
      return row.site;
    default:
      return null;
  }
}
export function compactColumns(key, visible) {
  const first = visible[0];
  const companion =
    visible.find((col) => col !== first && col.id === compactColumn[key]) ||
    visible[visible.length - 1];
  return {
    first,
    companion,
    detail: visible.find((col) => col !== first && col !== companion),
  };
}
