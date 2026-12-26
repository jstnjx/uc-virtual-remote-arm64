<!-- Settings of one web view. Every change is saved right away. -->
<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from "vue";
import { useTranslation } from "i18next-vue";
import { useRouter } from "vue-router";

import webviewsApi from "@/api/services/webviews";
import type { ChangeCallbackParams } from "@/types/config";
import type {
  ColorPickerValue,
  SelectOption,
  TranslatableValue,
} from "@/types/ui";
import type {
  Webview,
  WebviewAuth,
  WebviewAuthType,
  WebviewCookie,
  WebviewUpdate,
  WebviewUserOptions,
} from "@/types/webview";

import { useDataHelper } from "@/composables/dataHelper";
import {
  getCurrentLocale,
  getValueByLang,
} from "@/composables/translatedProperty";
import {
  DEFAULT_BACKGROUND_COLOR,
  DEFAULT_WEBVIEW_ICON,
  completeWebviewUrl,
  hexToRgb,
  parseWebviewUrl,
  rgbToHex,
  webviewError,
} from "@/composables/webview";
import { addErrorBottom } from "@/stores/messages";

import AppDialog from "@/components/elements/AppDialog.vue";
import IconSelect from "@/components/elements/icon/IconSelect.vue";
import SettingsOptionButton from "@/components/settings/SettingsOptionButton.vue";
import ColorPicker from "@/components/ui/ColorPicker.vue";
import UCInput from "@/components/ui/UCInput.vue";
import UCSelect from "@/components/ui/UCSelect.vue";
import UCToggle from "@/components/ui/UCToggle.vue";
import WebviewCookies from "@/components/webview/WebviewCookies.vue";
import WebviewNumber from "@/components/webview/WebviewNumber.vue";

const props = defineProps<{
  webview: Webview;
  /** The global setting accepts invalid certificates of all pages. */
  allowsInvalidCertificates: boolean;
  save: (change: WebviewUpdate) => Promise<boolean>;
}>();

const SECRETS = {
  none: null,
  basic: "password",
  bearer: "token",
  header: "header_value",
} as const;
const AGENTS = ["default", "mobile", "desktop"];

const { t } = useTranslation();
const router = useRouter();
const { standardizeLangTexts } = useDataHelper();

const dialogDelete =
  useTemplateRef<InstanceType<typeof AppDialog>>("dialogDelete");
const dialogUrl = useTemplateRef<InstanceType<typeof AppDialog>>("dialogUrl");

const options = computed(() => props.webview.options);
const editable = computed(() => options.value.editable !== false);
/** The options of an integration with the user's changes. */
const effective = computed(() => ({ ...options.value, ...options.value.user }));

const texts = reactive({
  name: { value: "", langCode: getCurrentLocale() } as TranslatableValue,
  description: { value: "", langCode: getCurrentLocale() } as TranslatableValue,
});
const url = ref("");
const color = ref("");
const agent = ref("");
const customAgent = ref(false);
const fingerprint = ref("");
const auth = reactive({
  type: "none" as WebviewAuthType,
  username: "",
  header_name: "",
  secret: "",
});

function setTexts(strict: boolean) {
  for (const key of ["name", "description"] as const) {
    const text = getValueByLang(
      props.webview[key],
      texts[key].langCode,
      strict,
    );
    texts[key] = { value: text.value, langCode: text.lang };
  }
}

function setFields() {
  const { value } = options;
  url.value = value.url ?? "";
  color.value = value.background_color || DEFAULT_BACKGROUND_COLOR;
  agent.value = value.user_agent || "default";
  customAgent.value = !AGENTS.includes(agent.value);
  fingerprint.value = value.tls?.certificate_sha256 ?? "";
  Object.assign(auth, {
    type: value.auth?.type ?? "none",
    username: value.auth?.username ?? "",
    header_name: value.auth?.header_name ?? "",
    secret: "",
  });
}

let initialized = false;
watch(
  () => props.webview,
  () => {
    setTexts(initialized);
    setFields();
    initialized = true;
  },
  { immediate: true },
);

/** Save, and show the stored values again if the server refuses the change. */
async function submit(change: WebviewUpdate) {
  if (!(await props.save(change))) setFields();
}
const saveOptions = (change: Record<string, unknown>) =>
  submit({ options: change });
const saveOverride = (change: WebviewUserOptions) =>
  saveOptions(editable.value ? change : { user: change });

// --- name, icon and description

