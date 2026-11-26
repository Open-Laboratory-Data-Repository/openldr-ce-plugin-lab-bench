import { useRef, useState } from "react";
import { Anchor as PopoverAnchor } from "@radix-ui/react-popover";
import { ArrowUpRight, Check, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { stages, useQuery } from "./data";

export function PatientLookup({ openPatient, register }) {
  const [value, setValue] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const matches = useQuery(open ? "patient_find" : null, { identifier });
  function submit() {
    if (!value.trim()) return;
    setIdentifier(value.trim());
    setOpen(true);
  }
  function choose(action) {
    setOpen(false);
    action();
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="patient-search">
          <Input
            id="lookup"
            ref={input}
            type="search"
            maxLength={200}
            autoComplete="off"
            aria-label="Patient identifier"
            placeholder="Search by patient ID…"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Find patient"
            disabled={!value.trim()}
            onClick={submit}
          >
            <Search size={15} />
          </Button>
        </div>
      </PopoverAnchor>
      <PopoverContent
        aria-label="Patient matches"
        align="start"
        className="patient-matches"
        onCloseAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={() => input.current?.focus()}
      >
        {matches.error ? (
          <p role="alert">{matches.error}</p>
        ) : !matches.data ? (
          <p role="status">Searching…</p>
        ) : matches.data.rows.length ? (
          matches.data.rows.map((p) => (
            <Button
              key={p.ref}
              variant="ghost"
              onClick={() => choose(() => openPatient(p))}
            >
              <span>
                {p.name}
                <small>{p.birthDate}</small>
              </span>
              <ArrowUpRight size={14} />
            </Button>
          ))
        ) : (
          <>
            <p role="status">No patient matches this identifier.</p>
            <Button variant="ghost" onClick={() => choose(register)}>
              Register patient
              <ArrowUpRight size={14} />
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function ReceptionQueues({
  localStages,
  stage,
  counts,
  deskOnly,
  selectStage,
  navigate,
}) {
  const links = [
    ["entry", "received", "Ready for testing"],
    ["review", "handoff", "Awaiting review"],
    ["review", "completed", "Ready to issue"],
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Queues">
          <span className="queue-button-label">
            {stage === "all" ? "Queues" : stages[stage]}
          </span>
          <ChevronDown size={14} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="queue-menu">
        <div className="queue-label">Reception</div>
        {["all", ...localStages].map((s) => (
          <DropdownMenuItem key={s} onSelect={() => selectStage(s)}>
            <span>{s === "all" ? "All arrivals" : stages[s]}</span>
            {stage === s && <Check size={13} />}
            <small>{s === "all" ? "" : counts?.[s]}</small>
          </DropdownMenuItem>
        ))}
        {!deskOnly && (
          <>
            <DropdownMenuSeparator />
            <div className="queue-label">Other departments</div>
            {links.map(([desk, s, label]) => (
              <DropdownMenuItem key={s} onSelect={() => navigate(desk, s)}>
                <span>{label}</span>
                <small>{counts?.[s]}</small>
                <ArrowUpRight size={13} />
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
