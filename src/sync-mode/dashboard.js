// Client of the UC Remote Sync web dashboard API (`/ui/api`, Remote Sync 0.9
// and later). The dashboard signs in with the Web Configurator PIN of the
// Primary, which is this Virtual Remote, and offers what the agent API
// (`/v1`) does not: adding Satellites by address and PIN, discovering them,
// and following the progress.
const JSON_TYPE = { "Content-Type": "application/json" };

function failure(message, status) {
  return Object.assign(new Error(message), { status });
}

export class RemoteSyncDashboard {
  constructor({ port, pin, fetchImpl = globalThis.fetch }) {
    this.baseUrl = `http://127.0.0.1:${port}`;
    this.pin = String(pin || "");
    this.fetchImpl = fetchImpl;
    this.cookie = null;
  }

  async #fetch(endpoint, { method = "GET", body, timeoutMs = 10_000 } = {}) {
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/ui/api${endpoint}`, {
        method,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Accept: "application/json",
          "X-Remote-Sync-UI": "1",
          ...(body === undefined ? {} : JSON_TYPE),
          ...(this.cookie ? { Cookie: this.cookie } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      throw failure(
        error.name === "TimeoutError"
          ? "Remote Sync did not answer in time"
          : "Remote Sync is not running yet; wait until Sync Mode is ready",
        503,
      );
    }
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {}
    return { response, payload };
  }

  async #login() {
    const session = await this.#fetch("/session");
    if (!session.response.ok || session.payload?.authenticated === undefined) {
      throw failure(
        "The installed Remote Sync version is too old for this; update Remote Sync first",
        409,
      );
    }
    const { response, payload } = await this.#fetch("/login", {
      method: "POST",
      body: { pin: this.pin },
    });
    if (!response.ok) {
      throw failure(
        `Remote Sync did not accept the PIN of this Virtual Remote: ${payload?.error || `HTTP ${response.status}`}`,
        502,
      );
    }
    this.cookie = String(response.headers.get("set-cookie") || "").split(";")[0];
  }

  async request(endpoint, options = {}) {
    if (!this.cookie) await this.#login();
    let result = await this.#fetch(endpoint, options);
    if (result.response.status === 401) {
      this.cookie = null;
      await this.#login();
      result = await this.#fetch(endpoint, options);
    }
    const { response, payload } = result;
    if (!response.ok) {
      throw failure(
        payload?.error || `Remote Sync returned HTTP ${response.status}`,
        response.status,
      );
    }
    return payload;
  }
}