function changeText(key: "name" | "description", message: TranslatableValue) {
  const value = standardizeLangTexts(
    { ...props.webview[key], [message.langCode]: message.value },
    message.langCode,
  );
  if (key === "name" && !Object.keys(value).length) {
    setTexts(true);
    return;
  }
  submit({ [key]: value });
}

function changeLang(key: "name" | "description", lang: string) {
  texts[key] = {
    langCode: lang,
    value: getValueByLang(props.webview[key], lang, true).value,
  };
}

function changeIcon(change: ChangeCallbackParams) {
  submit({ icon: change.value as string });
}

// --- address

const parsedUrl = computed(() =>
  parseWebviewUrl(completeWebviewUrl(url.value)),
);
const hasOriginSettings = computed(() =>
  Boolean(
    (options.value.auth && options.value.auth.type !== "none") ||
    options.value.cookies?.length ||
    options.value.tls?.certificate_sha256 ||
    options.value.tls?.allow_invalid_certificate,
  ),
);

function changeUrl() {
  if (!parsedUrl.value) return;
  url.value = completeWebviewUrl(url.value);
  if (url.value === options.value.url) return;
  const previous = parseWebviewUrl(options.value.url ?? "");
  // Credentials belong to one host and are removed with another one.
  if (hasOriginSettings.value && previous?.origin !== parsedUrl.value.origin) {
    dialogUrl.value?.open();
  } else {
    saveOptions({ url: url.value });
  }
}

let urlConfirmed = false;
function confirmUrl() {
  urlConfirmed = true;
  saveOptions({ url: url.value }).finally(() => (urlConfirmed = false));
}
function closeUrlDialog() {
  if (!urlConfirmed) url.value = options.value.url ?? "";
}

// --- authentication

const authTypes = computed<SelectOption[]>(() =>
  Object.keys(SECRETS).map((value) => ({
    value,
    label: t(`web_view.auth.type.${value}`),
  })),
);
const secretKey = computed(() => SECRETS[auth.type]);
const hasSecret = computed(
  () =>
    options.value.auth?.type === auth.type &&
    secretKey.value !== null &&
    options.value.auth[`has_${secretKey.value}`] === true,
);
const authComplete = computed(
  () =>
    (auth.type !== "basic" || auth.username.trim() !== "") &&
    (auth.type !== "header" || auth.header_name.trim() !== ""),
);

function selectAuth(option: SelectOption) {
  auth.type = option.value as WebviewAuthType;
  auth.secret = "";
  changeAuth();
}

function changeAuth(secret?: string) {
  if (!authComplete.value) return;
  const value: WebviewAuth = { type: auth.type };
  if (auth.type === "basic") value.username = auth.username.trim();
  if (auth.type === "header") value.header_name = auth.header_name.trim();
  // Left out, the stored secret is kept. An empty one removes it.
  const next = secret ?? (auth.secret || undefined);
  if (secretKey.value && next !== undefined) value[secretKey.value] = next;
  saveOptions({ auth: value });
}

// --- display

const agentOptions = computed<SelectOption[]>(() =>
  [...AGENTS, "custom"].map((value) => ({
    value,
    label: t(`web_view.display.user_agent.${value}`),
  })),
);
const selectedAgent = computed(
  () =>
    agentOptions.value.find(
      ({ value }) => value === (customAgent.value ? "custom" : agent.value),
    ) ?? agentOptions.value[0],
);

function selectAgent(option: SelectOption) {
  customAgent.value = option.value === "custom";
  if (customAgent.value) {
    agent.value = "";
  } else {
    agent.value = String(option.value);
    saveOptions({ user_agent: agent.value });
  }
}

function changeAgent() {
  if (agent.value.trim()) saveOptions({ user_agent: agent.value.trim() });
}

