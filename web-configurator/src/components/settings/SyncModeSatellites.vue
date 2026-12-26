<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type {
  SyncDiscoveredRemote,
  SyncProvisioning,
  SyncSatellite,
} from "@/types/syncMode";

const props = defineProps<{
  satellites: SyncSatellite[];
  provisioning: SyncProvisioning | null;
  discovered: SyncDiscoveredRemote[] | null;
  primaryVersion: string | null;
  enabled: boolean;
  busy: boolean;
  command: string | null;
}>();
const emit = defineEmits<{
  add: [satellite: Record<string, string>];
  discover: [];
  action: [peerId: string, action: string];
}>();

const form = reactive({ address: "", pin: "", name: "", token: "" });
const useToken = ref(false);
const adding = computed(() => props.command === "pair-satellite");
const complete = computed(
  () => form.address.trim() && (useToken.value ? form.token : form.pin).trim(),
);

function peerId(satellite: SyncSatellite) {
  return String(satellite.peer_id || satellite.id || "");
}

function stateLabel(satellite: SyncSatellite) {
  if (satellite.enabled === false) return "Paused";
  if (satellite.updating) return "Updating…";
  if (satellite.link?.connected) return "Connected";
  return satellite.online ? "Online" : "Standby or offline";
}

function details(satellite: SyncSatellite) {
  return [
    satellite.version ? `Remote Sync ${satellite.version}` : null,
    satellite.last_sync_at
      ? `Last sync ${new Date(satellite.last_sync_at).toLocaleString()}`
      : "Not synchronized yet",
    satellite.url,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Only Remotes added by PIN gave the Primary the key an update needs.
function canUpdate(satellite: SyncSatellite) {
  return Boolean(
    satellite.managed &&
    satellite.version &&
    props.primaryVersion &&
    satellite.version !== props.primaryVersion,
  );
}

function confirmAction(satellite: SyncSatellite, action: string) {
  const name = satellite.name || peerId(satellite);
  const question: Record<string, string> = {
    remove: `Remove ${name}? Everything this Primary synchronized to it is deleted from that Remote.`,
    unpair: `Unpair ${name}? The synchronized configuration stays on that Remote.`,
  };
  if (question[action] && !window.confirm(question[action])) return;
  emit("action", peerId(satellite), action);
}

function add() {
  emit("add", {
    address: form.address.trim(),
    name: form.name.trim(),
    ...(useToken.value
      ? { token: form.token.trim() }
      : { pin: form.pin.trim() }),
  });
}

function select(remote: SyncDiscoveredRemote) {
  form.address = remote.address || remote.url || "";
  form.name = remote.name || "";
}

watch(adding, (now) => {
  if (now) return;
  // Never keep the PIN in the page, and start over after a success.
  form.pin = "";
  form.token = "";
  if (props.provisioning?.state !== "done") return;
  form.address = "";
  form.name = "";
});
</script>

<template>
  <section class="sync-card">
    <h2>Satellite remotes</h2>
    <p>Physical remotes paired with this Primary appear here.</p>
    <div v-if="!satellites.length" class="sync-empty">
      No remotes paired yet. Add one below to get started.
    </div>
    <div v-else class="satellites">
      <div
        v-for="satellite in satellites"
        :key="peerId(satellite)"
        class="satellite"
      >
        <div class="satellite-info">
          <strong>{{ satellite.name || peerId(satellite) }}</strong>
          <span
            class="satellite-state"
            :class="{ active: satellite.link?.connected || satellite.online }"
            >{{ stateLabel(satellite) }}</span
          >
          <small>{{ details(satellite) }}</small>
          <small v-if="satellite.last_error" class="satellite-error">{{
            satellite.last_error
          }}</small>
          <small v-else-if="satellite.last_sync_result">{{
            satellite.last_sync_result
          }}</small>
        </div>
        <div class="satellite-actions">
          <button
            v-if="canUpdate(satellite)"
            class="button button--primary"
            :disabled="busy"
            @click="emit('action', peerId(satellite), 'update')"
          >
            Update to {{ primaryVersion }}
          </button>
          <button
            class="button button--secondary"
            :disabled="busy || satellite.enabled === false"
            @click="emit('action', peerId(satellite), 'sync')"
          >
            Sync now
          </button>
          <button
            class="button button--secondary"
            :disabled="busy || satellite.enabled === false"
            @click="emit('action', peerId(satellite), 'preview')"
          >
            Preview
          </button>
          <button
            class="button button--secondary"
            :disabled="busy"
            @click="
              emit(
                'action',
                peerId(satellite),
                satellite.enabled === false ? 'enable' : 'disable',
              )
            "
          >
            {{ satellite.enabled === false ? "Resume" : "Pause" }}
          </button>
          <details class="satellite-more">
            <summary>More</summary>
            <div>
              <button
                class="button button--secondary"
                :disabled="busy"
                @click="emit('action', peerId(satellite), 'rediscover')"
              >
                Find address again
              </button>
              <button
                class="button button--secondary"
                :disabled="busy"
                @click="emit('action', peerId(satellite), 'rotate')"
              >
                Renew credentials
              </button>
              <button
                class="button button--secondary"
                :disabled="busy"
                @click="confirmAction(satellite, 'unpair')"
              >
                Unpair
              </button>
              <button
                class="button button--secondary"
                :disabled="busy"
                @click="confirmAction(satellite, 'remove')"
              >
                Remove
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>

    <form class="add-remote" @submit.prevent="add">
      <h3>Add a Remote</h3>
      <p v-if="!enabled">Turn on Sync Mode first.</p>
      <template v-else>
        <p v-if="useToken">
          For a Satellite running Remote Sync 0.8 or older. Enter its address
          and the pairing token it displays.
        </p>
        <p v-else>
          Enter the address and Web Configurator PIN of the physical Remote.
          Remote Sync is installed or updated on it, set up and paired. The PIN
          is used once and not stored.
        </p>
        <div v-if="discovered?.length" class="discovered">
          <button
            v-for="remote in discovered"
            :key="remote.identifier"
            type="button"
            class="button button--secondary"
            @click="select(remote)"
          >
            {{ remote.name || remote.address }}
          </button>
        </div>
        <div class="add-grid">
          <label
            ><span>Remote address</span
            ><input
              v-model="form.address"
              type="text"
              placeholder="192.168.1.50"
              autocomplete="off"
              :disabled="adding"
          /></label>
          <label v-if="useToken"
            ><span>Pairing token</span
            ><input
              v-model="form.token"
              type="password"
              autocomplete="off"
              :disabled="adding"
          /></label>
          <label v-else
            ><span>Web Configurator PIN</span
            ><input
              v-model="form.pin"
              type="password"
              inputmode="numeric"
              autocomplete="off"
              :disabled="adding"
          /></label>
          <label
            ><span>Name (optional)</span
            ><input
              v-model="form.name"
              type="text"
              placeholder="Living Room Remote"
              autocomplete="off"
              :disabled="adding"
          /></label>
        </div>
        <div class="add-actions">
          <button
            class="button button--primary"
            type="submit"
            :disabled="busy || !complete"
          >
            {{ adding ? "Adding…" : "Add Remote" }}
          </button>
          <button
            class="button button--secondary"
            type="button"
            :disabled="busy"
            @click="emit('discover')"
          >
            {{ command === "discover" ? "Searching…" : "Search network" }}
          </button>
          <button
            class="button button--secondary"
            type="button"
            :disabled="busy"
            @click="useToken = !useToken"
          >
            {{ useToken ? "Use PIN" : "Use pairing token" }}
          </button>
        </div>
        <div
          v-if="provisioning && provisioning.state !== 'done'"
          class="add-progress"
          aria-live="polite"
        >
          <strong>{{
            provisioning.state === "error"
              ? `Adding ${provisioning.address} failed`
              : `Adding ${provisioning.address}`
          }}</strong>
          <small v-for="(step, index) in provisioning.steps" :key="index">{{
            step
          }}</small>
          <small v-if="provisioning.error" class="satellite-error">{{
            provisioning.error
          }}</small>
        </div>
      </template>
    </form>
  </section>
</template>

<style scoped>
.sync-card {
  padding: 22px;
  border: 1px solid var(--color-border, rgba(255, 255, 255, 0.12));
  border-radius: 14px;
  background: var(--color-background-elevated, rgba(255, 255, 255, 0.025));
}
.sync-card h2,
.sync-card h3 {
  margin: 0 0 8px;
}
.sync-card p {
  margin: 3px 0 0;
  line-height: 1.5;
  opacity: 0.72;
}
.sync-empty {
  margin-top: 16px;
  padding: 16px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.035);
  opacity: 0.72;
}
.satellites {
  display: grid;
  gap: 10px;
  margin-top: 16px;
}
.satellite {
  display: grid;
  gap: 12px;
  padding: 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
}
.satellite-info {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 3px 14px;
}
.satellite-info small {
  grid-column: 1/-1;
  font-size: 12px;
  line-height: 1.45;
  opacity: 0.68;
  overflow-wrap: anywhere;
}
.satellite-state {
  font-size: 13px;
  opacity: 0.7;
}
.satellite-state.active {
  opacity: 1;
}
.satellite-info .satellite-error,
.add-progress .satellite-error {
  color: #ff9b9b;
  opacity: 1;
}
.satellite-actions,
.add-actions,
.discovered,
.satellite-more > div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.satellite-more[open] {
  flex-basis: 100%;
}
.satellite-more summary {
  padding: 10px 4px;
  cursor: pointer;
  font-size: 14px;
}
.satellite-more > div {
  margin-top: 6px;
}
.add-remote {
  margin-top: 22px;
  padding-top: 20px;
  border-top: 1px solid var(--color-border, rgba(255, 255, 255, 0.09));
}
.add-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}
.add-grid label {
  display: grid;
  gap: 7px;
  font-size: 13px;
}
.add-grid input {
  width: 100%;
  min-height: 42px;
  padding: 8px 11px;
  color: inherit;
  border: 1px solid var(--color-border, rgba(255, 255, 255, 0.15));
  border-radius: 9px;
  background: var(--color-background, rgba(0, 0, 0, 0.18));
}
.discovered {
  margin-top: 14px;
}
.add-progress {
  display: grid;
  gap: 4px;
  margin-top: 16px;
  padding: 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.035);
}
.add-progress small {
  font-size: 12px;
  line-height: 1.5;
  opacity: 0.75;
  overflow-wrap: anywhere;
}
@media (max-width: 800px) {
  .add-grid {
    grid-template-columns: 1fr;
  }
}
</style>
