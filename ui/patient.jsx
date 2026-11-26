import { Check, Search } from "lucide-react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { LoadingState } from "@/components/ui/spinner";
import { TablePagination } from "@/components/ui/table-pagination";
import { Heading, SheetActions, SheetEmpty } from "./controls";
import { useQuery } from "./data";

function PatientDirectory({ browse, selected, choose }) {
  const [q, search] = useState("");
  const [submitted, submit] = useState("");
  const [page, turn] = useState(0);
  const [size, resize] = useState(10);
  const term = browse ? q.trim() : submitted;
  const enabled = browse || !!term;
  const result = useQuery(enabled ? "patients" : null, {
    q: term,
    exact: !browse,
    limit: size,
    offset: page * size,
  });
  const label = browse
    ? "Search by name or patient ID"
    : "Exact patient identifier";
  function find() {
    submit(q.trim());
    turn(0);
  }
  return (
    <>
      <Heading
        title={browse ? "Choose patient" : "Find patient"}
        items={selected ? [["Clear selection", () => choose(null)]] : []}
      />
      <div className="patient-find" role="search" aria-label="Patient lookup">
        <Input
          type="search"
          autoFocus
          aria-label={label}
          placeholder={label}
          value={q}
          maxLength={200}
          onChange={(event) => {
            search(event.target.value);
            submit("");
            turn(0);
          }}
          onKeyDown={(event) => {
            if (
              !browse &&
              event.key === "Enter" &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              find();
            }
          }}
        />
        {!browse && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Find patient"
            disabled={!q.trim()}
            onClick={find}
          >
            <Search size={16} />
          </Button>
        )}
      </div>
      {enabled &&
        (result.error ? (
          <p role="alert">{result.error}</p>
        ) : !result.data ? (
          <LoadingState />
        ) : result.data.rows.length ? (
          <div className="sheet-rows linelist">
            {result.data.rows.map((row) => {
              const patient = {
                ref: row.pluginRef,
                name: row.name,
                birthDate: row.birthDate,
              };
              const details = [
                row.birthDate,
                ...row.identifiers.map((id) => id.value).filter(Boolean),
                row.managingFacility?.name,
              ].filter(Boolean);
              return (
                <Button
                  key={patient.ref}
                  variant="ghost"
                  aria-pressed={selected?.ref === patient.ref}
                  onClick={() => choose(patient)}
                >
                  <span>
                    {patient.name || "Unnamed patient"}
                    <small>{details.join(" · ")}</small>
                  </span>
                  {selected?.ref === patient.ref && <Check size={16} />}
                </Button>
              );
            })}
          </div>
        ) : (
          <SheetEmpty>No matching patient</SheetEmpty>
        ))}
      {result.data && (
        <TablePagination
          page={page}
          pageSize={size}
          total={result.data.total}
          onPageChange={turn}
          onPageSizeChange={(n) => {
            resize(n);
            turn(0);
          }}
        />
      )}
    </>
  );
}

export function PatientField({ selected, pick }) {
  const id = useId();
  const [open, toggle] = useState(false);
  const caps = window.openldr.capabilities;
  const browse = caps.includes("patients.view");
  if (!browse && !caps.includes("patients.find")) return null;
  function choose(patient) {
    pick(patient);
    toggle(false);
  }
  return (
    <>
      <Label htmlFor={id}>Patient</Label>
      <Sheet open={open} onOpenChange={toggle}>
        <SheetTrigger asChild>
          <Button variant="outline" id={id} className="option-trigger">
            <span>
              {selected
                ? [selected.name || "Unnamed patient", selected.birthDate]
                    .filter(Boolean)
                    .join(" · ")
                : browse
                  ? "Choose patient"
                  : "Find by identifier"}
            </span>
            <Search size={16} />
          </Button>
        </SheetTrigger>
        <SheetContent hideClose className="benchsheet">
          {open && (
            <SheetActions>
              <PatientDirectory
                browse={browse}
                selected={selected}
                choose={choose}
              />
            </SheetActions>
          )}
        </SheetContent>
      </Sheet>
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
