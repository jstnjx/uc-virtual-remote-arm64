import type { LanguageText } from "@/types/config";

export type WebviewKind = "USER" | "EXTERNAL";

export type WebviewButtonAction = {
  action: "pass" | "function" | "key";
  function?: string;
  key?: string;
};

export type WebviewButtons = Record<string, WebviewButtonAction>;

/** In an update, `null` removes a button: the setting below applies again. */
export type WebviewButtonsUpdate = Record<
  string,
  WebviewButtonAction | null
> | null;

export type WebviewAuthType = "none" | "basic" | "bearer" | "header";

export type WebviewAuth = {
  type: WebviewAuthType;
  username?: string;
  password?: string;
  has_password?: boolean;
  token?: string;
  has_token?: boolean;
  header_name?: string;
  header_value?: string;
  has_header_value?: boolean;
};

export type WebviewTls = {
  certificate_sha256?: string;
  allow_invalid_certificate?: boolean;
};

export type WebviewCookie = {
  name: string;
  value?: string;
  has_value?: boolean;
  domain?: string;
  path?: string;
  expires?: string;
  secure?: boolean;
  http_only?: boolean;
};

/** Options that can be overridden for a web view of an integration. */
export type WebviewUserOptions = {
  zoom?: number;
  reload_interval?: number;
  show_navigation?: boolean;
  device_api?: boolean;
  buttons?: WebviewButtons;
};

export type WebviewOptions = WebviewUserOptions & {
  editable?: boolean;
  url?: string;
  auth?: WebviewAuth;
  tls?: WebviewTls;
  cookies?: WebviewCookie[];
  user_agent?: string;
  background_color?: string;
  user?: WebviewUserOptions;
};

export type Webview = {
  entity_id: string;
  entity_type: "webview";
  integration_id?: string;
  name: LanguageText;
  icon?: string;
  description?: LanguageText;
  options: WebviewOptions;
};

export type WebviewUpdate = {
  name?: LanguageText;
  icon?: string;
  description?: LanguageText;
  clone_from?: string;
  options?: Record<string, unknown>;
};

export type WebviewSettings = {
  allow_invalid_certificates: boolean;
  color_scheme: "light" | "dark";
  website_data: "keep" | "clear_cache_on_close" | "clear_all_on_close";
  buttons: WebviewButtons;
};

export type WebviewSettingsUpdate = Partial<
  Omit<WebviewSettings, "buttons">
> & { buttons?: WebviewButtonsUpdate };

export type WebviewButtonPreset = { id: string; buttons: WebviewButtons };
