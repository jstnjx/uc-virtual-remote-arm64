<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";

import webviewsApi from "@/api/services/webviews";
import type { Headers, PaginationMeta } from "@/types/rest";
import type { Webview, WebviewKind } from "@/types/webview";

import {
  getPaginationLimit,
  paginationCount,
  savePaginationLimit,
} from "@/composables/listing";
import { onWebviewEvent, webviewError } from "@/composables/webview";
import { integrationsStore } from "@/stores/integrations";
import { addErrorBottom } from "@/stores/messages";

import AppDialog from "@/components/elements/AppDialog.vue";
import BaseEntityListItem from "@/components/elements/entity/BaseEntityListItem.vue";
import ListPaging from "@/components/ui/ListPaging.vue";

const props = defineProps<{
  searchText: string;
  kind: WebviewKind | null;
  order: "asc" | "desc";
}>();
const emit = defineEmits<{ selected: [any: boolean] }>();

const integrations = integrationsStore();
const { instances } = storeToRefs(integrations);
const dialogDelete =
  useTemplateRef<InstanceType<typeof AppDialog>>("dialogDelete");

const items = ref<Webview[]>([]);
const loaded = ref(false);
const selection = ref(new Set<string>());
const paging = ref<PaginationMeta>({
  page: 1,
  limit: getPaginationLimit(),
  count: 0,
});
const filtered = computed(() => Boolean(props.searchText || props.kind));

let request = 0;
async function load() {
  const current = ++request;
  const { page, limit } = paging.value;
  try {
    const { data, headers } = await webviewsApi.getPage(
      {
        order: props.order,
        q: props.searchText,
        ...(props.kind && { kind: props.kind }),
      },
      page,
      limit,
    );
    if (current !== request) return;
    if (!data.length && page > 1) {
      paging.value.page = page - 1;
      await load();
      return;
    }
    items.value = data;
    paging.value.count = paginationCount(headers as Headers);
    loaded.value = true;
  } catch (e) {
    addErrorBottom(webviewError(e));
  }
}

function toggle(id: string) {
  const next = new Set(selection.value);
  if (!next.delete(id)) next.add(id);
  selection.value = next;
}

async function deleteSelected() {
  for (const id of selection.value) {
    try {
      await webviewsApi.delete(id);
    } catch (e) {
      addErrorBottom(webviewError(e));
    }
  }
  selection.value = new Set();
  await load();
}
defineExpose({ startDelete: () => dialogDelete.value?.open() });

watch(selection, (value) => emit("selected", value.size > 0));
watch(
  () => [props.searchText, props.kind, props.order],
  () => {
    paging.value.page = 1;
    selection.value = new Set();
    load();
  },
);

function changePage(page: number) {
  paging.value.page = page;
  load();
}
function changePerPage(limit: number) {
  savePaginationLimit(limit);
  paging.value = { ...paging.value, page: 1, limit };
  load();
}

// Several web views can change at once, e.g. when an integration connects.
let timer: ReturnType<typeof setTimeout> | undefined;
onWebviewEvent(() => {
  clearTimeout(timer);
  timer = setTimeout(load, 300);
});

onMounted(async () => {
  load();
  try {
    await integrations.getInstances();
  } catch (e) {
    addErrorBottom(e);
  }
});
</script>
<template>
  <div class="base-entity-list base-entity-list--compact-items">
    <div v-overflow-indicator class="base-entity-list__body-wrapper">
      <div
        v-if="items.length"
        class="base-entity-list__body base-entity-list__body--not-full"
      >
        <BaseEntityListItem
          v-for="item in items"
          :key="item.entity_id"
          :list-item="item"
          :instances="instances"
          :compact="true"
        >
          <template #checkbox>
            <div
              class="form-item form-item--checkbox-tick entity-item__checkbox-tick"
            >
              <input
                :id="`${item.entity_id}-checkbox-tick`"
                type="checkbox"
                :checked="selection.has(item.entity_id)"
              />
              <label class="toggle" :for="`${item.entity_id}-checkbox-tick`" />
              <button
                class="button--toggle-tick"
                @click.stop="toggle(item.entity_id)"
              ></button>
            </div>
          </template>
        </BaseEntityListItem>
      </div>
      <p v-else-if="loaded" class="ent-list__description">
        {{ filtered ? $t("ui.nothing_was_found") : $t("web_view.empty") }}
      </p>
    </div>
    <div class="base-entity-list__footer">
      <ListPaging
        v-if="items.length"
        :pagination="paging"
        :length="items.length"
        @change-page="changePage"
        @change-per-page="changePerPage"
      />
    </div>
    <AppDialog
      ref="dialogDelete"
      :title="
        selection.size > 1
          ? $t('entity.delete_entities.title')
          : $t('entity.delete_entity.title')
      "
      :text="
        selection.size > 1
          ? $t('entity.delete_entities.question')
          : $t('entity.delete_entity.question')
      "
      :submit-text="$t('ui.delete')"
      :cancel-text="$t('ui.cancel')"
      @submit="deleteSelected"
    />
  </div>
</template>
