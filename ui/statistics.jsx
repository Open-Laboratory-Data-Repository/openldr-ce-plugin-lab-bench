import { useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Heading, SheetEmpty } from "./controls";
import { invoke } from "./data";
const columns = [
  "Test",
  "Ordered",
  "Urgent",
  "Ever rejected",
  "Issued",
  "Mean minutes to issue",
];
export function Statistics() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, start] = useState(today.slice(0, 8) + "01"),
    [to, end] = useState(today),
    [rows, setRows] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function run() {
    wait(true);
    fail("");
    setRows(null);
    try {
      let after = null;
      const all = new Map();
      do {
        const r = await invoke("statistics", { from, to, after });
        for (const [key, g] of Object.entries(r.groups)) {
          const a = all.get(key) || {
            ...g,
            total: 0,
            urgent: 0,
            rejected: 0,
            released: 0,
            tat_count: 0,
            tat_minutes: 0,
          };
          for (const k of [
            "total",
            "urgent",
            "rejected",
            "released",
            "tat_count",
            "tat_minutes",
          ])
            a[k] += g[k];
          all.set(key, a);
        }
        after = r.after;
      } while (after);
      setRows(
        [...all.values()]
          .sort((a, b) => b.total - a.total || a.test.localeCompare(b.test))
          .map((a) => [
            a.test,
            a.total,
            a.urgent,
            a.rejected,
            a.released,
            a.tat_count ? Math.round(a.tat_minutes / a.tat_count) : "",
          ]),
      );
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  async function download() {
    try {
      const escape = (v) =>
        '"' +
        String(v)
          .replace(/^[=+@-]/, "'$&")
          .replaceAll('"', '""') +
        '"';
      await window.openldr.files.download({
        filename: "lab-activity-" + from + "-" + to + ".csv",
        mime: "text/csv",
        text: [columns, ...rows]
          .map((r) => r.map(escape).join(","))
          .join("\r\n"),
      });
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <>
      <Heading
        title="Lab activity"
        desc="Tests ordered in the selected UTC dates. Turnaround runs from receipt to the current issued edition."
        items={[
          ["Run report", run, busy || !from || !to],
          ["Download CSV", download, !rows || busy],
        ]}
      />
      <div className="fields">
        <Label htmlFor="from">From</Label>
        <Input
          type="date"
          id="from"
          disabled={busy}
          value={from}
          onChange={(e) => {
            start(e.target.value);
            setRows(null);
          }}
        />
        <Label htmlFor="to">Through</Label>
        <Input
          type="date"
          id="to"
          disabled={busy}
          value={to}
          onChange={(e) => {
            end(e.target.value);
            setRows(null);
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Calculating totals…</p>}
      {rows?.length === 0 && <SheetEmpty>No tests in this period.</SheetEmpty>}
      {rows?.map((r, i) => (
        <section key={i}>
          <h3>{r[0]}</h3>
          <dl className="sheet-rows measurements">
            {columns.slice(1).map((c, j) => (
              <div key={c}>
                <dt>{c}</dt>
                <dd>{r[j + 1] === "" ? "Unavailable" : r[j + 1]}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
