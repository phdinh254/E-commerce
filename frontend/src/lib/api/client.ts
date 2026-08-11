import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from "axios";
import {
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  type AppLocale,
} from "@/i18n/locale";
import type { ApiError } from "@/types/commerce";

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let accessToken: string | null = null;

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api/v1",
  withCredentials: true,
  timeout: 12_000,
  headers: { "Content-Type": "application/json" },
});

/** Per-request locale headers; never mutates shared axios defaults. */
export function localeRequestConfig(
  locale: string | null | undefined,
): Pick<AxiosRequestConfig, "headers"> {
  return { headers: { "Accept-Language": normalizeLocale(locale) } };
}

function readBrowserLocale(): AppLocale {
  const localeCookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LOCALE_COOKIE_NAME}=`));

  if (!localeCookie) return normalizeLocale(undefined);

  const rawValue = localeCookie.slice(LOCALE_COOKIE_NAME.length + 1);
  try {
    return normalizeLocale(decodeURIComponent(rawValue));
  } catch {
    return normalizeLocale(rawValue);
  }
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

apiClient.interceptors.request.use((config) => {
  const explicitLocale = config.headers.get("Accept-Language")?.toString();
  if (typeof document !== "undefined") {
    // Read only NEXT_LOCALE at request time. Never forward document.cookie
    // or manufacture a Cookie header; the browser handles credentials.
    // A request-scoped locale must win so its response always matches the
    // locale-bearing query key, including during a provider refresh.
    config.headers.set(
      "Accept-Language",
      explicitLocale ? normalizeLocale(explicitLocale) : readBrowserLocale(),
    );
  } else {
    config.headers.set(
      "Accept-Language",
      normalizeLocale(explicitLocale),
    );
  }
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const config = error.config as RetryableConfig | undefined;
    const isRefresh = config?.url?.includes("/auth/refresh");
    if (error.response?.status === 401 && config && !config._retry && !isRefresh) {
      config._retry = true;
      try {
        const response = await apiClient.post<{ accessToken: string }>("/auth/refresh");
        setAccessToken(response.data.accessToken);
        config.headers.Authorization = `Bearer ${response.data.accessToken}`;
        return apiClient(config);
      } catch {
        setAccessToken(null);
      }
    }
    return Promise.reject(error);
  },
);

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiError>(error)) {
    if (!error.response) return "Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.";
    return error.response.data?.message ?? "Yêu cầu chưa thể hoàn tất.";
  }
  return "Đã xảy ra lỗi. Vui lòng thử lại.";
}
