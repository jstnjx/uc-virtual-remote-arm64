/**
 * Web view entities (Core-API `entity_webview.md`).
 *
 * UC Virtual Remote implementation, written from the public Core-API
 * documentation.
 */
import { getCurrentScope, onScopeDispose } from "vue";

import { eventRouter } from "@/api/eventRouter";
import type { NormalizedEvent } from "@/api/eventRouter";
import { asError } from "@/composables/error";
import type { WebviewButtonAction } from "@/types/webview";

export const DEFAULT_WEBVIEW_ICON = "uc:globe";
export const DEFAULT_BACKGROUND_COLOR = "#FFFFFF";

export const WEBVIEW_FUNCTIONS = [
  "none",
  "back",
  "forward",
  "back_or_close",
  "close",
  "home",
  "reload",
  "stop",
  "zoom_in",
  "zoom_out",
  "zoom_reset",
  "scroll_up",
  "scroll_down",
  "page_up",
  "page_down",
  "top",
  "bottom",
  "focus_next",
  "focus_previous",
  "toggle_navigation",
];

/** `KeyboardEvent.key` values a button can send to the page. */
export const WEBVIEW_KEYS = [
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  "Escape",
  "Backspace",
  "Tab",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "ContextMenu",
  "BrowserBack",
  "BrowserForward",
  "BrowserRefresh",
  "BrowserStop",
  "BrowserHome",
  "Exit",
  "AudioVolumeUp",
  "AudioVolumeDown",
  "AudioVolumeMute",
  "ChannelUp",
  "ChannelDown",
  "MediaPlayPause",
  "MediaPlay",
  "MediaPause",
  "MediaStop",
  "MediaRecord",
  "MediaRewind",
  "MediaFastForward",
  "MediaTrackPrevious",
  "MediaTrackNext",
  "ColorF0Red",
  "ColorF1Green",
  "ColorF2Yellow",
  "ColorF3Blue",
];

export function sameButtonAction(
  a: WebviewButtonAction | undefined,
  b: WebviewButtonAction | undefined,
): boolean {
  return (
    a?.action === b?.action && a?.function === b?.function && a?.key === b?.key
  );
}

/** The page of a web view, or null while the text is not a usable address. */
export function parseWebviewUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

/** Complete an address typed without a scheme, like a browser does. */
export function completeWebviewUrl(value: string): string {
  const text = value.trim();
  return text && !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)
    ? `https://${text}`
    : text;
}

export function hexToRgb(color: string): number[] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function rgbToHex(rgb: number[]): string {
  return `#${rgb
    .map((part) => Math.round(part).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** The server explains which value it refused; prefer that to a generic text. */
export function webviewError(error: unknown): unknown {
  return asError(error).response?.data?.message || error;
}

const listeners = new Set<(event: NormalizedEvent) => void>();
let routed = false;

/** Call `listener` for every web view that is added, changed or removed. */
export function onWebviewEvent(listener: (event: NormalizedEvent) => void) {
  if (!routed) {
    routed = true;
    eventRouter.route(
      "entity_change",
      "webview",
      (event) => listeners.forEach((item) => item(event)),
      { name: "webviews" },
    );
  }
  listeners.add(listener);
  if (getCurrentScope()) onScopeDispose(() => listeners.delete(listener));
}
