import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useQuery } from "./data";

function CodedField({ id, index, field, value = [], set }) {
  const [query, search] = useState(""),
    [expanded, open] = useState(false),
    [page, paginate] = useState(0);
  const found = useQuery("result_options", {
    id,
    index,
    q: query,
    offset: page * 30,
  });
  const selected = value || [];
  function choose(item) {
    const has = selected.some(
      (v) => v.code === item.code && v.system === item.system,
    );
    if (field.resultType === "coded") {
      set(has ? [] : [item]);
      open(false);
    } else
      set(
        has
          ? selected.filter(
              (v) => v.code !== item.code || v.system !== item.system,
            )
          : [...selected, item],
      );
  }
  return (
    <div>
      <Button
        id={"r" + index}
        className="codebtn"
        variant="outline"
        aria-expanded={expanded}
        onClick={() => open(!expanded)}
      >
        {selected.length
          ? selected.map((v) => v.display || v.code).join(", ")
          : "Select an answer"}
      </Button>
      {expanded && (
        <>
          <Input
            aria-label={"Find " + field.label + " answers"}
            placeholder="Find an answer"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              paginate(0);
            }}
          />
          <div className="choices">
            {found.error ? (
              <p role="alert">{found.error}</p>
            ) : !found.data ? (
              <small>Loading…</small>
            ) : !found.data.contains?.length ? (
              <small>No matches</small>
            ) : (
              found.data.contains.map((item) => (
                <Button
                  variant="ghost"
                  aria-pressed={selected.some(
                    (v) => v.code === item.code && v.system === item.system,
                  )}
                  key={JSON.stringify([item.system, item.code])}
                  onClick={() => choose(item)}
                >
                  {item.display || item.code}
                  {selected.some(
                    (v) => v.code === item.code && v.system === item.system,
                  ) && <Check size={12} />}
                </Button>
              ))
            )}
          </div>
          {(page > 0 || found.data?.total > 30) && (
            <div>
              <Button
                variant="ghost"
                disabled={!page}
                onClick={() => paginate(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="ghost"
                disabled={(page + 1) * 30 >= found.data?.total}
                onClick={() => paginate(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export function initialValue(row, p, i, signature) {
  if (row.draft && row.draft.signature === signature)
    return row.draft.answers[i] ?? null;
  return (
    row.result_values?.find((v) => v.system === p.system && v.code === p.code)
      ?.value ?? null
  );
}
export function ResultFields({
  row,
  schema,
  answers,
  setAnswers,
  result,
  record,
}) {
  if (schema.error)
    return (
      <p role="alert" className="error">
        {schema.error}
      </p>
    );
  if (!schema.data) return <p>Loading result fields…</p>;
  const fields = schema.data.fields;
  if (!fields.length)
    return (
      <section>
        <Label htmlFor="result">Result as reported</Label>
        <Textarea
          id="result"
          maxLength={2000}
          value={result}
          onChange={(e) => record(e.target.value)}
          placeholder="Enter the result and applicable units"
        />
      </section>
    );
  function control(p, i) {
    const props = { id: "r" + i },
      v =
        answers[i] === undefined
          ? initialValue(row, p, i, schema.data.signature)
          : answers[i],
      set = (value) => setAnswers((old) => ({ ...old, [i]: value }));
    if (["coded", "multicoded"].includes(p.resultType))
      return <CodedField id={row.id} index={i} field={p} value={v} set={set} />;
    if (p.resultType === "boolean")
      return (
        <Select
          value={v || ""}
          onValueChange={(v) => set(v === "unset" ? null : v)}
        >
          <SelectTrigger {...props}>
            <SelectValue placeholder="Select an answer" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="true">Yes</SelectItem>
            <SelectItem value="false">No</SelectItem>
            {p.required === false && (
              <SelectItem value="unset">Clear</SelectItem>
            )}
          </SelectContent>
        </Select>
      );
    return (
      <Input
        {...props}
        type={p.resultType === "date" ? "date" : "text"}
        inputMode={p.resultType === "numeric" ? "decimal" : undefined}
        value={v ?? ""}
        onChange={(e) => set(e.target.value)}
        maxLength={p.maxLength ?? 2000}
      />
    );
  }
  return (
    <section>
      <h3>Result entry</h3>
      <div className="resultfields">
        {fields.map((p, i) => (
          <div className="fieldrow" key={JSON.stringify([p.system, p.code])}>
            <Label htmlFor={"r" + i}>
              {p.label}
              {p.unit && <small>{p.unit}</small>}
              {p.band && (
                <small>
                  Reference: {p.band.low ?? "…"} to {p.band.high ?? "…"}{" "}
                  {p.band.unit}
                </small>
              )}
              {p.required === false && <small>Optional</small>}
            </Label>
            {control(p, i)}
          </div>
        ))}
      </div>
    </section>
  );
}
