// Transfer only a referral the origin has dispatched. Each broker enforces the supplied account's scope.
import { readFileSync } from "node:fs";
const [action, path] = process.argv.slice(2);
if (!["dispatch", "return", "sync"].includes(action) || !path)
  throw Error(
    "Use dispatch, return or sync with the path to a transfer mapping JSON.",
  );
const map = JSON.parse(readFileSync(path, "utf8"));
function broker(base, token) {
  const url = new URL(base);
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  )
    throw Error("Use HTTPS for remote CE credentials.");
  if (!token && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    throw Error("Set the CE access token for this remote installation.");
  return async (entrypoint, input) => {
    const res = await fetch(new URL("/api/plugins/lab-bench/broker", url), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({ op: { kind: "invoke", entrypoint, input } }),
    });
    if (!res.ok) throw Error(entrypoint + " returned HTTP " + res.status);
    const b = await res.json();
    if (!b.ok || b.data?.error) throw Error(b.data?.error || b.error);
    return b.data;
  };
}
const origin = broker(map.origin, process.env.LAB_ORIGIN_TOKEN),
  destination = broker(map.destination, process.env.LAB_DESTINATION_TOKEN);
async function transfer() {
  let source = (await origin("specimen", { id: map.sourceSpecimen })).row;
  if (action === "sync" && source.referral?.returned_packet)
    return {
      stage: source.stage,
      edition: source.referral.returned_packet.edition,
    };
  let destinationId = map.destinationSpecimen;
  if (action !== "return") {
    const packet = await origin("referral_export", { id: source.id });
    const receipt = await destination("referral_receive", {
      packet,
      facility: map.destinationFacility,
      patientRef: map.destinationPatient,
      test: map.destinationTest,
    });
    destinationId = receipt.id;
    if (source.stage === "referred") {
      await origin("referral", {
        id: source.id,
        revision: source.revision,
        action: "acknowledge",
        reference: receipt.accession,
      });
      source = (await origin("specimen", { id: source.id })).row;
    }
    if (action === "dispatch")
      return {
        destinationSpecimen: receipt.id,
        destinationAccession: receipt.accession,
      };
    const receiving = (await destination("specimen", { id: destinationId }))
      .row;
    if (receiving.stage !== "released")
      return {
        stage: source.stage,
        destinationStage: receiving.stage,
        destinationSpecimen: destinationId,
      };
  }
  const packet = await destination("referral_edition", { id: destinationId });
  const result = await origin("referral_apply", {
    id: source.id,
    revision: source.revision,
    packet,
  });
  return { stage: result.stage, edition: packet.edition };
}
console.log(JSON.stringify(await transfer()));
