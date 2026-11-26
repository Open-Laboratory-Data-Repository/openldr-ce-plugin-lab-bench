import { useState } from "react";
import { Activity } from "lucide-react";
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
import { Heading, DirectoryField } from "./details";
import { Waiting } from "./registers";
import { invoke, useQuery, dateOf } from "./data";
export function QualitySetup({ saved }) {
  const [form, set] = useState({
      name: "",
      unit: "",
      low: "",
      high: "",
      kind: "control",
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
        icon={Activity}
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
        }).map(([k, label]) => (
          <div className="fieldpair" key={k}>
            <Label htmlFor={"qc-" + k}>{label}</Label>
            <Input
              id={"qc-" + k}
              type={["low", "high"].includes(k) ? "number" : "text"}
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
    [value, enter] = useState(""),
    [note, record] = useState(""),
    [reading, select] = useState(null),
    [nonce, setNonce] = useState(ticket),
    [error, fail] = useState(""),
    [busy, pending] = useState(false);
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
        ticket: nonce,
        reading,
        note,
      });
      select(null);
      record("");
      enter("");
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
        icon={Activity}
        title={p.accession}
        desc={p.assay + " · " + p.site}
        items={
          reading
            ? [
                [
                  "Save corrective action",
                  () => save("quality_close"),
                  !note.trim() || busy,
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
      {reading ? (
        <section>
          <Label htmlFor="resolution">Corrective action</Label>
          <Input
            id="resolution"
            value={note}
            onChange={(e) => record(e.target.value)}
          />
          <Button variant="ghost" onClick={() => select(null)}>
            Back to measurements
          </Button>
        </section>
      ) : (
        <section>
          <Label htmlFor="measurement">Measurement ({p.unit})</Label>
          <Input
            id="measurement"
            type="number"
            value={value}
            onChange={(e) => enter(e.target.value)}
          />
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <h3>Run history</h3>
      {!runs.rows.length ? (
        <p>No measurements recorded.</p>
      ) : (
        <ol className="history">
          {runs.rows.map((r) => (
            <li key={r.id}>
              <strong>
                {r.reading} {p.unit} ·{" "}
                {r.outside ? "Outside limits" : "Within limits"}
              </strong>
              <span>
                {dateOf(r.created_at)} · {r.author}
              </span>
              {r.outside &&
                (r.resolution ? (
                  <p>
                    {r.resolution} · {r.closed_by}
                  </p>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => select(r.id)}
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
