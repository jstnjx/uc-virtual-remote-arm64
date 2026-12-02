<script setup lang="ts">
import ModalSecondary from "@/components/elements/ModalSecondary.vue";

defineProps<{ name: string; title: string; show: boolean; busy?: boolean }>();
defineEmits<{ (e: "close"): void }>();
</script>

<template>
  <Teleport to="body">
    <ModalSecondary
      :name="name"
      :show="show"
      :closeable="!busy"
      :saving="!!busy"
      :focusable-input="false"
      width="56rem"
      class="scrollable-editor-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @close="$emit('close')"
    >
      <template #header>{{ title }}</template>
      <slot />
      <template v-if="$slots.footer" #footer><slot name="footer" /></template>
    </ModalSecondary>
  </Teleport>
</template>

<style scoped>
.scrollable-editor-modal {
  box-sizing: border-box;
  padding: .75rem;
}
.scrollable-editor-modal :deep(.modal-secondary__container) {
  box-sizing: border-box;
  width: 100% !important;
  max-width: 56rem;
  min-width: 0;
  min-height: 0;
  max-height: calc(100vh - 1.5rem);
  max-height: calc(100dvh - 1.5rem);
  margin: 0;
  padding: clamp(.75rem, 3vw, 1.25rem);
  overflow: hidden;
  position: relative;
}
.scrollable-editor-modal :deep(.modal-secondary__header),
.scrollable-editor-modal :deep(.modal-secondary__footer) {
  flex: 0 0 auto;
  min-width: 0;
}
.scrollable-editor-modal :deep(.modal-secondary__body) {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  max-height: none;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  padding: .125rem .375rem .75rem .125rem;
}
.scrollable-editor-modal :deep(.modal-secondary__footer) {
  flex-wrap: wrap;
  margin: 0;
  gap: .5rem;
  padding-top: .75rem;
  border-top: 1px solid var(--uc-theme-color-20, #7775);
}
@media (max-width: 480px) {
  .scrollable-editor-modal { padding: .375rem; }
  .scrollable-editor-modal :deep(.modal-secondary__container) {
    max-height: calc(100vh - .75rem);
    max-height: calc(100dvh - .75rem);
    gap: .75rem;
  }
}
</style>
