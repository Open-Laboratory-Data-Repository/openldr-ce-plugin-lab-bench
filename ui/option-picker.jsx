import { useId, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, titleOf } from "./data";
export const codingKey = (c) => JSON.stringify([c.system, c.code]);
const codingLabel = (c) => c.display || c.code;
export function CodingSelect({
  id,
  label,
  options,
  selected = [],
  change,
  multiple,
}) {
  const chosen = selected || [];
  const all = new Map([...chosen, ...options].map((c) => [codingKey(c), c]));
  if (multiple)
    return (
      <MultiSelect
        id={id}
        aria-label={label}
        options={[...all].map(([value, c]) => ({
          value,
          label: codingLabel(c),
        }))}
        value={chosen.map(codingKey)}
        onChange={(keys) => change(keys.map((k) => all.get(k)))}
        placeholder="Select answers"
        removeLabel={(t) => "Remove " + t}
      />
    );
  return (
    <Select
      value={chosen.length ? codingKey(chosen[0]) : ""}
      onValueChange={(k) => change(k === "clear" ? [] : [all.get(k)])}
    >
      <SelectTrigger id={id} aria-label={label} className="w-full">
        <SelectValue placeholder="Select an answer" />
      </SelectTrigger>
      <SelectContent>
        {chosen.length > 0 && (
          <SelectItem value="clear">Clear answer</SelectItem>
        )}
        {[...all].map(([k, c]) => (
          <SelectItem key={k} value={k}>
            {codingLabel(c)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function RemotePicker({
  id,
  label,
  placeholder,
  op = "directory",
  args,
  selected = [],
  onPick,
  multiple = false,
  optional = false,
}) {
  const [open, toggle] = useState(false),
    [q, search] = useState(""),
    [page, turn] = useState(0);
  const listId = useId(),
    size = op === "result_options" ? 30 : 15;
  const query = useQuery(open ? op : null, {
    ...args,
    q,
    limit: size,
    offset: page * size,
  });
  const opts = query.data?.rows ?? query.data?.contains ?? [];
  const code = (r) =>
    args.kind === "facility"
      ? r.id
      : args.kind === "test"
        ? r.code
        : codingKey(r);
  const name = (r) =>
    r.name || (args.kind === "test" ? titleOf(r) : codingLabel(r));
  const total = query.data?.total ?? query.data?.count;
  function close(v) {
    toggle(v);
    if (!v) {
      search("");
      turn(0);
    }
  }
  function pick(r) {
    onPick(r);
    if (!multiple) close(false);
  }
  function keys(e) {
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    const els = [...e.currentTarget.querySelectorAll('[role="option"]')];
    if (!els.length) return;
    e.preventDefault();
    const pos = els.indexOf(document.activeElement);
    els[
      (pos + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length
    ].focus();
  }
  return (
    <Popover modal open={open} onOpenChange={close}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          role="combobox"
          aria-label={label}
          aria-controls={listId}
          aria-expanded={open}
          aria-haspopup="listbox"
          variant="outline"
          className="option-trigger"
        >
          <span>{selected.map(name).join(", ") || placeholder}</span>
          <ChevronsUpDown size={15} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="option-menu" align="start" onKeyDown={keys}>
        <Input
          autoFocus
          type="search"
          value={q}
          aria-label={"Search " + label}
          placeholder={"Search " + label.toLowerCase()}
          onChange={(e) => {
            search(e.target.value);
            turn(0);
          }}
        />
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          aria-multiselectable={multiple || undefined}
        >
          {optional && selected.length > 0 && (
            <Button
              role="option"
              aria-selected={false}
              variant="ghost"
              onClick={() => pick(null)}
            >
              Clear selection
            </Button>
          )}
          {opts.map((r) => {
            const active = selected.some((s) => code(s) === code(r));
            return (
              <Button
                key={code(r)}
                role="option"
                aria-selected={active}
                variant="ghost"
                onClick={() => pick(r)}
              >
                <span>{name(r)}</span>
                {active && <Check size={14} />}
              </Button>
            );
          })}
          {query.error ? (
            <p role="alert">{query.error}</p>
          ) : !query.data ? (
            <p role="status">Searching…</p>
          ) : (
            !opts.length && <p>No matches</p>
          )}
        </div>
        {(page > 0 ||
          (total != null
            ? total > (page + 1) * size
            : opts.length === size)) && (
          <footer>
            <Button
              size="sm"
              variant="ghost"
              disabled={!page}
              onClick={() => turn(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={
                !query.data ||
                (total != null
                  ? (page + 1) * size >= total
                  : opts.length < size)
              }
              onClick={() => turn(page + 1)}
            >
              Next
            </Button>
          </footer>
        )}
      </PopoverContent>
    </Popover>
  );
}
