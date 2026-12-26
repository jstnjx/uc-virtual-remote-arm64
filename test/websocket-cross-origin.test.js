import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import http from "node:http";
import test from "node:test";
import { PlatformHttpServer } from "../src/api/server.js";

function upgrade(port, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1",
      port,
      path: "/ws",
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        ...headers
      }
    });
    request.once("upgrade", (response, socket) => { socket.destroy(); resolve(response.statusCode); });
    request.once("response", (response) => { response.resume(); resolve(response.statusCode); });
    request.once("error", reject);
    request.end();
  });
}

test("cross-origin sockets connect but cannot use a session cookie", async (context) => {
  const sessions = new Map([["session-token", { created_at: Date.now() }]]);
  const server = new PlatformHttpServer({ events: new EventEmitter(), webConfiguratorSessions: sessions }, ".");
  const attached = [];
  server.coreWs = { attach: (_peer, options) => attached.push(options) };
  server.server.listen(0, "127.0.0.1");
  await once(server.server, "listening");
  context.after(() => { server.server.closeAllConnections(); server.server.close(); });
  const { port } = server.server.address();
  const Cookie = "ucvr_session=session-token";

  // The UC Remote app's web view: iOS and Android origins.
  for (const Origin of ["capacitor://localhost", "http://localhost"]) {
    assert.equal(await upgrade(port, { Origin }), 101);
    assert.equal(attached.at(-1).authenticated, false);
  }
  // A foreign page cannot ride on the Web Configurator login.
  assert.equal(await upgrade(port, { Origin: "http://evil.example", Cookie }), 101);
  assert.equal(attached.at(-1).authenticated, false);
  assert.equal(await upgrade(port, { Origin: "null", Cookie }), 101);
  assert.equal(attached.at(-1).authenticated, false);
  // The Web Configurator itself still can.
  assert.equal(await upgrade(port, { Origin: `http://127.0.0.1:${port}`, Cookie }), 101);
  assert.equal(attached.at(-1).authenticated, true);
});
