import { useLayoutEffect, useRef, useState } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function DepartmentTabs({ departments, active, navigate }) {
  const container = useRef(null);
  const list = useRef(null);
  const select = useRef(null);
  const restoreFocus = useRef(false);
  const [compact, setCompact] = useState(false);
  const keys = departments.map(([id]) => id).join(" ");

  useLayoutEffect(() => {
    const nav = container.current;
    const tabs = Array.from(list.current.children);
    function measure() {
      const required = tabs.reduce(
        (sum, tab) => sum + tab.getBoundingClientRect().width,
        0,
      );
      const next = required > nav.getBoundingClientRect().width;
      if (
        (next && list.current.contains(document.activeElement)) ||
        (!next && select.current && select.current === document.activeElement)
      )
        restoreFocus.current = true;
      setCompact(next);
    }
    measure();
    const observer = new ResizeObserver(measure);
    for (const node of [nav, ...tabs]) observer.observe(node);
    return () => observer.disconnect();
  }, [keys]);

  useLayoutEffect(() => {
    if (restoreFocus.current) {
      restoreFocus.current = false;
      const target = compact
        ? select.current
        : list.current.querySelector("[data-state=active]");
      target?.focus();
    }
  }, [compact]);

  return (
    <div ref={container} className="department-nav">
      <TabsList
        ref={list}
        aria-hidden={compact || undefined}
        aria-label="Laboratory departments"
        className={"departments" + (compact ? " measured-tabs" : "")}
      >
        {departments.map(([id, desk]) => (
          <TabsTrigger key={id} value={id} disabled={compact}>
            {desk.title}
          </TabsTrigger>
        ))}
      </TabsList>
      {compact && (
        <Select value={active} onValueChange={navigate}>
          <SelectTrigger
            ref={select}
            className="department-picker"
            aria-label="Laboratory department"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start" className="department-options">
            {departments.map(([id, desk]) => (
              <SelectItem key={id} value={id}>
                {desk.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
