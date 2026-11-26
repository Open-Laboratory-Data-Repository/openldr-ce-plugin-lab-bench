import { useState } from "react";
import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DirectoryField, Heading } from "./details";
import { Waiting } from "./registers";
import { useQuery, invoke } from "./data";
export function LabSetup({ saved }) {
  const query = useQuery("setup_get", {});
  return query.data ? (
    <Settings initial={query.data} saved={saved} />
  ) : (
    <Waiting query={query} title="Lab setup" />
  );
}
function Settings({ initial, saved }) {
  const [site, select] = useState(
      initial.performer
        ? { value: initial.performer.id, label: initial.performer.name }
        : null,
    ),
    [reasons, setReasons] = useState(initial.reasons.join("\n")),
    [conditions, setConditions] = useState(initial.conditions.join("\n")),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const lines = (s) =>
    s
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  async function save() {
    pending(true);
    try {
      await invoke("setup_save", {
        revision: initial.revision,
        facility: site?.value,
        conditions: lines(conditions),
        reasons: lines(reasons),
      });
      saved();
    } catch (e) {
      fail(e.message);
      pending(false);
    }
  }
  return (
    <>
      <Heading
        icon={Settings2}
        title="Lab setup"
        desc="Choose the report performer and the lists used at reception."
        items={[["Save lab settings", save, busy]]}
      />
      <div className="fields">
        <DirectoryField
          kind="facility"
          label="Performing lab"
          selection={site}
          set={select}
        />
        {site && (
          <>
            <span />
            <Button size="sm" variant="ghost" onClick={() => select(null)}>
              Clear performing lab
            </Button>
          </>
        )}
        <Label htmlFor="return-reasons">Return reasons</Label>
        <Textarea
          id="return-reasons"
          placeholder="One reason per line"
          value={reasons}
          onChange={(e) => setReasons(e.target.value)}
        />
        <Label htmlFor="sample-conditions">Sample conditions</Label>
        <Textarea
          id="sample-conditions"
          placeholder="One condition per line"
          value={conditions}
          onChange={(e) => setConditions(e.target.value)}
        />
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
