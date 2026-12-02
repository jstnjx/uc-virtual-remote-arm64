import assert from "node:assert/strict";
import test from "node:test";
import { mergeUiBackground, normalizeUiBackground } from "../src/core/ui-background.js";
import { validateResource } from "../src/resources.js";
import { WS_REST_MESSAGES } from "../src/core/websocket-rest-bridge.js";

test("background default values, omission and clearing", () => {
  const background = normalizeUiBackground({ image: "custom:room.jpg" });
  assert.deepEqual(background, { image: "custom:room.jpg", scale: "fill", align: "center", dim: 40 });
  const ui = { pages: [{ page_id: "1" }], background };
  assert.deepEqual(mergeUiBackground(ui, {}), ui);
  assert.deepEqual(mergeUiBackground(ui, { background: null }), { pages: ui.pages });
  assert.deepEqual(mergeUiBackground(ui, { background: { image: "" } }), { pages: ui.pages });
  for (const patch of [{ image: "x", dim: 81 }, { image: "x", align: "left" }, { image: "x", scale: "stretch" }]) {
    assert.throws(() => normalizeUiBackground(patch), { status: 400 });
  }
});
test("full-screen backgrounds are accepted for both remote models", () => {
  function png(width, height) {
    const bytes = Buffer.alloc(24);
    Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
    bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20);
    return bytes;
  }
  for (const height of [275, 800, 854]) assert.equal(validateResource("background", png(480,height), "image/png").height, height);
  assert.throws(() => validateResource("background", png(480,801), "image/png"), { status: 400 });
  assert.throws(() => validateResource("icon", png(480,800), "image/png"), { status: 400 });
});
test("new WS operations bridge to the REST UI patch", () => {
  assert.equal(WS_REST_MESSAGES.update_activity_ui.path, "/activities/{entity_id}/ui");
  assert.equal(WS_REST_MESSAGES.update_remote_ui.method, "PATCH");
});
