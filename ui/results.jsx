import { CodingSelect, RemotePicker, codingKey } from "./option-picker";
import { intervalLabel } from "./measurements";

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

function CodedField({ id, index, field, value, set }) {
  const args = { id, index };
  const first = useQuery("result_options", { ...args, q: "", offset: 0 });
  const options = first.data?.contains || [],
    selected = value || [],
    multiple = field.resultType === "multicoded";
  if (first.error) return <p role="alert">{first.error}</p>;
  if (!first.data)
    return (
      <Button id={"r" + index} variant="outline" disabled className="w-full">
        Loading answers…
      </Button>
    );
  if (
    first.data.total != null
      ? first.data.total <= options.length
      : options.length < 30
  )
    return (
      <CodingSelect
        id={"r" + index}
        label={field.label}
        options={options}
        selected={selected}
        change={set}
        multiple={multiple}
      />
    );
  return (
    <RemotePicker
      id={"r" + index}
      label={field.label}
      placeholder="Select an answer"
      op="result_options"
      args={args}
      multiple={multiple}
      optional={!multiple}
      selected={selected}
      onPick={(r) => {
        if (!multiple) return set(r ? [r] : []);
        set(
          selected.some((c) => codingKey(c) === codingKey(r))
            ? selected.filter((c) => codingKey(c) !== codingKey(r))
            : [...selected, r],
        );
      }}
    />
  );
}
export function initialValue(row, p, i, signature, legacySignature) {
  if (row.draft && [signature, legacySignature].includes(row.draft.signature))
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
  selectedRange,
  pickRange,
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
          ? initialValue(
              row,
              p,
              i,
              schema.data.signature,
              schema.data.legacySignature,
            )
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
          <SelectTrigger {...props} className="w-full">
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
              {p.band && !p.bands?.length && (
                <small>
                  Reference: {p.band.low ?? "…"} to {p.band.high ?? "…"}{" "}
                  {p.band.unit}
                </small>
              )}
              {p.required === false && <small>Optional</small>}
            </Label>
            <div>
              {control(p, i)}
              {p.resultType === "numeric" && p.bands?.length > 0 && (
                <Select
                  value={
                    selectedRange(p, i)
                      ? JSON.stringify(selectedRange(p, i))
                      : "default"
                  }
                  onValueChange={(v) =>
                    pickRange(i, v === "default" ? null : JSON.parse(v))
                  }
                >
                  <SelectTrigger
                    className="mt-1 w-full"
                    aria-label={"Reference interval for " + p.label}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">
                      {p.band
                        ? "Patient match · " + intervalLabel(p.band)
                        : "No matched interval"}
                    </SelectItem>
                    {p.bands.map((b, i) => (
                      <SelectItem key={i} value={JSON.stringify(b)}>
                        {intervalLabel(b) || "Configured interval " + (i + 1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
