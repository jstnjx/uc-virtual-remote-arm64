<script setup lang="ts">
// Color wheel widget preview (UC Virtual Remote implementation).
import { computed, onMounted } from "vue";

import type { ActivityUserInterfaceItem } from "@/types/activity";

import { integrationsStore } from "@/stores/integrations";

import { getComponentClasses } from "@/composables/components";
import translatedProperty from "@/composables/translatedProperty";

const integrationsStorage = integrationsStore();

const props = defineProps({
  settings: {
    type: Object,
    default: null,
  },
});

const config = computed(() => props.settings?.color_wheel ?? {});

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
    "color-wheel",
    props.settings as ActivityUserInterfaceItem,
  );
  if (config.value.label_position === "bottom") {
    list.push("ui-component--color-wheel--bottom");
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
    <span v-if="label" class="ui-component--color-wheel__label">{{
      label
    }}</span>
    <div class="ui-component--color-wheel__area">
      <span class="ui-component--color-wheel__disc"></span>
    </div>
  </div>
</template>
