import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { LoadingState } from "@/components/ui/spinner";
import { Heading, SheetActions, SheetEmpty } from "./controls";
import { Label } from "@/components/ui/label";
import { Waiting } from "./registers";
import { useQuery, invoke } from "./data";
import { EntryEditor, SettingsList, listTitles, Pager } from "./settings-lists";

function FacilityPicker({ site, choose }) {
  const [q, search] = useState(""),
    [page, turn] = useState(0),
    [size, resize] = useState(10);
  const result = useQuery("settings_directory", {
    kind: "facility",
    q,
    limit: size,
    offset: page * size,
  });
  return (
    <>
      <Heading
        title="Choose performing lab"
        items={site ? [["Clear performing lab", () => choose(null)]] : []}
      />
      <Input
        type="search"
        autoFocus
        aria-label="Search facilities"
        placeholder="Search by facility name or code"
        value={q}
        onChange={(e) => {
          search(e.target.value);
          turn(0);
        }}
      />
      {result.error ? (
        <p role="alert">{result.error}</p>
      ) : !result.data ? (
        <LoadingState />
      ) : result.data.rows.length ? (
        <div className="sheet-rows linelist">
          {result.data.rows.map((f) => (
            <Button
              variant="ghost"
              key={f.id}
              disabled={!f.facilityCode}
              aria-pressed={site?.id === f.id}
              onClick={() =>
                choose({ id: f.id, name: f.name, code: f.facilityCode })
              }
            >
              <span>
                {f.name}
                <small>{f.facilityCode || "Missing facility code"}</small>
              </span>
              {site?.id === f.id && "Selected"}
            </Button>
          ))}
        </div>
      ) : (
        <SheetEmpty>No matching facilities.</SheetEmpty>
      )}
      {result.data && (
        <Pager
          page={page}
          size={size}
          turn={turn}
          resize={resize}
          total={result.data.total}
        />
      )}
    </>
  );
}
function ReferralRoute({site, done}) {
  const [destination, setDestination] = useState("");
  const [connector, setConnector] = useState(null);
  const [origin, setOrigin] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState([]);
  useEffect(() => {
    let live = true;
    window.openldr.ready.then(() => window.openldr.connectors.list()).then(rows => {
      if (live) setChoices(rows.filter(row => row.enabled && row.kind === "sink" && row.allowedHost));
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, []);
  const lookup = useQuery(destination.trim() ? "referral_route_get" : null, {
    facility:site.id, destination:destination.trim(),
  });
  const route = lookup.data;
  const selected = connector ?? route?.connector ?? "";
  const address = origin ?? route?.origin ?? "";
  async function save() {
    setBusy(true);
    try {
      await invoke("referral_route_save",{
        facility:site.id, destination, origin:address, connector:selected, revision:route?.revision ?? 0,
      }, {connectorId:selected});
      done();
    } catch(e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return <>
    <Heading title="Referral route" desc={site.name} items={[["Save route",save,busy || route === undefined || !choices.some(c => c.id === selected) || !address]]}/>
    <div className="fields">
      <Label htmlFor="hub-code">Destination code</Label>
      <Input id="hub-code" value={destination} onChange={e=>{setDestination(e.target.value);setConnector(null);setOrigin(null);}}/>
      <Label htmlFor="hub-connector">Approved connector</Label>
      <Select value={selected} onValueChange={id => {
        const choice = choices.find(c => c.id === id);
        setConnector(id);
        setOrigin(id === route?.connector ? route.origin : "https://" + choice.allowedHost);
      }}>
        <SelectTrigger id="hub-connector"><SelectValue placeholder="Choose a connector" /></SelectTrigger>
        <SelectContent>{choices.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
      </Select>
      <Label htmlFor="hub-origin">Hub HTTPS origin</Label>
      <Input id="hub-origin" value={address} onChange={e=>setOrigin(e.target.value)}/>
    </div>
    {(error || lookup.error) && <p role="alert">{error || lookup.error}</p>}
  </>;
}

function ReferralAccount({site, done}) {
  const [account,setAccount]=useState("");
  const [source,setSource]=useState("");
  const [enabled,setEnabled]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const lookup = useQuery(account.trim() ? "referral_account_get" : null, {account:account.trim()});
  const binding = lookup.data;
  async function save() {
    setBusy(true);
    try {
      await invoke("referral_account_save",{account,source:binding?.source || source,facility:site.id,enabled,revision:binding?.revision ?? 0});
      done();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return <>
    <Heading title="Bind referral account" desc={site.name} items={[["Save binding",save,busy || binding === undefined || (binding ? binding.facility !== site.id : !source.trim())]]}/>
    <div className="fields">
      <Label htmlFor="exchange-account">Hub account ID</Label><Input id="exchange-account" value={account} onChange={e=>setAccount(e.target.value)}/>
      <Label htmlFor="exchange-source">Sending facility</Label><Input id="exchange-source" disabled={!!binding} value={binding?.source || source} onChange={e=>setSource(e.target.value)}/>
      <span>Enabled</span><Switch aria-label="Enable referral exchange" checked={enabled} onCheckedChange={setEnabled}/>
    </div>
    <p>Use the facility name printed on the dispatch. Copy the account ID from the hub user directory as described in the guide.</p>
    {binding && <p>Currently {binding.enabled ? "enabled" : "disabled"}. Revision {binding.revision}.</p>}
    {(error || lookup.error) && <p role="alert">{error || lookup.error}</p>}
  </>;
}

export function LabSetup({ saved }) {
  const query = useQuery("setup_get", {});
  return query.data ? (
    <Settings initial={query.data} saved={saved} />
  ) : (
    <Waiting query={query} title="Settings" />
  );
}
function Settings({ initial, saved }) {
  const [site, select] = useState(initial.performer),
    [autoRelease, setAuto] = useState(!!initial.auto_release),
    [selfReview, setSelf] = useState(!!initial.self_review);
  const [lists, setLists] = useState(initial.lists),
    [editor, open] = useState(null),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  const dirty =
    site?.id !== initial.performer?.id ||
    autoRelease !== !!initial.auto_release ||
    selfReview !== !!initial.self_review ||
    lists !== initial.lists;
  function replace(kind, rows) {
    setLists((prev) => ({
      ...prev,
      [kind]: [...rows].sort(
        (a, b) => a.sort - b.sort || a.code.localeCompare(b.code),
      ),
    }));
  }
  async function save() {
    pending(true);
    try {
      await invoke("setup_save", {
        revision: initial.revision,
        autoRelease,
        selfReview,
        facility: site?.id,
        lists,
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
        title="Settings"
        desc={dirty ? "Unsaved changes" : undefined}
        items={[["Save settings", save, busy || !dirty],["Bind referral account",()=>open({kind:"account"}),!site || dirty],["Referral route",()=>open({kind:"route"}),!site || dirty]]}
      />
      <div className="settings-panel">
        <div className="setting-row">
          <span>Performing lab</span>
          <Button
            variant="outline"
            aria-label="Choose performing lab"
            onClick={() => open({ kind: "facility" })}
          >
            {site?.name || "Choose facility"}
          </Button>
        </div>
        <label className="setting-row">
          Allow automatic release
          <Switch
            aria-label="Allow automatic release"
            checked={autoRelease}
            onCheckedChange={setAuto}
          />
        </label>
        <label className="setting-row">
          Allow self-authorisation
          <Switch
            aria-label="Allow self-authorisation"
            checked={selfReview}
            onCheckedChange={setSelf}
          />
        </label>
        {Object.keys(listTitles).map((kind) => (
          <SettingsList
            key={kind}
            kind={kind}
            rows={lists[kind]}
            replace={(rows) => replace(kind, rows)}
            edit={(entry) => open({ kind, entry })}
          />
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <Sheet
        open={!!editor}
        onOpenChange={(v) => {
          if (!v) open(null);
        }}
      >
        <SheetContent hideClose className="benchsheet">
          <SheetActions>
            {editor?.kind === "route" ? <ReferralRoute site={site} done={()=>open(null)}/> : editor?.kind === "account" ? <ReferralAccount site={site} done={()=>open(null)}/> : editor?.kind === "facility" ? (
              <FacilityPicker
                site={site}
                choose={(s) => {
                  select(s);
                  open(null);
                }}
              />
            ) : (
              editor && (
                <EntryEditor
                  kind={editor.kind}
                  entry={editor.entry}
                  rows={lists[editor.kind]}
                  apply={(r) => {
                    replace(editor.kind, [
                      ...lists[editor.kind].filter((e) => e.code !== r.code),
                      r,
                    ]);
                    open(null);
                  }}
                />
              )
            )}
          </SheetActions>
        </SheetContent>
      </Sheet>
    </>
  );
}
