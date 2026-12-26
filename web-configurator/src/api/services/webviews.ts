import ApiConnection from "@/api";
import BaseService from "@/api/services/BaseService";
import type {
  Webview,
  WebviewButtonPreset,
  WebviewKind,
  WebviewSettings,
  WebviewSettingsUpdate,
  WebviewUpdate,
} from "@/types/webview";

export type WebviewListQuery = {
  kind?: WebviewKind;
  q?: string;
  order: "asc" | "desc";
};

/** Web view entities and their global settings (Core-API `/webviews`, `/cfg/webview`). */
class ServiceWebviews extends BaseService {
  #url(id: string) {
    return `/api/webviews/${encodeURIComponent(id)}`;
  }

  getPage(query: WebviewListQuery, page: number, limit: number) {
    const params = {
      sort: "name",
      order: query.order,
      ...(query.kind && { kind: query.kind }),
      ...(query.q && { q: query.q }),
    };
    return this.rest.baseGet<Webview[]>(
      { url: "/api/webviews", method: "get", params },
      limit,
      page,
    );
  }

  async get(id: string): Promise<Webview> {
    return (await this.rest.request<Webview>({ url: this.#url(id) })).data;
  }

  async create(data: WebviewUpdate): Promise<Webview> {
    const response = await this.rest.request<Webview>({
      url: "/api/webviews",
      method: "post",
      data,
    });
    return response.data;
  }

  async update(id: string, data: WebviewUpdate): Promise<Webview> {
    const response = await this.rest.request<Webview>({
      url: this.#url(id),
      method: "patch",
      data,
    });
    return response.data;
  }

  async delete(id: string): Promise<void> {
    await this.rest.request({ url: this.#url(id), method: "delete" });
  }

  async getSettings(defaults = false): Promise<WebviewSettings> {
    const response = await this.rest.request<WebviewSettings>({
      url: "/api/cfg/webview",
      ...(defaults && { params: { default: true } }),
    });
    return response.data;
  }

  async updateSettings(data: WebviewSettingsUpdate): Promise<WebviewSettings> {
    const response = await this.rest.request<WebviewSettings>({
      url: "/api/cfg/webview",
      method: "patch",
      data,
    });
    return response.data;
  }

  async getButtonPresets(): Promise<WebviewButtonPreset[]> {
    const response = await this.rest.request<WebviewButtonPreset[]>({
      url: "/api/cfg/webview/button_presets",
    });
    return response.data;
  }
}

export default new ServiceWebviews(ApiConnection);
