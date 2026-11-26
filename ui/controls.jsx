import { MoreHorizontal, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { LoadingState } from "@/components/ui/spinner";
import { StripedEmpty } from "@/components/ui/striped-empty";
import { stages } from "./data";
export function Actions({ label, items, primary = false }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={primary ? "outline" : "ghost"}
          size={primary ? "sm" : "icon"}
          aria-label={label}
        >
          {primary && "Actions"}
          <MoreHorizontal size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map(([text, run, disabled]) => (
          <DropdownMenuItem
            key={text}
            disabled={Boolean(disabled)}
            onSelect={run}
          >
            {text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
export function Feedback({ query, empty }) {
  if (query.error)
    return (
      <p className="error" role="alert">
        {query.error}
      </p>
    );
  if (!query.data) return <LoadingState className="min-h-64" />;
  return <StripedEmpty className="min-h-64">{empty}</StripedEmpty>;
}
