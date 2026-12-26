<!-- Cookies set before the page of a web view is loaded. -->
<script setup lang="ts">
import { computed, reactive } from "vue";

import type { WebviewCookie } from "@/types/webview";

import UCInput from "@/components/ui/UCInput.vue";

const props = defineProps<{ cookies: WebviewCookie[] }>();
const emit = defineEmits<{ change: [cookies: WebviewCookie[]] }>();

const MAX_COOKIES = 20;
const draft = reactive({ name: "", value: "", domain: "", path: "" });

const nameValid = computed(() =>
  /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(draft.name.trim()),
);

function identity(cookie: WebviewCookie) {
  return JSON.stringify([cookie.name, cookie.domain || "", cookie.path || "/"]);
}

// Without a value, the server keeps the stored one of the same cookie.
function stored(cookie: WebviewCookie): WebviewCookie {
  const { has_value: _hasValue, ...rest } = cookie;
  return rest;
}

function add() {
  const cookie: WebviewCookie = {
    name: draft.name.trim(),
    value: draft.value.trim(),
    ...(draft.domain.trim() && { domain: draft.domain.trim() }),
    ...(draft.path.trim() && { path: draft.path.trim() }),
  };
  emit("change", [
    ...props.cookies
      .filter((item) => identity(item) !== identity(cookie))
      .map(stored),
    cookie,
  ]);
  Object.assign(draft, { name: "", value: "", domain: "", path: "" });
}

function remove(cookie: WebviewCookie) {
  emit("change", props.cookies.filter((item) => item !== cookie).map(stored));
}
</script>
<template>
  <div class="webview-cookies">
    <div
      v-for="cookie in cookies"
      :key="identity(cookie)"
      class="webview-cookies__item"
    >
      <div>
        <span>{{ cookie.name }}</span>
        <small
          >{{ cookie.domain || $t("web_view.cookies.page_host") }} ·
          {{ cookie.path || "/" }}</small
        >
      </div>
      <button
        type="button"
        class="button button--secondary button--icon button--icon--small"
        :title="$t('ui.remove')"
        @click="remove(cookie)"
      >
        <i class="fa-light fa-trash"></i>
      </button>
    </div>
    <form
      v-if="cookies.length < MAX_COOKIES"
      class="webview-cookies__form"
      @submit.prevent="add"
    >
      <UCInput
        v-model="draft.name"
        :full-w="true"
        :label="$t('form.name')"
        :invalid="draft.name !== '' && !nameValid"
      />
      <UCInput
        v-model="draft.value"
        type="password"
        :full-w="true"
        :label="$t('web_view.cookies.value')"
      />
      <UCInput
        v-model="draft.domain"
        :full-w="true"
        :label="$t('web_view.cookies.domain')"
      />
      <UCInput
        v-model="draft.path"
        :full-w="true"
        :label="$t('web_view.cookies.path')"
      />
      <button
        type="submit"
        class="button button--secondary"
        :disabled="!nameValid || !draft.value.trim()"
      >
        {{ $t("web_view.cookies.add") }}
      </button>
    </form>
  </div>
</template>
<style lang="scss" scoped>
@use "@/assets/base/mixins";

.webview-cookies {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;

  &__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--uc-theme-color-40);
    border-radius: 0.5rem;

    div {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    small {
      @include mixins.body-extrasmall;
      color: var(--uc-text-text-secondary);
    }
  }

  &__form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.625rem;

    .button {
      justify-self: start;
      align-self: center;
    }
  }
}
</style>
