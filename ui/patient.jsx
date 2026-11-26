import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { invoke, useQuery } from "./data";
export function PatientField({ selected, pick }) {
  const [query, search] = useState(""),
    [rows, show] = useState(null),
    [error, fail] = useState(""),
    [busy, pending] = useState(false);
  async function find() {
    pending(true);
    fail("");
    show(null);
    try {
      show((await invoke("patient_find", { identifier: query })).rows);
    } catch (e) {
      fail(e.message);
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <Label htmlFor="patient-id">Patient</Label>
      <div>
        {selected ? (
          <div>
            <span>{selected.name}</span>{" "}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                pick(null);
                show(null);
                search("");
              }}
            >
              Clear
            </Button>
          </div>
        ) : (
          <>
            <Input
              id="patient-id"
              value={query}
              maxLength={200}
              placeholder="Exact patient identifier"
              disabled={busy}
              onChange={(e) => {
                search(e.target.value);
                show(null);
                fail("");
              }}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !query.trim()}
              onClick={find}
            >
              Find patient
            </Button>
          </>
        )}
        {!selected && rows && (
          <div className="choices">
            {rows.map((r, i) => (
              <Button key={r.ref} variant="ghost" onClick={() => pick(r)}>
                {r.name || "Unnamed patient"} ·{" "}
                {r.birthDate || "Birth date unknown"}
              </Button>
            ))}
            {!rows.length && <small>No matching patient</small>}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </>
  );
}
export function PatientName({ row }) {
  const query = useQuery(row.patient_ref ? "patient_name" : null, {
    id: row.id,
  });
  if (!row.patient_ref) return null;
  return (
    <>
      <dt>Patient</dt>
      <dd>
        {query.error ? "Patient details unavailable" : query.data?.name || "…"}
      </dd>
    </>
  );
}
