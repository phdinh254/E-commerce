import { afterEach, describe, expect, it, vi } from "vitest";
import type { InternalAxiosRequestConfig } from "axios";
import {
  apiClient,
  localeRequestConfig,
  setAccessToken,
} from "@/lib/api/client";
import { LOCALE_COOKIE_NAME } from "@/i18n/locale";

async function captureRequest(
  config: Record<string, unknown> = {},
): Promise<InternalAxiosRequestConfig> {
  let captured: InternalAxiosRequestConfig | undefined;
  await apiClient.get("/__locale_probe__", {
    ...config,
    adapter: async (requestConfig) => {
      captured = requestConfig;
      return {
        data: null,
        status: 200,
        statusText: "OK",
        headers: {},
        config: requestConfig,
      };
    },
  });
  if (!captured) throw new Error("Request adapter was not called");
  return captured;
}

afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
  document.cookie = `${LOCALE_COOKIE_NAME}=; Max-Age=0; Path=/`;
});

describe("apiClient locale transport", () => {
  it.each(["vi", "en"] as const)("reads browser locale %s at request time", async (locale) => {
    document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; Path=/`;
    const config = await captureRequest();
    expect(config.headers.get("Accept-Language")).toBe(locale);
  });

  it("falls back for an unsupported browser cookie and never creates a Cookie header", async () => {
    document.cookie = `${LOCALE_COOKIE_NAME}=fr; Path=/`;
    document.cookie = "session=private; Path=/";
    const config = await captureRequest();

    expect(config.headers.get("Accept-Language")).toBe("vi");
    expect(config.headers.get("Cookie")).toBeUndefined();
  });

  it("re-reads the cookie between browser requests", async () => {
    document.cookie = `${LOCALE_COOKIE_NAME}=vi; Path=/`;
    expect((await captureRequest()).headers.get("Accept-Language")).toBe("vi");
    document.cookie = `${LOCALE_COOKIE_NAME}=en; Path=/`;
    expect((await captureRequest()).headers.get("Accept-Language")).toBe("en");
  });

  it("prefers an explicit request locale over the browser cookie", async () => {
    document.cookie = `${LOCALE_COOKIE_NAME}=vi; Path=/`;
    const config = await captureRequest(localeRequestConfig("en"));
    expect(config.headers.get("Accept-Language")).toBe("en");
  });

  it("normalizes an unsupported explicit browser request locale", async () => {
    document.cookie = `${LOCALE_COOKIE_NAME}=en; Path=/`;
    const config = await captureRequest({ headers: { "Accept-Language": "fr" } });
    expect(config.headers.get("Accept-Language")).toBe("vi");
  });

  it("keeps explicit server locales isolated across concurrent requests without changing defaults", async () => {
    vi.stubGlobal("document", undefined);
    const defaultsBefore = apiClient.defaults.headers.common["Accept-Language"];

    const [viRequest, enRequest] = await Promise.all([
      captureRequest(localeRequestConfig("vi")),
      captureRequest(localeRequestConfig("en")),
    ]);

    expect(viRequest.headers.get("Accept-Language")).toBe("vi");
    expect(enRequest.headers.get("Accept-Language")).toBe("en");
    expect(apiClient.defaults.headers.common["Accept-Language"]).toBe(defaultsBefore);
  });

  it("normalizes unsupported explicit server locale values", async () => {
    vi.stubGlobal("document", undefined);
    const config = await captureRequest(localeRequestConfig("EN-us"));
    expect(config.headers.get("Accept-Language")).toBe("en");
  });
});
