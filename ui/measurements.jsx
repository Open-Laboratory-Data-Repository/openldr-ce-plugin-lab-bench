import { SheetEmpty } from "./controls";
import { Badge } from "@/components/ui/badge";
export function intervalLabel(band) {
  if (!band) return "";
  const extent =
    band.low != null && band.high != null
      ? [band.low, "to", band.high].join(" ")
      : band.low != null
        ? "At least " + band.low
        : band.high != null
          ? "Up to " + band.high
          : "";
  const age =
    band.ageLow != null || band.ageHigh != null
      ? "Age " +
        (band.ageLow ?? "0") +
        " to " +
        (band.ageHigh ?? "any") +
        " " +
        (band.ageUnit || "y")
      : "";
  return [
    band.name,
    [extent, band.unit].filter(Boolean).join(" "),
    band.sex,
    age,
    band.pregnancy,
    band.country,
    band.validFrom && "From " + band.validFrom,
    band.validTo && "Until " + band.validTo,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function readingLabel(m) {
  if (Array.isArray(m.value))
    return m.value.map((v) => v.display || v.code).join(", ");
  if (m.type === "boolean") return m.value === "true" ? "Yes" : "No";
  return [m.value, m.unit].filter((v) => v != null && v !== "").join(" ");
}
export function NarrativeResult({ children }) {
  return <ul className="reported-narrative"><li>{children}</li></ul>;
}
export function Measurements({ values, narrative }) {
  if (!values?.length)
    return narrative ? (
      <NarrativeResult>{narrative}</NarrativeResult>
    ) : (
      <SheetEmpty>No reported results.</SheetEmpty>
    );
  return (
    <dl className="sheet-rows measurements">
      {values.map((v) => (
        <div key={JSON.stringify([v.system, v.code])}>
          <dt>{v.label}</dt>
          <dd>
            <strong>{readingLabel(v)}</strong>
            {v.interpretation && (
              <Badge
                variant="outline"
                className={
                  v.interpretation.startsWith("Critical")
                    ? "text-destructive"
                    : ""
                }
              >
                {v.interpretation}
              </Badge>
            )}
            {v.band && (
              <small>Reference interval · {intervalLabel(v.band)}</small>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