const colorValid = computed(() => /^#?[0-9a-f]{6}$/i.test(color.value.trim()));

function changeColor(value: string) {
  color.value = `#${value.trim().replace(/^#/, "").toUpperCase()}`;
  if (colorValid.value) saveOptions({ background_color: color.value });
}

// --- certificate

const fingerprintValid = computed(
  () =>
    !fingerprint.value.trim() ||
    /^[0-9a-f]{2}(:?[0-9a-f]{2}){31}$/i.test(fingerprint.value.trim()),
);

function changeTls(allowInvalid?: boolean) {
  if (!fingerprintValid.value) return;
  saveOptions({
    tls: {
      ...(fingerprint.value.trim() && {
        certificate_sha256: fingerprint.value.trim(),
      }),
      allow_invalid_certificate:
        allowInvalid ?? options.value.tls?.allow_invalid_certificate ?? false,
    },
  });
}

// --- clone and delete

async function clone() {
  const name = Object.fromEntries(
    Object.entries(props.webview.name).map(([lang, value]) => [
      lang,
      t("web_view.clone_name", { name: value }),
    ]),
  );
  try {
    const { entity_id } = await webviewsApi.create({
      name,
      icon: props.webview.icon,
      description: props.webview.description,
      clone_from: props.webview.entity_id,
    });
    router.push({ name: "webview", params: { entity_id } });
  } catch (e) {
    addErrorBottom(webviewError(e));
  }
}

async function remove() {
  try {
    await webviewsApi.delete(props.webview.entity_id);
    router.push({ name: "entities", query: { category: "webview" } });
  } catch (e) {
    addErrorBottom(webviewError(e));
  }
}
</script>
<template>
  <div class="ep-settings webview-settings">
    <div v-overflow-indicator class="ep-settings__form panel-col panel-col--40">
      <div class="ep-settings__form__wrapper">
        <div class="ep-settings__form__header">
          <div class="webview-settings__icon">
            <IconSelect
              :key="webview.icon"
              :value="webview.icon || DEFAULT_WEBVIEW_ICON"
              fallback="fa-light fa-globe"
              :change-callback="changeIcon"
            />
            <button
              v-if="webview.icon && webview.icon !== DEFAULT_WEBVIEW_ICON"
              type="button"
              class="button button--secondary button--icon button--icon--small"
              :title="$t('web_view.reset_icon')"
              @click="submit({ icon: DEFAULT_WEBVIEW_ICON })"
            >
              <i class="fa-regular fa-close"></i>
            </button>
          </div>
        </div>
        <UCInput
          v-model="texts.name"
          :translations="webview.name"
          :has-lang="true"
          :full-w="true"
          :label="$t('form.name')"
          @submit="(value) => changeText('name', value as TranslatableValue)"
          @change-lang="(lang: string) => changeLang('name', lang)"
        />
        <UCInput
          v-model="texts.description"
          :translations="webview.description"
          type="textarea"
          :has-lang="true"
          :full-w="true"
          :label="$t('form.description')"
          @submit="
            (value) => changeText('description', value as TranslatableValue)
          "
          @change-lang="(lang: string) => changeLang('description', lang)"
        />
        <div class="webview-settings__actions">
          <button
            v-if="editable"
            type="button"
            class="button button--secondary"
            @click="clone"
          >
            {{ $t("web_view.clone") }}
          </button>
          <button
            type="button"
            class="button button--secondary"
            @click="dialogDelete?.open()"
          >
            {{ $t("ui.delete") }}
          </button>
        </div>
        <div>
          <div class="webview-settings__url">
            <UCInput
              v-model="url"
              type="url"
              :full-w="true"
              :disabled="!editable"
              :invalid="!parsedUrl"
              label="URL"
              @submit="changeUrl"
            />
            <a
              v-if="parsedUrl"
              class="button button--secondary button--icon"
              :href="parsedUrl.href"
              target="_blank"
              rel="noopener noreferrer"
              :title="$t('web_view.url.open')"
            >
              <i class="fa-light fa-arrow-up-right-from-square"></i>
            </a>
          </div>
          <p v-if="!parsedUrl" class="webview-settings__hint" role="alert">
            {{ $t("web_view.url.invalid") }}
          </p>
          <p
            v-else-if="parsedUrl.protocol === 'http:'"
            class="webview-settings__hint"
          >
            {{ $t("web_view.url.not_encrypted") }}
          </p>
        </div>
        <template v-if="editable">
          <div class="webview-settings__heading">
            <h3>{{ $t("web_view.auth.title") }}</h3>
            <p>{{ $t("web_view.auth.description") }}</p>
          </div>
          <div class="webview-settings__field">
            <span>{{ $t("web_view.auth.method") }}</span>
            <UCSelect
              :model-value="authTypes.find(({ value }) => value === auth.type)!"
              :options="authTypes"
              :dynamic-position="true"
              @select="selectAuth"
            />
          </div>
          <UCInput
            v-if="auth.type === 'basic'"
            v-model="auth.username"
            :full-w="true"
            :label="$t('web_view.auth.username')"
            @submit="changeAuth()"
          />
          <UCInput
            v-if="auth.type === 'header'"
            v-model="auth.header_name"
            :full-w="true"
            :label="$t('web_view.auth.header_name')"
            @submit="changeAuth()"
          />
          <template v-if="secretKey">
            <UCInput
              :key="secretKey"
              v-model="auth.secret"
              type="password"
              :full-w="true"
              :disabled="!authComplete"
              :label="$t(`web_view.auth.${secretKey}`)"
              @submit="auth.secret && changeAuth()"
            />
            <div v-if="hasSecret" class="webview-settings__stored">
              <span>{{ $t("web_view.auth.stored") }}</span>
              <button
                type="button"
                class="button button--secondary"
                @click="changeAuth('')"
              >
                {{ $t("ui.remove") }}
              </button>
            </div>
          </template>
        </template>
        <p v-else class="webview-settings__hint">
          {{ $t("web_view.integration_note") }}
        </p>
        <div class="ep-settings__form__footer">
          <div class="ep-settings__form__footer__row">
            <div class="ep-settings__form__meta">
              <span class="ep-settings__form__meta__label">{{
                $t("entity.label.ID", "ID")
              }}</span>
              <span class="ep-settings__form__meta__value">{{
                webview.entity_id
              }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-overflow-indicator class="ep-settings__form panel-col panel-col--60">
      <div class="ep-settings__form__wrapper webview-settings__options">
        <h3>{{ $t("web_view.display.title") }}</h3>
        <SettingsOptionButton
          :label="$t('web_view.display.zoom.label')"
          :description="$t('web_view.display.zoom.description')"
        >
          <template #customFields>
            <WebviewNumber
              :value="effective.zoom ?? 100"
              :label="$t('web_view.display.zoom.label')"
              :min="25"
              :max="400"
              :step="5"
              @change="(zoom: number) => saveOverride({ zoom })"
            />
          </template>
        </SettingsOptionButton>
        <template v-if="editable">
          <SettingsOptionButton
            :label="$t('web_view.display.background_color.label')"
            :description="$t('web_view.display.background_color.description')"
          >
            <template #customFields>
              <button
                type="button"
                class="button button--secondary button--icon"
                :title="$t('ui.reset')"
                :disabled="color.toUpperCase() === DEFAULT_BACKGROUND_COLOR"
                @click="changeColor(DEFAULT_BACKGROUND_COLOR)"
              >
                <i class="fa-light fa-arrow-rotate-left"></i>
              </button>
              <UCInput
                v-model="color"
                class="webview-settings__hex"
                label="Hex"
                :invalid="!colorValid"
                @submit="changeColor(color)"
              />
              <ColorPicker
                :rgb="
                  hexToRgb(options.background_color || DEFAULT_BACKGROUND_COLOR)
                "
                @change="
                  (value: ColorPickerValue) => changeColor(rgbToHex(value.rgb))
                "
              />
            </template>
          </SettingsOptionButton>
          <SettingsOptionButton
            :label="$t('web_view.display.user_agent.label')"
            :description="$t('web_view.display.user_agent.description')"
          >
            <template #customFields>
              <UCSelect
                class="webview-settings__select"
                :model-value="selectedAgent"
                :options="agentOptions"
                :dynamic-position="true"
                @select="selectAgent"
              />
            </template>
          </SettingsOptionButton>
          <UCInput
            v-if="customAgent"
            v-model="agent"
            :full-w="true"
            :label="$t('web_view.display.user_agent.label')"
            @submit="changeAgent"
          />
        </template>

        <h3>{{ $t("web_view.navigation.title") }}</h3>
        <UCToggle
          :model-value="effective.show_navigation ?? false"
          :label="$t('web_view.navigation.show_navigation.label')"
          :description="$t('web_view.navigation.show_navigation.description')"
          :full-w="true"
          :light="true"
          @update:model-value="
            (show_navigation: boolean) => saveOverride({ show_navigation })
          "
        />
        <SettingsOptionButton
          :label="$t('web_view.navigation.reload_interval.label')"
          :description="$t('web_view.navigation.reload_interval.description')"
        >
          <template #customFields>
            <WebviewNumber
              :value="effective.reload_interval ?? 0"
              :label="$t('web_view.navigation.reload_interval.label')"
              :min="10"
              :max="86400"
              :step="10"
              :off-label="$t('web_view.navigation.reload_interval.never')"
              @change="
                (reload_interval: number) => saveOverride({ reload_interval })
              "
            />
          </template>
        </SettingsOptionButton>

        <div class="webview-settings__heading">
          <h3>{{ $t("web_view.page_api.title") }}</h3>
          <p>{{ $t("web_view.page_api.description") }}</p>
        </div>
        <UCToggle
          :model-value="effective.device_api ?? false"
          :label="$t('web_view.page_api.device_api')"
          :full-w="true"
          :light="true"
          @update:model-value="
            (device_api: boolean) => saveOverride({ device_api })
          "
        />

        <template v-if="editable">
          <div class="webview-settings__heading">
            <h3>{{ $t("web_view.certificate.title") }}</h3>
            <p>{{ $t("web_view.certificate.description") }}</p>
            <p v-if="allowsInvalidCertificates">
              {{ $t("web_view.certificate.global") }}
            </p>
          </div>
          <UCInput
            v-model="fingerprint"
            :full-w="true"
            :label="$t('web_view.certificate.fingerprint')"
            :invalid="!fingerprintValid"
            @submit="changeTls()"
          />
          <p
            v-if="!fingerprintValid"
            class="webview-settings__hint"
            role="alert"
          >
            {{ $t("web_view.certificate.fingerprint_invalid") }}
          </p>
          <UCToggle
            :model-value="options.tls?.allow_invalid_certificate ?? false"
            :label="$t('web_view.certificate.allow_invalid.label')"
            :description="$t('web_view.certificate.allow_invalid.description')"
            :full-w="true"
            :light="true"
            @update:model-value="(value: boolean) => changeTls(value)"
          />

          <div class="webview-settings__heading">
            <h3>{{ $t("web_view.cookies.title") }}</h3>
            <p>{{ $t("web_view.cookies.description") }}</p>
          </div>
          <WebviewCookies
            :cookies="options.cookies ?? []"
            @change="(cookies: WebviewCookie[]) => saveOptions({ cookies })"
          />
        </template>
      </div>
    </div>
    <AppDialog
      ref="dialogDelete"
      :title="$t('web_view.delete.title')"
      :text="$t('web_view.delete.question')"
      :submit-text="$t('ui.delete')"
      :cancel-text="$t('ui.cancel')"
      @submit="remove"
    />
    <AppDialog
      ref="dialogUrl"
      :title="$t('web_view.url.change.title')"
      :text="$t('web_view.url.change.question')"
      :submit-text="$t('ui.confirm')"
      :cancel-text="$t('ui.cancel')"
      @submit="confirmUrl"
      @close="closeUrlDialog"
    />
  </div>
</template>
<style lang="scss" scoped>
@use "@/assets/base/mixins";
@use "@/assets/vars/variables";

.webview-settings {
  h3 {
    @include mixins.body-large;
    margin: 0;
  }

  &__icon {
    position: relative;

    > .button {
      position: absolute;
      top: -0.5rem;
      right: -0.5rem;
      z-index: 1;
    }
  }

  &__actions,
  &__url,
  &__stored {
    display: flex;
    align-items: center;
    gap: 0.625rem;
  }

  &__stored {
    justify-content: space-between;
    color: var(--uc-text-text-secondary);
  }

  &__url .form-item {
    flex: 1;
    min-width: 0;
  }

  &__hint {
    @include mixins.secondary-body-extrasmall;
    padding: 0.625rem 0.75rem 0;
    color: var(--uc-text-text-secondary);
  }

  &__heading {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;

    p {
      @include mixins.body-small;
      color: var(--uc-text-text-secondary);
    }
  }

  &__field {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  &__select {
    width: 17rem;
    max-width: 100%;
  }

  &__hex {
    width: 7.5rem;
    flex-shrink: 0;
  }

  .ep-settings__form__wrapper.webview-settings__options {
    max-width: 50rem;
    padding: 0 1.25rem 2.5rem;

    > h3:not(:first-child),
    > .webview-settings__heading {
      margin-top: 1.875rem;
    }

    @media screen and (max-width: variables.$bp-tablet) {
      max-width: 31.25rem;
      padding: 1.875rem 0 2.5rem;
    }
  }

  :deep(.settings-option-button) {
    @media screen and (max-width: variables.$bp-phone) {
      flex-wrap: wrap;

      .settings-option-button__text {
        flex-basis: 100%;
      }

      .settings-option-button__title {
        max-width: none;
      }
    }
  }

  :deep(.vs__dropdown-toggle) {
    background: transparent;
    border: 1px solid var(--uc-buttons-tertiary-button-tertiary-bg);
  }
}
</style>
