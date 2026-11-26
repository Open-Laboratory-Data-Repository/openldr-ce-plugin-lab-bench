import { Heading } from "./controls";
import en from "../docs/en.md";
import fr from "../docs/fr.md";
import pt from "../docs/pt.md";

export function Guide() {
  const text = { en, fr, pt }[window.openldr.locale?.split("-")[0]] ?? en;
  const [title, intro, ...body] = text.trim().split("\n\n");
  return (
    <article className="guide">
      <Heading title={title.replace(/^# /, "")} desc={intro} />
      {body.map((p, i) => {
        if (p.startsWith("## ")) return <h3 key={i}>{p.slice(3)}</h3>;
        if (p.startsWith("1. "))
          return (
            <ol className="sheet-rows" key={i}>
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
