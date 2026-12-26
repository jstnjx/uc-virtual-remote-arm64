import { RemoteSyncDashboard } from "./dashboard.js";

// Adding a Satellite may install Remote Sync on it first.
const PROVISION_TIMEOUT_MS = 10 * 60_000;
const PROGRESS_INTERVAL_MS = 1500;

function invalid(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function port(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) {
    throw invalid("The port must be between 1 and 65535");
  }
  return number;
}

// Satellites are managed by the running Remote Sync service. It keeps its
// configuration in memory and writes it back, so its file must not be edited
// behind its back.
export function installSyncModeSatellites(service) {
  service.provisioning = null;
  service.discovered = null;

  const dashboard = () => {
    const settings = service.settings();
    if (!settings.enabled) {
      throw Object.assign(
        new Error("Turn on Sync Mode before adding a Satellite"),
        { status: 409 },
      );
    }
    return new RemoteSyncDashboard({
      port: settings.primary.agent_port,
      pin: service.platform.pin,
    });
  };

  service.pairSatellite = async (input = {}) => {
    const address = String(input.address || input.url || "").trim();
    const name = String(input.name || "").trim() || null;
    const pin = String(input.pin || "").trim();
    const token = String(input.token || "").trim();
    if (!address) throw invalid("Enter the address of the Remote");
    if (!pin && !token) {
      throw invalid("Enter the Web Configurator PIN of the Remote");
    }
    const client = dashboard();
    const provisioning = { address, state: "running", steps: [], error: null };
    service.provisioning = provisioning;

    let finished = false;
    const follow = async () => {
      const progress = new RemoteSyncDashboard({
        port: service.settings().primary.agent_port,
        pin: service.platform.pin,
      });
      while (!finished) {
        await new Promise((resolve) => setTimeout(resolve, PROGRESS_INTERVAL_MS));
        if (finished) return;
        const status = await progress.request("/status").catch(() => null);
        const job = (status?.provisioning || []).find(
          (item) => item.address === address.toLowerCase(),
        );
        if (job) provisioning.steps = job.steps.map((step) => step.message);
      }
    };
    if (pin) follow().catch(() => {});

    try {
      const result = pin
        ? await client.request("/satellites", {
            method: "POST",
            timeoutMs: PROVISION_TIMEOUT_MS,
            body: {
              address,
              pin,
              name,
              install: input.install !== false,
              http_port: port(input.http_port),
              agent_port: port(input.agent_port),
            },
          })
        : await client.request("/satellites/token", {
            method: "POST",
            timeoutMs: 60_000,
            body: { address, token, name, port: port(input.agent_port) },
          });
      provisioning.state = "done";
      service.discovered = null;
      // Remote Sync restarts its agent with the new Satellite.
      await service.waitForAgent();
      return result;
    } catch (error) {
      provisioning.state = "error";
      provisioning.error = error.message;
      throw error;
    } finally {
      finished = true;
    }
  };

  service.discoverSatellites = async () => {
    const result = await dashboard().request("/discover", { timeoutMs: 60_000 });
    service.discovered = Array.isArray(result?.satellites)
      ? result.satellites
      : [];
    return service.discovered;
  };

  return service;
}
