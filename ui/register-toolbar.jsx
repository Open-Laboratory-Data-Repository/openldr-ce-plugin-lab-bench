import { useState } from "react";
import { Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { SortPopover } from "@/components/data-table/SortPopover";
import { ColumnPickerPopover } from "@/components/data-table/ColumnPickerPopover";

export function RegisterToolbar({
  leading,
  trailing,
  label,
  search,
  onSearch,
  fields,
  filters,
  onFilters,
  columns,
  sorts,
  onSorts,
  visible,
  onVisible,
  choices,
  choice,
  onChoice,
  choiceLabel,
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const active = Object.entries(filters);
  function start(value) {
    if (value) setDraft(filters);
    setOpen(value);
  }
  function apply() {
    onFilters(
      Object.fromEntries(
        Object.entries(draft)
          .map(([k, v]) => [k, v.trim()])
          .filter(([, v]) => v),
      ),
    );
    setOpen(false);
  }
  return (
    <>
      <div
        className="register-tools"
        role="group"
        aria-label="Register controls"
      >
        {leading}
        {label && (
          <Input
            type="search"
            maxLength={200}
            className="register-search"
            placeholder={label}
            aria-label={label}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        )}
        <div className="register-buttons">
          {fields.length > 0 && (
            <Popover open={open} onOpenChange={start}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Filter">
                  <Filter size={15} />
                  Filter
                  {active.length > 0 && (
                    <span className="toolcount">{active.length}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="register-filter">
                <div className="filter-fields">
                  {fields.map(([id, name, options]) => (
                    <div key={id}>
                      <Label htmlFor={"filter-" + id}>{name}</Label>
                      {options ? (
                        <Select
                          value={draft[id] || ""}
                          onValueChange={(v) =>
                            setDraft({ ...draft, [id]: v === "__any" ? "" : v })
                          }
                        >
                          <SelectTrigger id={"filter-" + id}>
                            <SelectValue placeholder="Any" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__any">Any</SelectItem>
                            {options.map(([key, label]) => (
                              <SelectItem key={key} value={key}>
                                {label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id={"filter-" + id}
                          placeholder="Starts with…"
                          maxLength={200}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") apply();
                          }}
                          value={draft[id] || ""}
                          onChange={(e) =>
                            setDraft({ ...draft, [id]: e.target.value })
                          }
                        />
                      )}
                    </div>
                  ))}
                  <div className="filter-footer">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        onFilters({});
                        setOpen(false);
                      }}
                    >
                      Clear
                    </Button>
                    <Button type="button" size="sm" onClick={apply}>
                      Apply
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          )}
          {onSorts && (
            <SortPopover columns={columns} sorts={sorts} onApply={onSorts} />
          )}
          <ColumnPickerPopover
            columns={columns}
            visibleIds={visible}
            onChange={onVisible}
            onResetDefaults={() => onVisible(columns.map((c) => c.id))}
          />
          {trailing}
          {choices && (
            <Select value={choice} onValueChange={onChoice}>
              <SelectTrigger aria-label={choiceLabel} className="scope-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {choices.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
      {active.length > 0 && (
        <div className="register-chips">
          {active.map(([key, value]) => (
            <Button
              key={key}
              variant="secondary"
              size="sm"
              aria-label={
                "Remove " + fields.find(([id]) => id === key)?.[1] + " filter"
              }
              onClick={() =>
                onFilters(
                  Object.fromEntries(active.filter(([id]) => id !== key)),
                )
              }
            >
              {fields.find(([id]) => id === key)?.[1]} ·{" "}
              {fields
                .find(([id]) => id === key)?.[2]
                ?.find(([id]) => id === value)?.[1] || value}
              <X size={12} />
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
