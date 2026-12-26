import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { SyncModeService } from "../src/sync-mode/service.js";
import { installSyncModeConfigurationAdapter } from "../src/sync-mode/config-adapter.js";
import { PlatformDatabase } from "../src/storage/database.js";

const PIN = "4711";

// The parts of the Remote Sync 0.11 agent and dashboard API that are used.
async function remoteSync(t, { legacy = false } = {}) {
  const requests = [];
  const state = { action: { success: true }, satellites: [{ peer_id: "rms-1", name: "Living Room" }] };
  const server = http.createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : null;
    requests.push({ method: request.method, url: request.url, body });
    const send = (status, value, headers = {}) => {
      response.writeHead(status, { "Content-Type": "application/json", ...headers });
      response.end(JSON.stringify(value));
    };
    if (request.url === "/healthz") return send(200, { status: "ok" });
    if (legacy && request.url.startsWith("/ui")) return send(401, { error: "Unauthorized" });
    if (request.url === "/v1/status") return send(200, { version: "0.11.4", satellites: state.satellites });
    if (request.url.startsWith("/v1/")) return send(200, state.action);
    if (request.method !== "GET" && request.headers["x-remote-sync-ui"] !== "1") return send(403, { error: "Missing dashboard request header" });
    if (request.url === "/ui/api/session") return send(200, { authenticated: false });
    if (request.url === "/ui/api/login") {
      return body.pin === PIN ? send(200, {}, { "Set-Cookie": "remote_sync_session=abc; HttpOnly" }) : send(401, { error: "Wrong PIN" });
    }
    if (request.headers.cookie !== "remote_sync_session=abc") return send(401, { error: "Sign in" });
    if (request.url === "/ui/api/status") return send(200, { provisioning: [] });
    if (request.url === "/ui/api/satellites") {
      return body.pin === "0000" ? send(422, { success: false, error: "The Satellite rejected the PIN." }) : send(200, { success: true, name: body.name || "Remote" });
    }
    if (request.url === "/ui/api/satellites/token") return send(200, { success: true, name: "Old Remote" });
    return send(404, { error: "Not found" });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { requests, state, port: server.address().port };
}

