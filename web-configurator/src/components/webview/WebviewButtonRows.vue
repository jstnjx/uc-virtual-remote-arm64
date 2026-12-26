<!--
  What the buttons of the Remote do in a full-screen web page: the global
  settings, or the exceptions of one web view.
-->
<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useTranslation } from "i18next-vue";

import webviewsApi from "@/api/services/webviews";
import type { DropdownItem, SelectOption } from "@/types/ui";
import type {
  WebviewButtonAction,
  WebviewButtonPreset,
  WebviewButtons,
  WebviewButtonsUpdate,
} from "@/types/webview";

import {
  WEBVIEW_FUNCTIONS,
  WEBVIEW_KEYS,
  sameButtonAction,
} from "@/composables/webview";
import { addErrorBottom } from "@/stores/messages";

import DropdownMenu from "@/components/ui/DropdownMenu.vue";
import UCSelect from "@/components/ui/UCSelect.vue";

const props = withDefaults(
  defineProps<{
    title: string;
    description: string;
    /** Actions set here. */
    buttons: WebviewButtons;
    /** Every button of the Remote with the action that applies otherwise. */
    fallback: WebviewButtons;
    /** Name of the setting `fallback` comes from. Empty for the global one. */
    inheritLabel?: string;
  }>(),
  { inheritLabel: "" },
);
const emit = defineEmits<{ change: [buttons: WebviewButtonsUpdate] }>();

const { t } = useTranslation();
const presets = ref<WebviewButtonPreset[]>([]);

const rows = computed(() =>
  Object.entries(props.fallback).map(([button, fallback]) => {
    const own = props.buttons[button];
    const action = own ?? fallback;
    return {
      button,
      action,
      inherited: Boolean(props.inheritLabel) && !own,
      changed: props.inheritLabel
        ? Boolean(own)
        : !sameButtonAction(action, fallback),
    };
  }),
);

function actionOptions(button: string): SelectOption[] {
  return [
    ...(props.inheritLabel
      ? [{ value: "inherit", label: props.inheritLabel }]
      : []),
    { value: "function", label: t("web_view.buttons.action.function") },
    { value: "key", label: t("web_view.buttons.action.key") },
    // The web view must always be possible to leave.
    ...(button === "HOME"
      ? []
      : [{ value: "pass", label: t("web_view.buttons.action.pass") }]),
  ];
}

const valueOptions = computed<Record<string, SelectOption[]>>(() => ({
  function: WEBVIEW_FUNCTIONS.map((value) => ({
    value,
    label: t(`web_view.buttons.function.${value}`),
  })),
  key: WEBVIEW_KEYS.map((value) => ({ value, label: value })),
}));

function option(options: SelectOption[], value: string | undefined) {
  return (
    options.find((item) => item.value === value) ?? {
      value: value ?? "",
      label: value ?? "",
    }
  );
}

function valueOption(action: WebviewButtonAction) {
  return option(
    valueOptions.value[action.action] ?? [],
    action.function ?? action.key,
  );
}

// A new kind of action starts with the usual value of the button.
function initialAction(button: string, kind: string): WebviewButtonAction {
  if (kind === "pass") return { action: "pass" };
  const candidates = [
    props.fallback[button],
    ...presets.value.map((preset) => preset.buttons[button]),
  ];
  const usual = candidates.find((item) => item?.action === kind);
  if (usual) return usual;
  return kind === "key"
    ? { action: "key", key: "Enter" }
    : { action: "function", function: "none" };
}

function selectAction(button: string, kind: SelectOption) {
  emit("change", {
    [button]:
      kind.value === "inherit"
        ? null
        : initialAction(button, String(kind.value)),
  });
}

function selectValue(button: string, kind: string, value: SelectOption) {
  emit("change", {
    [button]: { action: kind, [kind]: value.value } as WebviewButtonAction,
  });
}

const menu = computed<DropdownItem[]>(() => [
  ...presets.value.map(({ id }) => ({
    value: id,
    label: t(`web_view.buttons.preset.${id}`, id),
  })),
  {
    value: "reset",
    label: t("ui.reset_all"),
    disabled: !rows.value.some((row) => row.changed),
  },
]);

