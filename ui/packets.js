// Portable documents carry data only. Studio makes the release decision after import.
export const worksheetKind = "openldr.laboratory.worksheet.v1";
export const reportKind = "openldr.laboratory.report.v1";
export const referralKind = "openldr.laboratory.referral.v1";
export async function readPacket(file, kind) {
  if (!file || file.size > 8 * 1024 * 1024)
    throw Error("Choose a laboratory JSON file under 8 MB.");
  const p = JSON.parse(await file.text());
  if (kind && p.kind !== kind)
    throw Error("That file belongs to a different workflow.");
  return p;
}
export function safeName(id) {
  return String(id)
    .replace(/[^a-z0-9_-]/gi, "_")
    .slice(0, 48);
}
export function savePacket(p, name) {
  return window.openldr.files.download({
    filename: safeName(name) + ".json",
    mime: "application/json",
    text: JSON.stringify(p, null, 2),
  });
}