async function fixture(t, options = {}) {
  const agent = await remoteSync(t, options);
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-sync-"));
  const db = new PlatformDatabase(dataDir);
  t.after(() => { db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const calls = [];
  let managed = null;
  const platform = {
    name: "Virtual Remote", id: "vr", hostname: "vr", pin: PIN, restPort: 11090, dataDir, db,
    events: { publish() {} },
    hardware: { status: async () => ({}), cached: {} },
    configuration: { get: () => ({}), getAll: () => ({}), update() {} },
    integrations: { connect: async () => {}, disconnect: async () => {} },
    externalIntegrations: {
      managedRecord: () => managed,
      setupJobs: () => [],
      job: () => null,
      updateInfo: async () => null,
      addGhcrIntegration: async (entry) => entry,
      setRunning: async (_id, running) => { calls.push(running ? "start" : "stop"); },
      startSetup: async () => {
        calls.push("install");
        managed = { driver_id: "remote_sync", container: "ucvr-intg-uc-remote-sync" };
        db.saveIntegration({ id: "remote_sync", driver_id: "remote_sync", name: "Remote Sync", url: "ws://127.0.0.1:1" });
        return {};
      }
    }
  };
  const service = installSyncModeConfigurationAdapter(new SyncModeService(platform));
  const config = () => JSON.parse(fs.readFileSync(service.configPath(), "utf8"));
  const edit = (change) => { const value = config(); change(value); fs.writeFileSync(service.configPath(), JSON.stringify(value)); };
  await service.apply({ primary: { agent_port: agent.port, node_name: "Primary" } });
  return { service, calls, config, edit, agent, db };
}

test("settings are saved without reinstalling Remote Sync and keep what it stored itself", async (t) => {
  const { service, calls, config, edit } = await fixture(t);
  assert.deepEqual(calls, ["install"]);
  const peer = { peer_id: "rms-1", name: "Living Room", core_api_key: "management-key", core_host: "192.0.2.5" };
  edit((value) => { value.peers = [peer]; value.schema_version = 7; value.sync.future_option = 5; value.remote.api_key_name = "x"; });
  calls.length = 0;
  await service.apply({ sync: { prune: true } });
  assert.deepEqual(calls, ["stop", "start"]);
  assert.deepEqual(config().peers, [peer]);
  assert.equal(config().schema_version, 7);
  assert.equal(config().sync.future_option, 5);
  assert.equal(config().remote.api_key_name, "x");
  assert.equal(config().sync.prune, true);
  assert.equal(config().sync.auto_update_satellites, true);

  calls.length = 0;
  await service.apply({}, { startup: true });
  assert.deepEqual(calls, ["start"], "an unchanged configuration does not restart the service");

  calls.length = 0;
  await service.apply({ integration: { version: "0.11.4" } });
  assert.deepEqual(calls, ["install"], "the installed version keeps running until the new one is ready");
});

test("changes made in the Remote Sync dashboard are adopted, not reverted", async (t) => {
  const { service, config, edit } = await fixture(t);
  await service.apply({ sync: { interval_seconds: 7200 } });
  edit((value) => {
    value.node_name = "From the dashboard";
    value.sync.sections = ["entities", "settings"];
    value.sync.settings_categories = ["sound"];
    value.physical_docks.tokens = { "UCD3-1": "1234" };
  });
  await service.apply({}, { startup: true });
  const { primary, sync } = service.settings();
  assert.equal(primary.node_name, "From the dashboard");
  assert.deepEqual(primary.physical_dock_tokens, { "UCD3-1": "1234" });
  assert.deepEqual(sync.settings_categories, ["sound"]);
  assert.equal(sync.interval_seconds, 7200);
  assert.ok(sync.sections.includes("settings"));
  assert.equal(config().node_name, "From the dashboard");
  // A value set here afterwards wins again.
  await service.apply({ primary: { node_name: "From Sync Mode" } });
  assert.equal(config().node_name, "From Sync Mode");
});

test("Docks are only synchronized with a Dock token", async (t) => {
  const { service, config } = await fixture(t);
  assert.ok(service.settings().sync.sections.includes("docks"));
  assert.ok(!config().sync.sections.includes("docks"));
  await service.apply({ primary: { physical_dock_default_token: "1234" } });
  assert.ok(config().sync.sections.includes("docks"));
});

test("a Remote is added by address and PIN through Remote Sync, without storing the PIN", async (t) => {
  const { service, agent, db, config } = await fixture(t);
  await service.pairSatellite({ address: "192.0.2.5", pin: "8642", name: "Kitchen" });
  const request = agent.requests.find((item) => item.url === "/ui/api/satellites");
  assert.deepEqual(request.body, { address: "192.0.2.5", pin: "8642", name: "Kitchen", install: true, http_port: null, agent_port: null });
  assert.equal(service.provisioning.state, "done");
  await assert.rejects(service.pairSatellite({ address: "192.0.2.5", pin: "0000" }), /rejected the PIN/);
  assert.equal(service.provisioning.error, "The Satellite rejected the PIN.");
  const stored = JSON.stringify([db.getSetting("sync_mode"), db.getSetting("sync_mode_applied"), config(), service.configurationState(false)]);
  assert.doesNotMatch(stored, /8642/);

  await service.pairSatellite({ url: "192.0.2.6:11081", token: "a-pairing-token-1234" });
  assert.ok(agent.requests.some((item) => item.url === "/ui/api/satellites/token"));
  await assert.rejects(service.pairSatellite({ address: "192.0.2.5" }), /Enter the Web Configurator PIN/);
});

test("an outdated Remote Sync asks for an update instead of failing without explanation", async (t) => {
  const { service } = await fixture(t, { legacy: true });
  await assert.rejects(service.pairSatellite({ address: "192.0.2.5", pin: "8642" }), /too old.*update Remote Sync first/);
});

test("Satellites can be updated and failed operations are reported", async (t) => {
  const { service, agent } = await fixture(t);
  await service.satelliteAction("rms-1", "update");
  assert.ok(agent.requests.some((item) => item.url === "/v1/satellites/rms-1/actions/update"));
  agent.state.action = { success: false, report: { errors: ["Core rejected the page"] } };
  await assert.rejects(service.satelliteAction("rms-1", "sync"), /Core rejected the page/);
  agent.state.action = { success: false, peers: { "rms-1": { success: false, error: "Remote is offline" } } };
  await assert.rejects(service.sync(), /Remote is offline/);
  await assert.rejects(service.satelliteAction("rms-1", "explode"), /Unsupported Satellite action/);
  assert.equal((await service.status()).agent.satellites[0].name, "Living Room");
});

test("profile pages start at position 1, also in databases of earlier versions", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-pages-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  let db = new PlatformDatabase(directory);
  assert.deepEqual(db.listPages("default").map((page) => page.pos), [1]);
  db.savePage({ id: "second", profile_id: "default", name: "Second" });
  assert.equal(db.getPage("second").pos, 2);
  db.db.exec("UPDATE pages SET sort_order=sort_order-1");
  db.close();
  db = new PlatformDatabase(directory);
  assert.deepEqual(db.listPages("default").map((page) => [page.id, page.pos]), [["home", 1], ["second", 2]]);
  db.close();
});

test("creating an activity page answers with its identifier, as Remote Sync requires", () => {
  const server = fs.readFileSync(new URL("../src/api/server.js", import.meta.url), "utf8");
  assert.match(server, /"\/activities\/:id\/ui\/pages"\)[\s\S]{0,1200}json\(response, 201, \{ page_id: pageId \}\)/);
});