function selectMenu(item: DropdownItem) {
  const preset = presets.value.find(({ id }) => id === item.value);
  emit("change", preset ? preset.buttons : null);
}

onMounted(async () => {
  try {
    presets.value = await webviewsApi.getButtonPresets();
  } catch (e) {
    addErrorBottom(e);
  }
});
</script>
<template>
  <div class="webview-buttons">
    <div class="webview-buttons__row webview-buttons__row--header">
      <div class="webview-buttons__text">
        <span class="webview-buttons__title">{{ title }}</span>
        <span class="webview-buttons__description">{{ description }}</span>
      </div>
      <DropdownMenu
        :list-data="menu"
        :on-right="true"
        icon="fa-light fa-sliders"
        @item-click="selectMenu"
      />
    </div>
    <div
      v-for="row in rows"
      :key="row.button"
      class="webview-buttons__row"
      :data-button="row.button"
    >
      <span class="webview-buttons__title">{{
        $t(`web_view.buttons.name.${row.button}`, row.button)
      }}</span>
      <div class="webview-buttons__fields">
        <UCSelect
          :model-value="
            option(
              actionOptions(row.button),
              row.inherited ? 'inherit' : row.action.action,
            )
          "
          :options="actionOptions(row.button)"
          :dynamic-position="true"
          @select="(value: SelectOption) => selectAction(row.button, value)"
        />
        <UCSelect
          v-if="row.action.action !== 'pass'"
          :key="row.action.action"
          :model-value="valueOption(row.action)"
          :options="valueOptions[row.action.action]"
          :searchable="row.action.action === 'key'"
          :disabled="row.inherited"
          :dynamic-position="true"
          @select="
            (value: SelectOption) =>
              selectValue(row.button, row.action.action, value)
          "
        />
        <span v-else class="webview-buttons__pass">{{
          row.inherited ? $t("web_view.buttons.action.pass") : ""
        }}</span>
        <button
          type="button"
          class="button button--secondary button--icon"
          :title="$t('ui.reset')"
          :disabled="!row.changed"
          @click="emit('change', { [row.button]: null })"
        >
          <i class="fa-light fa-arrow-rotate-left"></i>
        </button>
        <p v-if="row.button === 'HOME'" class="webview-buttons__note">
          {{ $t("web_view.buttons.home_note") }}
        </p>
      </div>
    </div>
  </div>
</template>
<style lang="scss" scoped>
@use "@/assets/base/mixins";
@use "@/assets/vars/variables";

.webview-buttons {
  width: 100%;

  &__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1.25rem;
    padding: 1.25rem 0;
    border-bottom: 1px solid var(--uc-theme-color-30);

    &--header {
      padding-top: 0;
    }

    &:last-child {
      border-bottom: 0;
    }

    @media screen and (max-width: variables.$bp-tablet) {
      &:not(.webview-buttons__row--header) {
        flex-direction: column;
        align-items: stretch;
        gap: 0.625rem;
      }
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  &__title {
    @include mixins.body-large;
    color: var(--uc-text-text-primary);
  }

  &__description,
  &__note {
    @include mixins.body-extrasmall;
    max-width: 25rem;
    color: var(--uc-text-text-secondary);
  }

  &__note {
    grid-column: 1 / -1;
    max-width: none;
  }

  &__fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
    align-items: center;
    gap: 0.625rem;
    width: 100%;
    max-width: 33.5rem;

    .v-select {
      min-width: 0;
      width: 100%;
    }
  }

  &__pass {
    @include mixins.body-extrasmall;
    padding-left: 1.25rem;
    color: var(--uc-text-text-secondary);
  }
}

.webview-buttons :deep(.vs--disabled) {
  opacity: 0.5;
}

.webview-buttons :deep(.vs__dropdown-toggle) {
  background: transparent;
  border: 1px solid var(--uc-buttons-tertiary-button-tertiary-bg);
}
</style>
