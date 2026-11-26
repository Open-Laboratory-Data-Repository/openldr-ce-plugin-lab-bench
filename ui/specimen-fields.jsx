import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
export function SpecimenType({
  options = [],
  value,
  choose,
  id = "sample-type",
}) {
  if (!options.length) return null;
  const current = value || (options.length === 1 ? options[0] : null);
  return (
    <>
      <Label htmlFor={id}>Specimen type</Label>
      <Select
        value={current ? JSON.stringify([current.system, current.code]) : ""}
        onValueChange={(s) =>
          choose(options.find((i) => JSON.stringify([i.system, i.code]) === s))
        }
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder="Select specimen type" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => {
            const k = JSON.stringify([o.system, o.code]);
            return (
              <SelectItem value={k} key={k}>
                {o.display || o.code}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </>
  );
}
