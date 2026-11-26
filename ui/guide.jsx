import { SheetTitle, SheetDescription } from "@/components/ui/sheet";
import en from "../docs/en.md";
import fr from "../docs/fr.md";
import pt from "../docs/pt.md";

export function Guide() {
  const text = { en, fr, pt }[window.openldr.locale?.split("-")[0]] ?? en;
  return (
    <article className="guide">
      {text
        .trim()
        .split("\n\n")
        .map((p, i) => {
          if (p.startsWith("# "))
            return <SheetTitle key={i}>{p.slice(2)}</SheetTitle>;
          if (i === 1) return <SheetDescription key={i}>{p}</SheetDescription>;
          if (p.startsWith("## ")) return <h3 key={i}>{p.slice(3)}</h3>;
          if (p.startsWith("1. "))
            return (
              <ol key={i}>
                {p.split("\n").map((line) => (
                  <li key={line}>{line.replace(/^\d+\. /, "")}</li>
                ))}
              </ol>
            );
          return <p key={i}>{p}</p>;
        })}
    </article>
  );
}
