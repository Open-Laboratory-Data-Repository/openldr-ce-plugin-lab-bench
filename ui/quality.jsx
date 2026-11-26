import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DirectoryField } from "./details";
import { ReasonField, completeChoice } from "./reason-field";
import { Heading, SheetEmpty } from "./controls";
import { Waiting } from "./registers";
import { invoke, useQuery, dateOf } from "./data";
export function QualitySetup({ saved }) {
  const [form, set] = useState({
      name: "",
      unit: "",
      low: "",
      high: "",
      kind: "control",
      target: "",
      deviation: "",
    }),
    [site, facility] = useState(null),
    [test, assay] = useState(null),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const valid =
    site &&
    test &&
    form.name.trim() &&
    form.unit.trim() &&
    form.low !== "" &&
    form.high !== "" &&
    Number(form.high) > Number(form.low);
  async function save() {
    pending(true);
    try {
      const r = await invoke("quality_create", {
        ...form,
        target: form.target === "" ? null : Number(form.target),
        deviation: form.deviation === "" ? null : Number(form.deviation),
        low: Number(form.low),
        high: Number(form.high),
        facility: site.value,
        test: test.value,
      });
      saved(r.id);
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  return (
    <>
      <Heading
        title="Add quality program"
        desc="Use your control lot or proficiency provider’s assigned limits."
        items={[["Save program", save, !valid || busy]]}
      />
      <div className="fields">
        <Label htmlFor="program-kind">Program</Label>
        <Select
          value={form.kind}
          onValueChange={(kind) => set({ ...form, kind })}
        >
          <SelectTrigger id="program-kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="control">Internal control</SelectItem>
            <SelectItem value="proficiency">Proficiency sample</SelectItem>
          </SelectContent>
        </Select>
        <DirectoryField
          kind="facility"
          label="Facility"
          selection={site}
          set={facility}
        />
        <DirectoryField kind="test" label="Test" selection={test} set={assay} />
        {Object.entries({
          name: "Lot or cycle",
          unit: "Unit",
          low: "Lower limit",
          high: "Upper limit",
          target: "Assigned mean (optional)",
          deviation: "Standard deviation",
        }).map(([k, label]) => (
          <div className="fieldpair" key={k}>
            <Label htmlFor={"qc-" + k}>{label}</Label>
            <Input
              id={"qc-" + k}
              {...(["low", "high", "target", "deviation"].includes(k)
                ? { type: "number", inputMode: "decimal", step: "any" }
                : {})}
              value={form[k]}
              onChange={(e) => set({ ...form, [k]: e.target.value })}
            />
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function ticket() {
  return [...crypto.getRandomValues(new Uint32Array(4))].join("-");
}
export function QualityDetail({ id }) {
  const [page, turn] = useState(0),
    [refresh, reload] = useState(0),
    [pair, setPair] = useState(""),
    [value, enter] = useState(""),
    [note, record] = useState(null),
    [reading, select] = useState(null),
    [nonce, setNonce] = useState(ticket),
    [error, fail] = useState(""),
    [busy, pending] = useState(false);
  const choices = useQuery(reading ? "setup_get" : null, {}).data?.lists
    .corrective;
  const query = useQuery("quality_get", { id, offset: page * 10 }, refresh);
  if (!query.data) return <Waiting query={query} title="Quality program" />;
  const { program: p, runs } = query.data;
  async function save(op) {
    pending(true);
    fail("");
    try {
      await invoke(op, {
        id,
        value: Number(value),
        paired: pair === "" ? null : Number(pair),
        ticket: nonce,
        reading,
        reasonChoice: note,
      });
      select(null);
      record(null);
      enter("");
      setPair("");
      setNonce(ticket());
      turn(0);
      reload((n) => n + 1);
    } catch (e) {
      fail(e.message);
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <Heading
        title={p.accession}
        desc={p.assay + " · " + p.site}
        items={
          reading
            ? [
                [
                  "Save corrective action",
                  () => save("quality_close"),
                  !completeChoice(choices, note) || busy,
                ],
              ]
            : [
                [
                  "Record measurement",
                  () => save("quality_record"),
                  value === "" || !Number.isFinite(Number(value)) || busy,
                ],
              ]
        }
      />
      <dl className="facts">
        <dt>Program type</dt>
        <dd>
          {p.kind === "control" ? "Internal control" : "Proficiency sample"}
        </dd>
        <dt>Assigned limits</dt>
        <dd>
          {p.low} to {p.high} {p.unit}
        </dd>
      </dl>
      {p.target != null && (
        <>
          <h3>Levey-Jennings chart</h3>
          <QcPlot
            runs={runs.rows}
            target={p.target}
            sd={p.deviation}
            unit={p.unit}
          />
        </>
      )}
      <div className="fields">
        {reading ? (
          <>
            <ReasonField
              id="resolution"
              label="Corrective action"
              items={choices}
              value={note}
              set={record}
            />
            <span />
            <Button variant="ghost" onClick={() => select(null)}>
              Back to measurements
            </Button>
          </>
        ) : (
          <>
            <Label htmlFor="measurement">Measurement ({p.unit})</Label>
            <Input
              id="measurement"
              type="number"
              inputMode="decimal"
              step="any"
              value={value}
              onChange={(e) => enter(e.target.value)}
            />
          </>
        )}
        {p.target != null && !reading && p.kind === "control" && (
          <>
            <Label htmlFor="paired">Same-run replicate (optional)</Label>
            <Input
              id="paired"
              type="number"
              inputMode="decimal"
              step="any"
              value={pair}
              onChange={(e) => setPair(e.target.value)}
            />
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <h3>Run history</h3>
      {!runs.rows.length ? (
        <SheetEmpty>No measurements recorded.</SheetEmpty>
      ) : (
        <ol className="sheet-rows history">
          {runs.rows.map((r) => (
            <li key={r.id}>
              <strong>
                {r.reading} {p.unit} ·{" "}
                {r.outside ? "Outside limits" : "Within limits"}
              </strong>
              <span>
                {dateOf(r.created_at)} · {r.author}
              </span>
              {r.statistics && (
                <p>
                  z {r.statistics.z.toFixed(2)}
                  {r.statistics.paired != null &&
                    " · replicate " + r.statistics.paired}
                  {r.statistics.flags?.length > 0 &&
                    " · " + r.statistics.flags.join(", ")}
                </p>
              )}
              {r.outside &&
                (r.resolution ? (
                  <p>
                    {r.resolution} · {r.closed_by}
                  </p>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      record(null);
                      select(r.id);
                    }}
                  >
                    Record corrective action
                  </Button>
                ))}
            </li>
          ))}
        </ol>
      )}
      {(runs.count > 10 || page > 0) && (
        <div>
          <Button disabled={!page} onClick={() => turn(page - 1)}>
            Newer
          </Button>
          <Button
            disabled={(page + 1) * 10 >= runs.count}
            onClick={() => turn(page + 1)}
          >
            Older
          </Button>
        </div>
      )}
    </>
  );
}

function QcPlot({ runs, target, sd, unit }) {
  const readings = runs
    .toReversed()
    .filter((r) => Number.isFinite(r.statistics?.z));
  if (!readings.length)
    return <SheetEmpty>No scored measurements yet.</SheetEmpty>;
  const extent = Math.max(
    3.4,
    ...readings.map((r) => Math.abs(r.statistics.z) + 0.3),
  );
  const y = (z) => 78 - (z * 65) / extent,
    x = (i) => 30 + (i * 285) / Math.max(1, readings.length - 1);
  return (
    <figure>
      <svg
        viewBox="0 0 330 156"
        role="img"
        aria-label="Control measurements in standard deviations from the assigned mean"
        style={{ width: "100%" }}
      >
        {[-3, -2, -1, 0, 1, 2, 3].map((z) => (
          <g key={z}>
            <line
              x1="26"
              x2="319"
              y1={y(z)}
              y2={y(z)}
              stroke="var(--openldr-border)"
              strokeDasharray={z ? "4 3" : undefined}
            />
            <text
              x="0"
              y={y(z) + 3}
              fill="var(--openldr-text-muted)"
              fontSize="10"
            >
              {z}
            </text>
          </g>
        ))}
        <polyline
          points={readings
            .map((r, i) => [x(i), y(r.statistics.z)].join(","))
            .join(" ")}
          fill="none"
          stroke="var(--openldr-primary)"
          strokeWidth="2"
        />
        {readings.map((r, i) => (
          <circle
            key={r.id}
            cx={x(i)}
            cy={y(r.statistics.z)}
            r="3.5"
            fill={
              r.outside ? "var(--openldr-danger)" : "var(--openldr-primary)"
            }
          >
            <title>
              {r.reading} {unit}
            </title>
          </circle>
        ))}
      </svg>
      <figcaption>
        Mean {target} {unit} · SD {sd} · Oldest first
      </figcaption>
    </figure>
  );
}
