<!-- Number field with step buttons. Saves on blur, Enter and each step. -->
<script setup lang="ts">
import { ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    value: number;
    label: string;
    min: number;
    max: number;
    step: number;
    /** Text for 0, which is then allowed below `min`: the function is off. */
    offLabel?: string;
  }>(),
  { offLabel: "" },
);
const emit = defineEmits<{ change: [value: number] }>();

const text = ref("");

function show() {
  text.value = props.offLabel && props.value === 0 ? "" : String(props.value);
}
watch(() => props.value, show, { immediate: true });

function change(value: number) {
  const next =
    props.offLabel && value < props.min
      ? 0
      : Math.min(props.max, Math.max(props.min, Math.round(value)));
  if (next !== props.value) emit("change", next);
  else show();
}

function submit() {
  const value = text.value.trim();
  if (value === "" && props.offLabel) change(0);
  else if (value === "" || !Number.isFinite(Number(value))) show();
  // A typed value below the minimum is a mistake, only 0 means off.
  else if (Number(value) > 0) change(Math.max(props.min, Number(value)));
  else change(0);
}
function stepUp() {
  change(props.value === 0 ? props.min : props.value + props.step);
}
</script>
<template>
  <div class="webview-number">
    <button
      type="button"
      class="button button--tertiary button--icon button--icon--small"
      :disabled="offLabel ? value === 0 : value <= min"
      :aria-label="`${label} −`"
      @click="change(value - step)"
    >
      <i class="fa-light fa-minus"></i>
    </button>
    <input
      v-model="text"
      type="text"
      inputmode="numeric"
      :placeholder="offLabel"
      :aria-label="label"
      @blur="submit"
      @keyup.enter="submit"
    />
    <button
      type="button"
      class="button button--tertiary button--icon button--icon--small"
      :disabled="value >= max"
      :aria-label="`${label} +`"
      @click="stepUp"
    >
      <i class="fa-light fa-plus"></i>
    </button>
  </div>
</template>
<style lang="scss" scoped>
.webview-number {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex-shrink: 0;

  input {
    width: 4rem;
    height: 2.25rem;
    border: 1px solid var(--uc-theme-color-40);
    border-radius: 0.5rem;
    background: transparent;
    color: var(--uc-text-text-primary);
    font: inherit;
    text-align: center;

    &:focus {
      border-color: var(--uc-foreground);
      outline: 0;
    }

    &::placeholder {
      color: var(--uc-text-text-tertiary);
    }
  }
}
</style>
