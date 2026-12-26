<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { useTranslation } from "i18next-vue";
import { useRouter } from "vue-router";

import webviewsApi from "@/api/services/webviews";
import type { TabItem } from "@/types/ui";
import type {
  Webview,
  WebviewButtonsUpdate,
  WebviewSettings,
  WebviewUpdate,
} from "@/types/webview";

import { onWebviewEvent, webviewError } from "@/composables/webview";
import { addErrorBottom } from "@/stores/messages";

import TabMenu from "@/components/ui/TabMenu.vue";
import EditWebviewSettings from "@/components/webview/EditWebviewSettings.vue";
import WebviewButtonRows from "@/components/webview/WebviewButtonRows.vue";

const props = defineProps<{ entity_id: string }>();

const { t } = useTranslation();
const router = useRouter();
const page = useTemplateRef<HTMLDivElement>("page");
const webview = ref<Webview | null>(null);
const settings = ref<WebviewSettings | null>(null);

const tabItems = computed<TabItem[]>(() => [
  { value: "settings", icon: "fa-light fa-gear", label: t("tab.settings") },
  {
    value: "button-mapping",
    icon: "fa-light fa-border-all",
    label: t("tab.button_mapping"),
  },
]);
const activeTab = ref<TabItem>(tabItems.value[0]);

const editable = computed(() => webview.value?.options.editable !== false);
const ownButtons = computed(
  () =>
    (editable.value
      ? webview.value?.options.buttons
      : webview.value?.options.user?.buttons) ?? {},
);
/** An integration can set buttons itself, between the user and the settings. */
const fallbackButtons = computed(() => ({
  ...settings.value?.buttons,
  ...(editable.value ? {} : webview.value?.options.buttons),
}));

// Saves run one after the other, so a slow answer never shows older values.
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;

function save(change: WebviewUpdate): Promise<boolean> {
  const id = props.entity_id;
  pending += 1;
  const result = queue.then(async () => {
    try {
      const value = await webviewsApi.update(id, change);
      if (id === props.entity_id) webview.value = value;
      return true;
    } catch (e) {
      addErrorBottom(webviewError(e), null, page.value ?? undefined);
      return false;
    } finally {
      pending -= 1;
    }
  });
  queue = result;
  return result;
}

function saveButtons(buttons: WebviewButtonsUpdate) {
  save({ options: editable.value ? { buttons } : { user: { buttons } } });
}

async function load() {
  const id = props.entity_id;
  try {
    const [value, global] = await Promise.all([
      webviewsApi.get(id),
      webviewsApi.getSettings(),
    ]);
    if (id !== props.entity_id) return;
    webview.value = value;
    settings.value = global;
  } catch (e) {
    addErrorBottom(webviewError(e));
  }
}

onWebviewEvent((event) => {
  if (event.entityId !== props.entity_id) return;
  if (event.eventType === "delete") {
    router.push({ name: "entities", query: { category: "webview" } });
  } else if (!pending) {
    load();
  }
});

watch(
  () => props.entity_id,
  () => {
    webview.value = null;
    load();
  },
);
onMounted(load);
</script>
<template>
  <div ref="page" class="page-edit-remote">
    <div class="page-edit-remote__navbar">
      <TabMenu
        :list-data="tabItems"
        :active-tab="activeTab"
        @item-click="(item: TabItem) => (activeTab = item)"
      />
    </div>
    <div class="page-edit-remote__main">
      <div v-if="webview && settings" class="page-edit-remote__tabs">
        <div
          v-show="activeTab.value === 'settings'"
          class="page-edit-remote__tab"
        >
          <EditWebviewSettings
            :key="webview.entity_id"
            :webview="webview"
            :allows-invalid-certificates="settings.allow_invalid_certificates"
            :save="save"
          />
        </div>
        <div
          v-show="activeTab.value === 'button-mapping'"
          class="page-edit-remote__tab webview-button-mapping"
        >
          <WebviewButtonRows
            :title="$t('web_view.buttons.title')"
            :description="$t('web_view.buttons.description_entity')"
            :buttons="ownButtons"
            :fallback="fallbackButtons"
            :inherit-label="$t('web_view.buttons.action.inherit')"
            @change="saveButtons"
          />
        </div>
      </div>
    </div>
  </div>
</template>
<style lang="scss" scoped>
.webview-button-mapping {
  overflow-x: hidden;
  overflow-y: auto;
  padding: 1.875rem 1.25rem;

  .webview-buttons {
    max-width: 50rem;
    margin: 0 auto;
  }
}
</style>
