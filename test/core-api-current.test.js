import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";
import { requireSupportedUiRuntime } from "../src/core/custom-ui.js";
import { EventBus } from "../src/core/event-bus.js";
import { DriverClock, isLocalDriverUrl, parseTimestamp, withMediaPosition } from "../src/core/media-position.js";
import { holdCommand } from "../src/core/press-and-hold.js";
import { defaultWebviewConfig, getWebviewConfig, mergeWebviewOptions, normalizeDriverWebviewEntity, setWebviewConfig } from "../src/core/webview.js";
import { DockService } from "../src/docks/service.js";
import { IntegrationManager } from "../src/integrations/manager.js";
import { createWebSocketHttpServer } from "../src/protocol/websocket.js";
import { PlatformDatabase } from "../src/storage/database.js";

function openDatabase(context) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-core-"));
  const db = new PlatformDatabase(directory);
  context.after(() => { db.db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return db;
}

const url = "https://example.test/";
const invalidButton = (name) => (error) => error.status === 400 && error.errors[0].field === name && error.errors[0].field_errors[0].code === "INVALID";

test("the HOME button of a web view can be changed but not passed", (context) => {
  const platform = { db: openDatabase(context), events: new EventBus() };
  assert.deepEqual(getWebviewConfig(platform).buttons.HOME, { action: "function", function: "home" });
  assert.equal("RED" in getWebviewConfig(platform).buttons, false);
  const home = { action: "key", key: "BrowserHome" };
  assert.deepEqual(setWebviewConfig(platform, { buttons: { HOME: home } }).buttons.HOME, home);
  assert.deepEqual(platform.db.getSetting("webview_config").buttons, { HOME: home });
  assert.deepEqual(defaultWebviewConfig().buttons.HOME, { action: "function", function: "home" });
  assert.deepEqual(setWebviewConfig(platform, { buttons: { HOME: null } }).buttons.HOME, { action: "function", function: "home" });
  assert.throws(() => setWebviewConfig(platform, { buttons: { HOME: { action: "pass" } } }), invalidButton("buttons.HOME"));

  assert.deepEqual(mergeWebviewOptions({}, { url, buttons: { HOME: home } }).buttons.HOME, home);
  assert.throws(() => mergeWebviewOptions({}, { url, buttons: { POWER: home } }), invalidButton("options.buttons.POWER"));
  assert.throws(() => mergeWebviewOptions({}, { url, buttons: { RED: home } }), invalidButton("options.buttons.RED"));
  assert.throws(() => mergeWebviewOptions({}, { url, buttons: { BACK: { action: "key", key: "F13" } } }), invalidButton("options.buttons.BACK"));
  assert.throws(() => mergeWebviewOptions({ url }, { user: { buttons: { HOME: { action: "pass" } } } }, false), invalidButton("options.user.buttons.HOME"));
});

test("driver web views ignore buttons of other models and refuse invalid ones", () => {
  const define = (buttons) => normalizeDriverWebviewEntity({ entity_type: "webview", entity_id: "w", options: { url, buttons } }).options.buttons;
  assert.deepEqual(define({ RED: { action: "pass" }, HOME: { action: "function", function: "back" } }), { HOME: { action: "function", function: "back" } });
  assert.throws(() => define({ HOME: { action: "pass" } }), { status: 400 });
  assert.throws(() => define({ VOICE: { action: "pass" } }), { status: 400 });
});

test("media positions always have a timestamp on the clock of the Remote", () => {
  const now = Date.parse("2026-12-25T12:00:00.000Z");
  const at = (offset) => new Date(now + offset).toISOString();
  const updated = (previous, incoming, options) => withMediaPosition(previous, incoming, { now, ...options }).media_position_updated_at;
  assert.equal(parseTimestamp("2026-12-25 12:00:00"), now);
  assert.equal(parseTimestamp("yesterday"), null);
  assert.equal(updated({}, { media_position: 5 }), at(0));
  assert.equal(updated({}, { media_position: 5, media_position_updated_at: at(-3000) }), at(-3000));
  assert.equal(updated({}, { media_position: 5, media_position_updated_at: at(3000) }), at(0), "a timestamp after the arrival");
  assert.equal(updated({ media_position: 5, media_position_updated_at: at(-3000) }, { media_position: 9, media_position_updated_at: at(-3000) }), at(0), "a reused timestamp");
  assert.equal(updated({ media_position: 5, media_position_updated_at: at(-3000) }, { media_position: 5 }, { snapshot: true }), at(-3000), "a repeated snapshot");
  assert.equal(updated({ media_position: 5 }, { media_position: null }), null);
  assert.deepEqual(withMediaPosition({}, { volume: 5 }, { now }), { volume: 5 });

  // The clock of an external host is one hour ahead or behind.
  for (const skew of [3600_000, -3600_000]) {
    const clock = new DriverClock();
    updated({}, { media_position: 0, media_position_updated_at: at(skew) }, { clock });
    assert.equal(updated({ media_position: 0 }, { media_position: 1, media_position_updated_at: at(skew - 4000) }, { clock }), at(-4000));
  }
  assert.equal(isLocalDriverUrl("ws://127.0.0.1:11091"), true);
  assert.equal(isLocalDriverUrl("ws://192.168.1.4:9090"), false);
});

test("press and stop_send only reach entities with press_and_hold", () => {
  const plain = { entity_type: "remote", features: ["send_cmd"] };
  const holding = { entity_type: "media_player", features: ["press_and_hold"] };
  assert.deepEqual(holdCommand(plain, "remote.send_cmd", { command: "OK", press: true }), { ignore: false, params: { command: "OK" } });
  assert.equal(holdCommand(plain, "remote.stop_send", {}).ignore, true);
  assert.deepEqual(holdCommand(holding, "media_player.volume_up", { press: true }), { ignore: false, params: { press: true } });
  assert.equal(holdCommand(holding, "media_player.stop_send", {}).ignore, false);
});

test("dock updates conflict while running and report an abort", (context) => {
  const db = openDatabase(context);
  const events = [];
  const service = Object.create(DockService.prototype);
  Object.assign(service, {
    platform: { db, events: { publish: (_type, data) => events.push(data) } }, db: db.db, updateTimers: new Map(),
    get: (id) => (id === "dock" ? { dock_id: "dock", version: "0.0.1" } : null)
  });
  assert.equal(service.abortUpdate("missing"), null);
  assert.deepEqual(service.abortUpdate("dock"), { code: "OK" });
  assert.equal(events.length, 0);
  assert.equal(service.updateCheck("dock").update_available, true);
  const { update_id: updateId } = service.startUpdate("dock");
  assert.deepEqual(service.updateCheck("dock"), { dock_id: "dock", version: "0.0.1", update_check_enabled: true, update_available: false, update_id: updateId });
  assert.throws(() => service.startUpdate("dock"), { status: 409 });
  assert.equal(service.updateProgress("dock", updateId).state, "NEW");
  service.abortUpdate("dock");
  assert.deepEqual([events.at(-1).event_type, events.at(-1).state, events.at(-1).error], ["STOP", "ERROR", "ABORT"]);
  assert.equal(service.updateProgress("dock", updateId), null);
});

test("custom UIs with a declared runtime are refused", () => {
  const archive = (release) => {
    const content = Buffer.from(JSON.stringify(release));
    const header = Buffer.alloc(512);
    header.write("./release.json", 0);
    header.write(`${content.length.toString(8).padStart(11, "0")} `, 124);
    return zlib.gzipSync(Buffer.concat([header, content, Buffer.alloc(512 - (content.length % 512) + 1024)]));
  };
  requireSupportedUiRuntime(archive({ version: "1.0.0" }));
  requireSupportedUiRuntime(Buffer.from("not an archive"));
  assert.throws(() => requireSupportedUiRuntime(archive({ requirements: { runtime: { name: "flutter", version: "3.47.7" } } })), { status: 409, code: "RUNTIME_NOT_SUPPORTED" });
});

test("a driver that is loading is asked again, and commands follow the current rules", async (context) => {
  const commands = [];
  let availableRequests = 0;
  const entities = [
    { entity_id: "remote", entity_type: "remote", name: { en: "Remote" }, features: ["send_cmd"] },
    { entity_id: "tv", entity_type: "remote", name: { en: "TV" }, features: ["send_cmd", "press_and_hold"] },
    { entity_id: "player", entity_type: "media_player", name: { en: "Player" }, features: ["play_media"] }
  ];
  const server = createWebSocketHttpServer({ host: "127.0.0.1", port: 0, onConnection(peer) {
    const send = (value) => peer.send(JSON.stringify(value));
    send({ kind: "resp", req_id: 0, msg: "authentication", code: 200, msg_data: {} });
    peer.on("message", (raw) => {
      const { kind, id, msg, msg_data: data } = JSON.parse(raw.toString());
      if (kind !== "req") return;
      const reply = (name, body = {}, code = 200) => send({ kind: "resp", req_id: id, msg: name, code, msg_data: body });
      if (msg === "get_available_entities") {
        availableRequests += 1;
        if (availableRequests === 1) reply("result", { code: "ENTITIES_LOADING", message: "Not connected to the hub" }, 503);
        else reply("available_entities", { available_entities: entities });
      } else if (msg === "entity_command") {
        commands.push(data);
        if (data.params?.command === "FAIL") reply("result", { code: "DEVICE_UNREACHABLE", message: "TV not connected" }, 503);
        else reply("result");
      } else reply(msg === "get_driver_metadata" ? "driver_metadata" : "result");
    });
  } });
  await server.listen();
  const db = openDatabase(context);
  const platform = { db, events: new EventBus() };
  const manager = new IntegrationManager(platform);
  context.after(async () => { await manager.stop(); server.server.closeAllConnections(); await server.close(); });
  db.saveIntegration({ id: "test", driver_id: "test", name: "Test", url: `ws://127.0.0.1:${server.server.address().port}`, enabled: true });

  assert.equal((await manager.fetchAvailable("test")).length, 3);
  assert.equal(availableRequests, 2);
  for (const entity of entities) await manager.configureEntity("test", entity.entity_id);
  const id = (local) => db.getConfiguredEntityByLocal("test", local).entity_id;

  await manager.command(id("remote"), "remote.send_cmd", { command: "OK", press: true });
  await manager.command(id("remote"), "remote.stop_send", { command: "OK" });
  await manager.command(id("tv"), "remote.send_cmd", { command: "OK", press: true });
  await manager.command(id("tv"), "remote.stop_send", { command: "OK" });
  assert.deepEqual(commands.map((item) => [item.entity_id, item.cmd_id, item.params.press]), [["remote", "send_cmd", undefined], ["tv", "send_cmd", true], ["tv", "stop_send", undefined]]);

  await assert.rejects(manager.command(id("remote"), "remote.send_cmd", { command: "OK", repeat: 101 }), { status: 400, errorCode: "VALIDATION_ERROR" });
  const play = (length) => manager.command(id("player"), "media_player.play_media", { media_id: "x".repeat(length), media_type: "music" });
  await play(2048);
  await assert.rejects(play(2049), { status: 400 });

  const before = commands.length;
  await assert.rejects(manager.command(id("remote"), "remote.send_cmd", { command: "FAIL" }), { status: 503, errorCode: "DEVICE_UNREACHABLE" });
  assert.equal(commands.length, before + 1, "the driver session isn't reset for an unreachable device");
});
