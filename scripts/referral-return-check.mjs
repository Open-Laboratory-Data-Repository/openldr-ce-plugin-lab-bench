// Run against an isolated, published spoke workflow and a newly released hub specimen.
import assert from "node:assert/strict";

export async function checkReturn() {
  function required(name) {
    assert.ok(process.env[name], "Missing " + name);
    return process.env[name];
  }
  const spoke = new URL(required("BENCH_SPOKE_URL"));
  const hub = new URL(required("BENCH_HUB_URL"));
  for (const site of [spoke, hub]) {
    assert.ok(site.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname));
  }
  assert.notEqual(spoke.origin, hub.origin);
  const staff = required("BENCH_SPOKE_OPERATOR_TOKEN");
  const poller = required("BENCH_POLL_TOKEN");
  const other = required("BENCH_OTHER_POLL_TOKEN");
  assert.equal(new Set([staff, poller, other]).size, 3);
  const id = process.env.BENCH_SPOKE_RETURN_SPECIMEN || required("BENCH_SPOKE_SPECIMEN");
  const op = {
    kind: "invoke", entrypoint: "referral_link_poll",
    input: {route: required("BENCH_SPOKE_ROUTE"), limit: 1},
    connectorId: required("BENCH_SPOKE_CONNECTOR"),
  };
  const workflow = "/api/workflows/" + encodeURIComponent(required("BENCH_POLL_WORKFLOW"));
  async function request(site, path, token, body) {
    const response = await fetch(new URL(path, site), {
      method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: {Authorization: "Bearer " + token, ...(body && {"Content-Type": "application/json"})},
      body: body && JSON.stringify(body),
    });
    assert.ok(response.ok);
    return response;
  }
  const broker = async (site, token, op) =>
    (await request(site, "/api/plugins/lab-bench/broker", token, {op})).json();
  async function data(site, token, entrypoint, input) {
    const response = await broker(site, token, {kind: "invoke", entrypoint, input});
    assert.ok(response.ok && !response.data?.error);
    return response.data;
  }
  const denied = await broker(spoke, other, op);
  assert.ok(!denied.ok || denied.data?.error);
  for (const token of [poller, other]) {
    const general = await broker(spoke, token, {kind: "invoke", entrypoint: "specimen", input: {id}});
    assert.equal(general.ok, false);
  }
  const packet = await data(hub, required("BENCH_HUB_OPERATOR_TOKEN"), "referral_edition", {
    id: required("BENCH_HUB_SPECIMEN"),
  });
  assert.equal(packet.source_specimen, id);
  assert.ok(packet.edition && packet.signed_by);
  const record = async () => (await data(spoke, staff, "specimen", {id})).row;
  assert.ok(["referred", "referral_testing"].includes((await record()).stage));
  const published = await (await request(spoke, workflow, staff)).json();
  assert.equal(published.enabled, true);
  async function run() {
    const stream = await (await request(spoke, workflow + "/execute-stream", staff, {})).text();
    assert.ok(![staff, poller, other].some(token => stream.includes(token)));
    const events = stream.split("\n").filter(line => line.startsWith("data: ")).map(line => JSON.parse(line.slice(6)));
    return events.find(event => event.type === "workflow:done")?.status;
  }
  let returned;
  for (let round = 0; round < 40; round++) {
    await Promise.all([run(), run()]);
    returned = await record();
    if (returned.stage === "referral_returned") break;
  }
  assert.equal(returned.stage, "referral_returned");
  assert.deepEqual(returned.referral.returned_packet, packet);
  await run();
  assert.equal((await record()).revision, returned.revision);
  const events = await data(spoke, staff, "history", {id, limit: 100});
  assert.equal(events.rows.filter(event => event.action === "record_return").length, 1);
}
