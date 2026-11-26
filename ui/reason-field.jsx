import { Fragment } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
export const itemName = (item) =>
  item.display[window.openldr.locale?.split("-")[0]] || item.display.en;
export function completeChoice(items, choice) {
  const item = items?.find((r) => r.active && r.code === choice?.code);
  return !!item && (!item.requiresDetail || !!choice.detail?.trim());
}
export function ReasonField({ id, label, items, value, set }) {
  const choices = (items || []).filter((r) => r.active),
    current = choices.find((r) => r.code === value?.code);
  return (
    <Fragment>
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={current ? "code:" + current.code : ""}
        onValueChange={(key) =>
          set(key === "clear" ? null : { code: key.slice(5), detail: "" })
        }
      >
        <SelectTrigger id={id} disabled={!choices.length}>
          <SelectValue
            placeholder={
              items && !choices.length ? "No active codes" : "Select a code"
            }
          />
        </SelectTrigger>
        <SelectContent>
          {current && <SelectItem value="clear">Clear selection</SelectItem>}
          {choices.map((r) => (
            <SelectItem key={r.code} value={"code:" + r.code}>
              {r.code} · {itemName(r)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current?.requiresDetail && (
        <>
          <Label htmlFor={id + "-detail"}>Explanation</Label>
          <Textarea
            id={id + "-detail"}
            maxLength={500}
            value={value.detail || ""}
            onChange={(e) => set({ ...value, detail: e.target.value })}
          />
        </>
      )}
    </Fragment>
  );
}
