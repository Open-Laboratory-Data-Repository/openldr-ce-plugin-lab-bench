import { Fragment, createContext, useContext, useLayoutEffect, useState } from "react";
import { MoreHorizontal, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  SheetClose,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { LoadingState } from "@/components/ui/spinner";
import { StripedEmpty } from "@/components/ui/striped-empty";
import { stages } from "./data";
export function Actions({ label, items = [], closeSheet = false, separateBefore }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label}>
          <MoreHorizontal size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map(([text, run, disabled]) => (
          <Fragment key={text}>
            {text === separateBefore && <DropdownMenuSeparator />}
          <DropdownMenuItem
            disabled={Boolean(disabled)}
            onSelect={run}
          >
            {text}
          </DropdownMenuItem>
          </Fragment>
        ))}
        {closeSheet && (
          <>
            {items.length > 0 && <DropdownMenuSeparator />}
            <SheetClose asChild>
              <DropdownMenuItem>Close</DropdownMenuItem>
            </SheetClose>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
const SheetMenuItems = createContext(null);
const emptyItems = [];
// Keep one trigger mounted while a loading sheet changes into the requested record.
export function SheetActions({ children }) {
  const [items, setItems] = useState(emptyItems);
  return (
    <SheetMenuItems.Provider value={setItems}>
      <div className="sheet-tools">
        <Actions label="Record actions" items={items} closeSheet />
      </div>
      {children}
    </SheetMenuItems.Provider>
  );
}
export function Heading({ title, desc, items }) {
  const setItems = useContext(SheetMenuItems);
  useLayoutEffect(() => {
    setItems(items || emptyItems);
    return () => setItems(emptyItems);
  }, [setItems, items]);
  return (
    <SheetHeader className="panelhead">
      <SheetTitle>{title}</SheetTitle>
      {desc && <SheetDescription>{desc}</SheetDescription>}
    </SheetHeader>
  );
}
export function Status({ stage }) {
  return (
    <Badge variant="outline" className={"flag " + stage}>
      <i />
      {stages[stage]}
    </Badge>
  );
}
export function SearchBox({ value, onChange, label }) {
  return (
    <div className="searchbox">
      <Search size={16} />
      <Input
        value={value}
        aria-label={label}
        placeholder={label}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function SheetEmpty({ children }) {
  return (
    <StripedEmpty className="register-empty min-h-0 flex-1">
      {children}
    </StripedEmpty>
  );
}
export function Feedback({ query, empty }) {
  if (query.error)
    return (
      <p className="error" role="alert">
        {query.error}
      </p>
    );
  if (!query.data) return <LoadingState className="min-h-0 flex-1" />;
  return <SheetEmpty>{empty}</SheetEmpty>;
}
