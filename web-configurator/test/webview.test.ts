// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, test, vi } from "vitest";

import en from "@/i18next/en_US.json";
import de from "@/i18next/de_DE.json";

vi.mock("@/api/eventRouter", () => ({ eventRouter: { route: vi.fn() } }));
vi.mock("@/api/services/webviews", () => ({
  default: {
    getButtonPresets: () =>
      Promise.resolve([
        {
          id: "web_view_functions",
          buttons: { MUTE: { action: "function", function: "zoom_reset" } },
        },
      ]),
  },
}));
vi.mock("@/stores/messages", () => ({ addErrorBottom: vi.fn() }));
vi.mock("i18next-vue", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18next: { language: "en_US", exists: () => false },
  }),
}));

import {
  WEBVIEW_FUNCTIONS,
  completeWebviewUrl,
  hexToRgb,
  parseWebviewUrl,
  rgbToHex,
} from "@/composables/webview";
import WebviewButtonRows from "@/components/webview/WebviewButtonRows.vue";
import WebviewCookies from "@/components/webview/WebviewCookies.vue";
import WebviewNumber from "@/components/webview/WebviewNumber.vue";

const global = { mocks: { $t: (key: string) => key } };

afterEach(() => vi.clearAllMocks());

describe("web view helpers", () => {
  test("addresses need http(s) and no credentials", () => {
    expect(parseWebviewUrl("http://10.1.1.92:9201/")?.protocol).toBe("http:");
    for (const url of ["", "ftp://x/", "https://me:pw@x/", "javascript:1"]) {
      expect(parseWebviewUrl(url)).toBeNull();
    }
    expect(completeWebviewUrl(" nas.local/ui ")).toBe("https://nas.local/ui");
    expect(completeWebviewUrl("http://nas/")).toBe("http://nas/");
  });

  test("colors convert in both directions", () => {
    expect(hexToRgb("#102030")).toEqual([16, 32, 48]);
    expect(rgbToHex([16, 32, 255])).toBe("#1020FF");
  });

  test("every function has an English and a German name", () => {
    for (const { translation } of [en, de]) {
      const names = translation.web_view.buttons.function;
      expect(Object.keys(names).sort()).toEqual([...WEBVIEW_FUNCTIONS].sort());
    }
  });
});

describe("WebviewNumber", () => {
  const reload = { min: 10, max: 86400, step: 10, offLabel: "Never" };
  const create = (value: number, props = reload as object) =>
    mount(WebviewNumber, {
      props: { value, label: "n", min: 25, max: 400, step: 5, ...props },
      global,
    });
  const type = async (wrapper: ReturnType<typeof create>, text: string) => {
    await wrapper.get("input").setValue(text);
    await wrapper.get("input").trigger("blur");
  };

  test("steps between off and the minimum", async () => {
    const off = create(0);
    expect(off.get("input").element.value).toBe("");
    expect(off.get("input").attributes("placeholder")).toBe("Never");
    await off.findAll("button")[1].trigger("click");
    expect(off.emitted("change")).toEqual([[10]]);
    const lowest = create(10);
    await lowest.findAll("button")[0].trigger("click");
    expect(lowest.emitted("change")).toEqual([[0]]);
  });

  test("typed values are kept inside the limits", async () => {
    const interval = create(60);
    await type(interval, "3");
    await type(interval, "");
    expect(interval.emitted("change")).toEqual([[10], [0]]);
    const zoom = create(100, {});
    await type(zoom, "900");
    await type(zoom, "abc");
    expect(zoom.emitted("change")).toEqual([[400]]);
    expect(zoom.get("input").element.value).toBe("100");
  });
});

describe("WebviewButtonRows", () => {
  const fallback = {
    HOME: { action: "function" as const, function: "home" },
    MUTE: { action: "pass" as const },
  };
  const create = (props: object) =>
    mount(WebviewButtonRows, {
      props: { title: "", description: "", buttons: {}, fallback, ...props },
      global: { ...global, stubs: { DropdownMenu: true, UCSelect: true } },
    });
  const select = (
    wrapper: ReturnType<typeof create>,
    button: string,
    index = 0,
  ) =>
    wrapper
      .get(`[data-button=${button}]`)
      .findAllComponents({ name: "UCSelect" })[index];
  const values = (options: { value: string }[]) =>
    options.map(({ value }) => value);

  test("HOME can't be passed on, and only a web view inherits", () => {
    const settings = create({});
    expect(values(select(settings, "HOME").props("options"))).toEqual([
      "function",
      "key",
    ]);
    const entity = create({ inheritLabel: "Default" });
    expect(values(select(entity, "MUTE").props("options"))).toEqual([
      "inherit",
      "function",
      "key",
      "pass",
    ]);
    expect(select(entity, "MUTE").props("modelValue").value).toBe("inherit");
    expect(select(entity, "HOME", 1).props("disabled")).toBe(true);
  });

  test("a new kind of action starts with the usual value", async () => {
    const wrapper = create({ inheritLabel: "Default" });
    await new Promise((resolve) => setTimeout(resolve));
    select(wrapper, "MUTE").vm.$emit("select", { value: "function" });
    select(wrapper, "MUTE").vm.$emit("select", { value: "inherit" });
    expect(wrapper.emitted("change")).toEqual([
      [{ MUTE: { action: "function", function: "zoom_reset" } }],
      [{ MUTE: null }],
    ]);
  });
});

test("adding a cookie keeps the stored ones without their values", async () => {
  const wrapper = mount(WebviewCookies, {
    props: { cookies: [{ name: "a", has_value: true, path: "/" }] },
    global,
  });
  const inputs = wrapper.findAll("input");
  await inputs[0].setValue("theme");
  await inputs[1].setValue("dark");
  await wrapper.get("form").trigger("submit");
  expect(wrapper.emitted("change")).toEqual([
    [
      [
        { name: "a", path: "/" },
        { name: "theme", value: "dark" },
      ],
    ],
  ]);
});
