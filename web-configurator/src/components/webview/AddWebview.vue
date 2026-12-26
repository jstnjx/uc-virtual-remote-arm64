<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import webviewsApi from "@/api/services/webviews";
import { getCurrentLocale } from "@/composables/translatedProperty";
import {
  completeWebviewUrl,
  parseWebviewUrl,
  webviewError,
} from "@/composables/webview";
import { addErrorBottom } from "@/stores/messages";

import ScrollableEditorModal from "@/components/ui/ScrollableEditorModal.vue";
import UCInput from "@/components/ui/UCInput.vue";

const router = useRouter();
const show = ref(false);
const busy = ref(false);
const name = ref("");
const url = ref("");

const parsedUrl = computed(() =>
  parseWebviewUrl(completeWebviewUrl(url.value)),
);

function open() {
  name.value = "";
  url.value = "";
  show.value = true;
}
defineExpose({ open });

async function create() {
  if (busy.value || !parsedUrl.value || !name.value.trim()) return;
  busy.value = true;
  try {
    const { entity_id } = await webviewsApi.create({
      name: { [getCurrentLocale()]: name.value.trim() },
      options: { url: completeWebviewUrl(url.value) },
    });
    show.value = false;
    router.push({ name: "webview", params: { entity_id } });
  } catch (e) {
    addErrorBottom(webviewError(e));
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <ScrollableEditorModal
    name="add-webview"
    :show="show"
    :busy="busy"
    :title="$t('web_view.add')"
    @close="show = false"
  >
    <form id="add-webview-form" class="add-webview" @submit.prevent="create">
      <UCInput
        v-model="name"
        :full-w="true"
        :focus="true"
        :label="$t('form.name')"
      />
      <UCInput
        v-model="url"
        :full-w="true"
        label="URL"
        :invalid="url !== '' && !parsedUrl"
      />
      <p v-if="url !== '' && !parsedUrl" role="alert">
        {{ $t("web_view.url.invalid") }}
      </p>
      <p v-else>{{ $t("web_view.add_description") }}</p>
    </form>
    <template #footer>
      <button
        type="submit"
        form="add-webview-form"
        class="button button--primary"
        :disabled="busy || !name.trim() || !parsedUrl"
      >
        {{ $t("ui.create") }}
      </button>
    </template>
  </ScrollableEditorModal>
</template>
<style lang="scss" scoped>
@use "@/assets/base/mixins";

.add-webview {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-top: 0.625rem;

  p {
    @include mixins.body-extrasmall;
    color: var(--uc-text-text-secondary);
  }
}
</style>
