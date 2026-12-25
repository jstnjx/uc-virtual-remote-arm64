import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { sanitizeDriverRemoteEntity } from "../src/core/ui-widgets.js";
import { PlatformDatabase } from "../src/storage/database.js";

const grid = { location: { x: 0, y: 0 }, size: { width: 2, height: 2 } };
const field = (name, code) => (error) => {
  assert.equal(error.status, 400);
  assert.equal(error.code, "VALIDATION_ERROR");
  assert.equal(error.errors[0].field, name);
  assert.equal(error.errors[0].field_errors[0].code, code);
  return true;
};

function withDatabase(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-widgets-"));
  const db = new PlatformDatabase(directory);
  const add = (id, type, features) => {
    db.upsertAvailableEntity("test", { entity_id: id, entity_type: type, name: { en: id }, features });
    return db.configureEntity("test", id).entity_id;
  };
  try {
    db.saveIntegration({ id: "test", driver_id: "test", name: "Test", url: "ws://127.0.0.1:1" });
    run(db, add);
  } finally { db.db.close(); fs.rmSync(directory, { recursive: true, force: true }); }
}

test("toggle and color wheel widgets follow the page rules of an activity", () => withDatabase((db, add) => {
  const lamp = add("lamp", "light", ["on_off", "dim", "color"]);
  const white = add("white", "light", ["on_off"]);
  const player = add("player", "media_player", ["toggle", "mute"]);
  const cover = add("cover", "cover", ["open"]);
  const other = add("other", "switch", []);
  const save = (item, id = "movie") => db.saveActivity({
    id, name: "Movie", options: { included_entities: [lamp, white, player, cover], user_interface: { pages: [{ page_id: "p1", items: [{ ...grid, ...item }] }] } }
  }).options.user_interface.pages[0].items[0];

  assert.deepEqual(save({ type: "toggle", toggle: { entity_id: lamp } }).toggle, { entity_id: lamp, show_name: false, label_position: "left" });
  assert.deepEqual(save({ type: "color_wheel", color_wheel: { entity_id: lamp } }).color_wheel, { entity_id: lamp, show_name: false, label_position: "top", update_mode: "on_release" });
  assert.equal(save({ type: "media_player", media_player_id: player, media_player: { show_controls: false } }).media_player.show_controls, false);

  assert.throws(() => save({ type: "toggle" }), field("items[0].toggle", "REQUIRED"));
  assert.throws(() => save({ type: "toggle", toggle: {} }), field("items[0].toggle.entity_id", "REQUIRED"));
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: other } }), field("items[0].toggle.entity_id", "NOT_FOUND"));
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: cover } }), field("items[0].toggle.entity_id", "INVALID"));
  // `toggle` only has no known state, and `mute` alone can't be switched off.
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: player } }), field("items[0].toggle.entity_id", "INVALID"));
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: player, feature: "mute" } }), field("items[0].toggle.feature", "INVALID"));
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: lamp, feature: "constructor" } }), field("items[0].toggle.feature", "INVALID"));
  assert.throws(() => save({ type: "toggle", toggle: { entity_id: lamp, label_position: "bottom" } }), field("items[0].toggle.label_position", "INVALID"));
  assert.throws(() => save({ type: "color_wheel" }), field("items[0].color_wheel", "REQUIRED"));
  assert.throws(() => save({ type: "color_wheel", color_wheel: { entity_id: white } }), field("items[0].color_wheel.entity_id", "INVALID"));
  assert.throws(() => save({ type: "color_wheel", color_wheel: { entity_id: lamp }, size: { width: 2, height: 1 } }), field("items[0].size", "RANGE"));
  assert.throws(() => save({ type: "media_player", media_player_id: player, media_player: { show_controls: "no" } }), field("items[0].media_player.show_controls", "INVALID"));
}));

