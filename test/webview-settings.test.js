import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { mergeWebviewOptions } from "../src/core/webview.js";

test("the device state API of an integration web view can be overridden", () => {
  const options = { url: "https://cam.example.com/", device_api: true };
  const changed = mergeWebviewOptions(options, { user: { device_api: false } }, false);
  assert.deepEqual(changed.user, { device_api: false });
  assert.deepEqual(mergeWebviewOptions(changed, { user: { device_api: null } }, false).user, {});
  assert.throws(() => mergeWebviewOptions(options, { user: { device_api: "yes" } }, false), { status: 400 });
});

test("cookies can be set for the host and its parent domains only", () => {
  const set = (url, domain) => mergeWebviewOptions({}, { url, cookies: [{ name: "a", value: "b", domain }] }).cookies[0].domain;
  assert.equal(set("https://ha.example.com/", ".Example.com"), "example.com");
  assert.equal(set("https://ha.example.com/", "ha.example.com"), "ha.example.com");
  for (const [url, domain] of [["https://ha.example.com/", "com"], ["https://ha.example.com/", "other.com"], ["https://badexample.com/", "example.com"], ["http://10.1.1.92/", "1.1.92"]]) {
    assert.throws(() => set(url, domain), { status: 400 }, `${domain} for ${url}`);
  }
});

test("a new integration instance keeps its translated name readable", () => {
  const server = fs.readFileSync(new URL("../src/api/server.js", import.meta.url), "utf8");
  assert.match(server, /\.\.\.driver, \.\.\.input, name: displayName\(input\.name, driver\.name \|\| params\.id\)/);
});
