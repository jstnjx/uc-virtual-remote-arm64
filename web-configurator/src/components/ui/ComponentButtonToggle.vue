<script setup lang="ts">
// Toggle widget preview (UC Virtual Remote implementation).
import { computed, onMounted } from "vue";

import type { ActivityUserInterfaceItem } from "@/types/activity";

import { integrationsStore } from "@/stores/integrations";

import { getComponentClasses } from "@/composables/components";
import translatedProperty from "@/composables/translatedProperty";

import SelectedIcon from "@/components/elements/icon/SelectedIcon.vue";

const integrationsStorage = integrationsStore();

const props = defineProps({
  settings: {
    type: Object,
    default: null,
  },
});

const config = computed(() => props.settings?.toggle ?? {});

const label = computed(() => {
  const entity = config.value.entity_id
    ? integrationsStorage.findCachedEntity(config.value.entity_id)
    : undefined;
  return config.value.show_name && entity
    ? translatedProperty(entity.name)
    : (props.settings?.text ?? "");
});

const classes = computed(() => {
  const list = getComponentClasses(
    "toggle",
    props.settings as ActivityUserInterfaceItem,
  );
  // A widget with a width of 1 always shows the label above the switch.
  if (
    config.value.label_position === "top" ||
    Number(props.settings?.size?.width ?? 1) === 1
  ) {
    list.push("ui-component--toggle--top");
  }
  return list;
});

onMounted(() => {
  if (config.value.entity_id) {
    integrationsStorage.getConfiguredToggleEntities(false).catch(console.error);
  }
});
</script>
<template>
  <div :class="classes" :title="label">
    <div v-if="settings?.icon || label" class="ui-component--toggle__header">
      <SelectedIcon
        v-if="settings?.icon"
        :key="settings.icon"
        :icon="settings.icon"
        fallback-icon="uc:power-on"
      />
      <span v-if="label" class="ui-component--toggle__label">{{ label }}</span>
    </div>
    <span class="ui-component--toggle__switch"></span>
  </div>
</template>