test("stored widgets don't block other changes and disappear with their included entity", () => withDatabase((db, add) => {
  const lamp = add("lamp", "light", ["on_off", "color"]);
  db.saveActivity({ id: "movie", name: "Movie", options: { included_entities: [lamp], user_interface: { pages: [{ page_id: "p1", items: [
    { type: "color_wheel", color_wheel: { entity_id: lamp }, ...grid }, { type: "text", text: "Hi", location: { x: 2, y: 2 } }
  ] }] } } });
  db.updateConfiguredEntity(lamp, { features: ["on_off"] });
  assert.equal(db.saveActivity({ id: "movie", name: "Renamed" }).name.en, "Renamed");
  const updated = db.saveActivity({ id: "movie", options: { included_entities: [] } });
  assert.deepEqual(updated.options.user_interface.pages[0].items.map((item) => item.type), ["text"]);
  assert.deepEqual(updated.options.included_entities, []);
}));

test("a toggle in a remote entity controls the remote itself", () => withDatabase((db, add) => {
  const remote = add("remote", "remote", ["on_off", "send_cmd"]);
  const momentary = add("momentary", "remote", ["toggle"]);
  const save = (id, item) => db.updateConfiguredEntity(id, { options: { user_interface: { pages: [{ page_id: "p1", items: [{ ...grid, ...item }] }] } } });
  const saved = save(remote, { type: "toggle", toggle: { entity_id: "test.lamp", feature: "on_off" } });
  assert.deepEqual(saved.options.user_interface.pages[0].items[0].toggle, { feature: "on_off", show_name: false, label_position: "left" });
  save(remote, { type: "toggle" });
  assert.throws(() => save(remote, { type: "toggle", toggle: { feature: "mute" } }), field("items[0].toggle.feature", "INVALID"));
  assert.throws(() => save(momentary, { type: "toggle", toggle: {} }), field("items[0].toggle", "INVALID"));
  assert.throws(() => save(remote, { type: "color_wheel", color_wheel: {} }), field("items[0].type", "NOT_SUPPORTED"));
}));

test("invalid items in the user interface of a driver remote are removed", () => {
  const warnings = [];
  const items = [{ type: "text", text: "OK" }, { type: "toggle" }, { type: "toggle", toggle: { feature: "mute" } }, { type: "color_wheel" }, { type: "webview" }];
  const entity = { entity_type: "remote", entity_id: "tv", features: ["on_off"], options: { simple_commands: ["A"], user_interface: { pages: [{ page_id: "p", items }] } } };
  const result = sanitizeDriverRemoteEntity(entity, (reason) => warnings.push(reason));
  assert.deepEqual(result.options.user_interface.pages[0].items.map((item) => item.type), ["text", "toggle"]);
  assert.deepEqual(result.options.simple_commands, ["A"]);
  assert.equal(warnings.length, 3);
});

test("profile pages store the background dim, and profiles have limits", () => withDatabase((db) => {
  const page = db.createProfilePage({ profile_id: "default", name: "Dim", image: "custom:a.png", image_dim: 0 });
  assert.equal(page.image_dim, 0);
  assert.equal(db.savePage({ id: page.id, name: "Renamed" }).image_dim, 0);
  assert.equal(db.savePage({ id: page.id, image_dim: 80 }).image_dim, 80);
  assert.throws(() => db.savePage({ id: page.id, image_dim: 81 }), field("image_dim", "RANGE"));
  const limit = { status: 400, code: "LIMIT_REACHED" };
  while (db.listPages("default").length < 30) db.createProfilePage({ profile_id: "default", name: "Page" });
  assert.throws(() => db.createProfilePage({ profile_id: "default", name: "Page" }), limit);
  for (let index = 0; index < 30; index += 1) db.createGroup({ group_id: `g${index}`, name: `G${index}` });
  assert.throws(() => db.createGroup({ name: "One more" }), limit);
  assert.equal(db.createGroup({ group_id: "g1", name: "Updated" }).name, "Updated");
  while (db.listProfiles().length < 30) db.createProfile({ name: `P${db.listProfiles().length}` });
  assert.throws(() => db.createProfile({ name: "One more" }), limit);
}));
