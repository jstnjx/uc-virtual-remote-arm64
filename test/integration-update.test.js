import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { ExternalIntegrationService } from "../src/external-integrations/service.js";
import { performInstalledIntegrationAction } from "../src/api/installed-integration-management.js";
import { runProcess } from "../src/shared/process.js";

const REPOSITORY = "https://github.com/example/uc-intg-example";
const ENTRY = { id: "uc-intg-example", driver_id: "example", name: "Example", repository: REPOSITORY };

function git(directory, ...args) {
  return execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-C", directory, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

// An integration started through `npm start`, like most Node.js integrations:
// the driver is a grandchild of the process the service starts.
function writeDriver(repository, version, { broken = false } = {}) {
  fs.writeFileSync(path.join(repository, "package.json"), JSON.stringify({ name: "example", version, scripts: { start: "node driver.js" } }));
  fs.writeFileSync(path.join(repository, "driver.json"), JSON.stringify({ driver_id: "example", version, name: { en: "Example" } }));
  fs.writeFileSync(path.join(repository, "driver.js"), broken
    ? "process.exit(3);\n"
    : `require("node:net").createServer((s) => s.end("${version}")).listen(Number(process.env.UC_INTEGRATION_HTTP_PORT), "127.0.0.1");\n`);
  git(repository, "add", "-A");
  git(repository, "commit", "-qm", version);
}

function answer(port) {
  return new Promise((resolve, reject) => {
    let text = "";
    net.createConnection({ host: "127.0.0.1", port }).on("data", (data) => { text += data; }).on("end", () => resolve(text)).on("error", reject);
  });
}

async function fixture(t, { runner = runProcess, docker = false, entry = ENTRY, fetchImpl } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-update-"));
  fs.chmodSync(root, 0o755);
  const upstream = path.join(root, "upstream");
  fs.mkdirSync(upstream);
  git(upstream, "init", "-q", "-b", "main");
  writeDriver(upstream, "1.0.0");
  const record = { id: "example", driver_id: entry.driver_id, enabled: true, status: "CONNECTED" };
  const platform = {
    dataDir: path.join(root, "data"),
    version: "test",
    events: Object.assign(new EventEmitter(), { publish() {} }),
    db: { listIntegrations: () => [record], updateIntegration: (_id, patch) => Object.assign(record, patch) },
    integrations: { disconnect: async () => {}, connect: async () => {}, register: async (input) => Object.assign(record, input, { metadata: {} }), startSetup: async () => {} }
  };
  const service = new ExternalIntegrationService(platform, {
    portStart: 20_000 + Math.floor(Math.random() * 20_000),
    registryUrls: ["https://registry.example/registry.json"],
    fetchImpl: fetchImpl || (async () => ({ ok: true, json: async () => ({ integrations: [entry] }) })),
    // The service only accepts GitHub repositories; serve them from disk.
    runner: (command, args, options) => runner(command, args.map((item) => item === entry.repository ? upstream : item), options)
  });
  service.dockerAvailable = docker;
  platform.externalIntegrations = service;
  t.after(async () => { await service.stop(); fs.rmSync(root, { recursive: true, force: true }); });
  const install = async () => {
    await service.startSetup(entry.driver_id);
    await service.job(entry.driver_id).promise;
    assert.equal(service.job(entry.driver_id).state, "success", service.job(entry.driver_id).message);
    return service.managedRecord(entry.driver_id);
  };
  return { service, platform, upstream, record, install };
}

test("updating an npm integration replaces the running driver, not only its shell", async (t) => {
  const { service, upstream, install } = await fixture(t);
  const { port } = await install();
  assert.equal(await answer(port), "1.0.0");
  writeDriver(upstream, "2.0.0");
  assert.equal((await service.updateInfo("example", true)).update_available, true);

  const result = await service.update("example");
  assert.equal(result.update_available, false);
  assert.equal(service.managedRecord("example").port, port);
  assert.equal(await answer(port), "2.0.0");

  await service.setRunning("example", false);
  await assert.rejects(answer(port), { code: "ECONNREFUSED" });
});

test("a tag that was moved upstream does not fail the update", async (t) => {
  const { service, upstream, install } = await fixture(t);
  git(upstream, "tag", "latest");
  const { port } = await install();
  writeDriver(upstream, "2.0.0");
  git(upstream, "tag", "-f", "latest");
  await service.update("example");
  assert.equal(await answer(port), "2.0.0");
});

test("a branch and a version without its leading v are updated from the remote", async (t) => {
  const { service, upstream, install } = await fixture(t);
  git(upstream, "tag", "v1.0.0");
  const { port } = await install();
  writeDriver(upstream, "2.0.0");
  const record = service.managedRecord("example");
  record.requested_version = "main";
  await service.update("example");
  assert.equal(await answer(port), "2.0.0");
  service.managedRecord("example").requested_version = "1.0.0";
  await service.update("example");
  assert.equal(await answer(port), "1.0.0");
});

test("a failed update puts the previous version back into service", async (t) => {
  const { service, upstream, install } = await fixture(t);
  const { port, revision } = await install();
  writeDriver(upstream, "2.0.0", { broken: true });
  await assert.rejects(service.update("example"), /did not open Integration API port/);
  assert.equal(await answer(port), "1.0.0");
  assert.equal(service.managedRecord("example").revision, revision);
  assert.match(service.lastUpdateError("example"), /did not open/);
});

test("an unreachable repository leaves the running integration alone", async (t) => {
  let offline = false;
  const { service, install } = await fixture(t, {
    runner: (command, args, options) => offline && (args.includes("fetch") || args.includes("clone"))
      ? Promise.reject(new Error("Could not resolve host: github.com"))
      : runProcess(command, args, options)
  });
  const { port } = await install();
  const { pid } = service.runtimeStatus(service.managedRecord("example"));
  offline = true;
  await assert.rejects(service.update("example"), /Could not resolve host/);
  assert.equal(service.runtimeStatus(service.managedRecord("example")).pid, pid);
  assert.equal(await answer(port), "1.0.0");
});

test("a slow driver connection after the update is not reported as a failed update", async (t) => {
  const { service, platform, install } = await fixture(t);
  await install();
  let attempts = 0;
  platform.integrations.connect = async () => { attempts += 1; if (attempts < 2) throw new Error("connect ECONNREFUSED"); };
  await service.update("example");
  assert.equal(attempts, 2);
  assert.equal(service.lastUpdateError("example"), null);
});

test("release integrations look for the newest release, not the installed one", async (t) => {
  const requests = [];
  const entry = { ...ENTRY, id: "uc-intg-hass", driver_id: "uc-intg-hass", repository: "https://github.com/unfoldedcircle/integration-home-assistant", official: true };
  const { service } = await fixture(t, {
    entry,
    fetchImpl: async (url) => {
      requests.push(url);
      return url.includes("registry.example")
        ? { ok: true, json: async () => ({ integrations: [entry] }) }
        : { ok: true, json: async () => ({ tag_name: "v0.21.0", assets: [] }) };
    }
  });
  // As stored by earlier versions: only the resolved release.
  service.state.integrations.hass_external = { registry_id: "uc-intg-hass", driver_id: "hass_external", source: "release", version: "0.20.0", release_tag: "v0.20.0" };
  const info = await service.updateInfo("hass_external", true);
  assert.equal(info.update_available, true);
  assert.equal(info.available_version, "0.21.0");
  assert.ok(requests.some((url) => url.endsWith("/releases/latest")));
});

test("the official Home Assistant release is updated from its earlier stored state", async (t) => {
  const entry = { ...ENTRY, id: "uc-intg-hass", driver_id: "uc-intg-hass", repository: "https://github.com/unfoldedcircle/integration-home-assistant", official: true };
  const build = fs.mkdtempSync(path.join(os.tmpdir(), "ucvr-release-"));
  t.after(() => fs.rmSync(build, { recursive: true, force: true }));
  let latest = "v0.20.0";
  const archive = (tag) => {
    fs.writeFileSync(path.join(build, "uc-intg-hass"), `#!${process.execPath}
const port = Number(require("node:fs").readFileSync(process.argv[3], "utf8").match(/port: (\\d+)/)[1]);
require("node:net").createServer((s) => s.end("${tag}")).listen(port, "127.0.0.1");
`);
    execFileSync("tar", ["-czf", path.join(build, "release.tar.gz"), "-C", build, "uc-intg-hass"]);
    return fs.readFileSync(path.join(build, "release.tar.gz"));
  };
  const { service } = await fixture(t, {
    entry,
    fetchImpl: async (url) => {
      if (url.includes("registry.example")) return { ok: true, json: async () => ({ integrations: [entry] }) };
      if (url.startsWith("asset:")) return { ok: true, arrayBuffer: async () => archive(url.slice(6)) };
      return { ok: true, json: async () => ({ tag_name: latest, assets: ["Linux-x64", "UCR2"].map((name) => ({ name: `uc-intg-hass-${latest}-${name}.tar.gz`, browser_download_url: `asset:${latest}` })) }) };
    }
  });
  await service.startSetup("hass_external");
  await service.job("hass_external").promise;
  assert.equal(service.job("hass_external").state, "success", service.job("hass_external").message);
  const record = service.managedRecord("hass_external");
  delete record.requested_version;
  assert.equal(record.version, "0.20.0");
  assert.equal(await answer(record.port), "v0.20.0");
  latest = "v0.21.0";
  await service.update("hass_external");
  assert.equal(service.managedRecord("hass_external").version, "0.21.0");
  assert.equal(await answer(record.port), "v0.21.0");
});

test("a container that does not start is replaced by the previous one", async (t) => {
  const calls = [];
  let running = true;
  let server = null;
  const { service } = await fixture(t, {
    docker: true,
    entry: { ...ENTRY, docker_image: "ghcr.io/example/uc-intg-example:latest" },
    runner: async (command, args, options) => {
      if (command !== "docker") return runProcess(command, args, options);
      calls.push(args.slice(0, 3).join(" "));
      if (args[0] === "run") {
        if (!running) throw new Error("docker: invalid image");
        const port = Number(args.find((item) => item.startsWith("UC_INTEGRATION_HTTP_PORT=")).split("=")[1]);
        server = net.createServer((socket) => socket.end()).listen(port, "127.0.0.1");
        await new Promise((resolve) => server.once("listening", resolve));
      }
      return { code: 0, stdout: "", stderr: "" };
    }
  });
  t.after(() => server?.close());
  await service.startSetup("example");
  await service.job("example").promise;
  assert.equal(service.job("example").state, "success", service.job("example").message);
  running = false;
  calls.length = 0;
  await assert.rejects(service.update("example"), /invalid image/);
  const name = "ucvr-intg-uc-intg-example";
  assert.ok(calls.indexOf(`rename ${name} ${name}-previous`) < calls.findIndex((item) => item.startsWith("run")));
  assert.deepEqual(calls.slice(-3), [`rm -f ${name}`, `rename ${name}-previous ${name}`, `start ${name}`]);
});

test("the update action reports the outcome of the update", async (t) => {
  const { service, platform, record, upstream, install } = await fixture(t);
  await install();
  platform.db.listIntegrations = () => [record];
  writeDriver(upstream, "2.0.0");
  assert.deepEqual(await performInstalledIntegrationAction(platform, "example", "update"), {
    code: "OK", action: "update", integration_id: "example", state: "UPDATED"
  });
  assert.equal(service.updating("example"), false);
  writeDriver(upstream, "3.0.0", { broken: true });
  await assert.rejects(performInstalledIntegrationAction(platform, "example", "update"), /did not open Integration API port/);
});
