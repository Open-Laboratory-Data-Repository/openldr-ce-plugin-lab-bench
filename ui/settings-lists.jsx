import { RemotePicker } from "./option-picker";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableCell,
  TableBody,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { Actions, Heading, SheetEmpty } from "./controls";
import starter from "../config/starter-lists.json";

export const listTitles = {
  reasons: "Return reasons",
  conditions: "Sample conditions",
  referrals: "Referral reasons",
  corrective: "Corrective actions",
  grades: "Provider grades",
};
import { itemName } from "./reason-field";
export function Pager({ page, size, total, turn, resize, hasMore }) {
  return (
    <TablePagination
      page={page}
      pageSize={size}
      total={total}
      hasMore={hasMore}
      onPageChange={turn}
      onPageSizeChange={(n) => {
        resize(n);
        turn(0);
      }}
    />
  );
}
export function SettingsList({ kind, rows, replace, edit }) {
  const [page, turn] = useState(0),
    [size, resize] = useState(10);
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / size) - 1),
  );
  const title = listTitles[kind],
    conditions = kind === "conditions";
  function defaults() {
    const values = starter.lists
      .filter((r) => r.list === kind)
      .map((r) => ({ ...r, active: true, sampleTypes: [] }));
    replace(values);
  }
  return (
    <section className="settings-list" aria-label={title}>
      <header>
        <h3>{title}</h3>
        <Actions
          label={title + " actions"}
          items={[
            ["Add entry", () => edit(null), rows.length >= 50],
            ...(!rows.length ? [["Use starter list", defaults]] : []),
          ]}
        />
      </header>
      {rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              {conditions && (
                <TableHead className="entry-meta">Sample types</TableHead>
              )}
              <TableHead className="entry-meta">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(current * size, (current + 1) * size).map((r) => (
              <TableRow
                key={r.code}
                className="cursor-pointer"
                onClick={(e) => {
                  if (
                    e.currentTarget.contains(e.target) &&
                    !e.target.closest("button, [data-entry-actions]") &&
                    !window.getSelection()?.toString()
                  )
                    edit(r);
                }}
              >
                <TableCell className="font-mono">{r.code}</TableCell>
                <TableCell>
                  <Button
                    variant="link"
                    className="entry-name"
                    onClick={() => edit(r)}
                  >
                    {itemName(r)}
                  </Button>
                </TableCell>
                {conditions && (
                  <TableCell className="entry-meta">
                    {r.sampleTypes.map((t) => t.code).join(", ") ||
                      "Every type"}
                  </TableCell>
                )}
                <TableCell className="entry-meta">{r.sort}</TableCell>
                <TableCell>
                  <Badge variant="outline">{r.active ? "On" : "Off"}</Badge>
                </TableCell>
                <TableCell data-entry-actions>
                  <Actions
                    label={"Actions for " + r.code}
                    items={[
                      ["Edit", () => edit(r)],
                      [
                        r.active ? "Turn off" : "Turn on",
                        () =>
                          replace(
                            rows.map((v) =>
                              v.code === r.code
                                ? { ...v, active: !v.active }
                                : v,
                            ),
                          ),
                      ],
                    ]}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <SheetEmpty>
          No {title.toLowerCase()} configured.
        </SheetEmpty>
      )}
      <Pager
        page={current}
        size={size}
        turn={turn}
        resize={resize}
        total={rows.length}
      />
    </section>
  );
}
const sameType = (a, b) => a.system === b.system && a.code === b.code;
function SampleTypes({ values, change }) {
  return (
    <div className="fields">
      <Label htmlFor="applies-to">Sample types</Label>
      <RemotePicker
        id="applies-to"
        label="Sample types"
        placeholder="Every type"
        op="settings_directory"
        args={{ kind: "specimen-type" }}
        selected={values}
        multiple
        onPick={(t) =>
          change(
            values.some((v) => sameType(v, t))
              ? values.filter((v) => !sameType(v, t))
              : [...values, { system: t.system, code: t.code }],
          )
        }
      />
      {values.length > 0 && (
        <>
          <span />
          <Button size="sm" variant="ghost" onClick={() => change([])}>
            Use every type
          </Button>
        </>
      )}
    </div>
  );
}
export function EntryEditor({ kind, entry, rows, apply }) {
  const [code, setCode] = useState(entry?.code || ""),
    [display, names] = useState(entry?.display || { en: "", fr: "", pt: "" }),
    [sort, order] = useState(
      String(entry?.sort ?? Math.max(0, ...rows.map((r) => r.sort)) + 1),
    ),
    [active, enable] = useState(entry?.active ?? true),
    [types, choose] = useState(entry?.sampleTypes || []),
    [detail, requireDetail] = useState(!!entry?.requiresDetail);
  const duplicate = !entry && rows.some((r) => r.code === code.trim());
  const valid =
    code.trim() && display.en.trim() && !duplicate && /^\d{1,6}$/.test(sort);
  return (
    <>
      <Heading
        title={entry ? "Edit entry" : "Add entry"}
        desc={listTitles[kind]}
        items={[
          [
            "Apply entry",
            () =>
              apply({
                code: code.trim(),
                display,
                sort: Number(sort),
                active,
                sampleTypes: types,
                requiresDetail: detail,
              }),
            !valid,
          ],
        ]}
      />
      <div className="fields">
        <Label htmlFor="entry-code">Code</Label>
        <Input
          id="entry-code"
          value={code}
          maxLength={160}
          disabled={!!entry}
          onChange={(e) => setCode(e.target.value)}
        />
        {["en", "fr", "pt"].map((lang, i) => (
          <div className="fieldpair" key={lang}>
            <Label htmlFor={"name-" + lang}>
              {["English name", "French name", "Portuguese name"][i]}
            </Label>
            <Input
              id={"name-" + lang}
              maxLength={160}
              value={display[lang] || ""}
              onChange={(e) => names({ ...display, [lang]: e.target.value })}
            />
          </div>
        ))}
        <Label htmlFor="entry-order">Order</Label>
        <Input
          type="number"
          inputMode="numeric"
          min="0"
          max="999999"
          id="entry-order"
          value={sort}
          onChange={(e) => order(e.target.value)}
        />
      </div>
      <label className="setting-row">
        Enabled
        <Switch
          aria-label="Enabled"
          checked={active}
          onCheckedChange={enable}
        />
      </label>
      {kind !== "conditions" && (
        <label className="setting-row">
          Require explanation
          <Switch
            aria-label="Require explanation"
            checked={detail}
            onCheckedChange={requireDetail}
          />
        </label>
      )}
      {duplicate && <p role="alert">This code already exists.</p>}
      {kind === "conditions" && <SampleTypes values={types} change={choose} />}
    </>
  );
}
