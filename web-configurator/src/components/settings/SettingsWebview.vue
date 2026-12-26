<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from "vue";
import { useTranslation } from "i18next-vue";

import webviewsApi from "@/api/services/webviews";
import type { SelectOption } from "@/types/ui";
import type { WebviewSettings, WebviewSettingsUpdate } from "@/types/webview";

import { webviewError } from "@/composables/webview";
import { addErrorBottom } from "@/stores/messages";

import SettingsOptionButton from "@/components/settings/SettingsOptionButton.vue";
import UCToggle from "@/components/ui/UCToggle.vue";
import WebviewButtonRows from "@/components/webview/WebviewButtonRows.vue";

const { t } = useTranslation();
const section = useTemplateRef<HTMLDivElement>("section");
const settings = ref<WebviewSettings | null>(null);
const defaults = ref<WebviewSettings | null>(null);

const colorSchemes = computed<SelectOption[]>(() =>
  ["dark", "light"].map((value) => ({
    value,
    label: t(`web_view.settings.color_scheme.${value}`),
  })),
);
const websiteData = computed<SelectOption[]>(() =>
  ["keep", "clear_cache_on_close", "clear_all_on_close"].map((value) => ({
    value,
    label: t(`web_view.settings.website_data.${value}`),
  })),
);

function selected(options: SelectOption[], value: string) {
  return options.find((option) => option.value === value) ?? options[0];
}

async function save(change: WebviewSettingsUpdate) {
  try {
    settings.value = await webviewsApi.updateSettings(change);
  } catch (e) {
    addErrorBottom(webviewError(e), null, section.value ?? undefined);
    // Show what is stored, not the refused value.
    if (settings.value) settings.value = { ...settings.value };
  }
}

onMounted(async () => {
  try {
    [defaults.value, settings.value] = await Promise.all([
      webviewsApi.getSettings(true),
      webviewsApi.getSettings(),
    ]);
  } catch (e) {
    addErrorBottom(e);
  }
});
</script>
<template>
  <div
    ref="section"
    class="page-settings-section page-settings-section--localization"
  >
    <h1 class="page-settings-section__title">{{ $t("page.web_view") }}</h1>
    <div v-if="settings && defaults" class="page-settings-section__main">
      <SettingsOptionButton
        :select="true"
        :active-option-item="selected(colorSchemes, settings.color_scheme)"
        :select-items="colorSchemes"
        :select-update="
          (option: SelectOption) =>
            save({
              color_scheme: option.value as WebviewSettings['color_scheme'],
            })
        "
        :label="$t('web_view.settings.color_scheme.label')"
        :description="$t('web_view.settings.color_scheme.description')"
        select-small-screen-position="right"
      />
      <SettingsOptionButton
        :select="true"
        :active-option-item="selected(websiteData, settings.website_data)"
        :select-items="websiteData"
        :select-update="
          (option: SelectOption) =>
            save({
              website_data: option.value as WebviewSettings['website_data'],
            })
        "
        :label="$t('web_view.settings.website_data.label')"
        :description="$t('web_view.settings.website_data.description')"
        select-small-screen-position="right"
      />
      <UCToggle
        :model-value="settings.allow_invalid_certificates"
        :label="$t('web_view.settings.allow_invalid_certificates.label')"
        :description="
          $t('web_view.settings.allow_invalid_certificates.description')
        "
        :full-w="true"
        :settings="true"
        @update:model-value="
          (value: boolean) => save({ allow_invalid_certificates: value })
        "
      />
      <WebviewButtonRows
        :title="$t('web_view.buttons.title')"
        :description="$t('web_view.buttons.description_global')"
        :buttons="settings.buttons"
        :fallback="defaults.buttons"
        @change="(buttons) => save({ buttons })"
      />
    </div>
  </div>
</template>
