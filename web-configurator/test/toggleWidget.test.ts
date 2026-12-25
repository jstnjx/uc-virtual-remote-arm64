import { describe, expect, test } from "vitest";

import {
  supportsColorWheel,
  toggleFeaturesOf,
} from "@/composables/toggleWidget";
import {
  getActivityComponentPool,
  getComponent,
  getRemoteComponentPool,
} from "@/composables/components";

describe("toggle-capable features", () => {
  test("switches and lights always have a power state", () => {
    expect(toggleFeaturesOf({ entity_type: "switch" })).toEqual(["on_off"]);
    expect(toggleFeaturesOf({ entity_type: "light" })).toEqual(["on_off"]);
  });

  test("other entities need the features of the widget", () => {
    const player = (...features: string[]) =>
      toggleFeaturesOf({ entity_type: "media_player", features });
    // `toggle` alone has no known state, `mute` alone can't be switched off.
    expect(player("toggle", "mute")).toEqual([]);
    expect(player("mute", "unmute")).toEqual(["mute"]);
    expect(player("on_off", "mute_toggle", "shuffle")).toEqual([
      "on_off",
      "mute",
      "shuffle",
    ]);
    expect(
      toggleFeaturesOf({ entity_type: "remote", features: ["toggle"] }),
    ).toEqual([]);
    expect(toggleFeaturesOf({ entity_type: "cover" })).toEqual([]);
    expect(toggleFeaturesOf(null)).toEqual([]);
  });
});

test("the color wheel needs a light with the color feature", () => {
  expect(supportsColorWheel({ entity_type: "light", features: ["dim"] })).toBe(
    false,
  );
  expect(
    supportsColorWheel({ entity_type: "light", features: ["color"] }),
  ).toBe(true);
});

test("both widgets have a preview, remotes only offer the toggle", () => {
  const types = (pool: { type: string }[]) => pool.map((item) => item.type);
  expect(types(getActivityComponentPool())).toEqual(
    expect.arrayContaining(["toggle", "color_wheel"]),
  );
  expect(types(getRemoteComponentPool())).toContain("toggle");
  expect(types(getRemoteComponentPool())).not.toContain("color_wheel");
  expect(getComponent("toggle")).toBeTruthy();
  expect(getComponent("color_wheel")).toBeTruthy();
});
