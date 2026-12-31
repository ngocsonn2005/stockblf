import type {
  AdminTestPushRequest,
  AdminTestPushResponse,
  DeviceSubscribeRequest,
  DeviceSubscribeResponse,
  FruitsCatalogResponse,
  HealthResponse,
  LatestStockResponse,
  StockHistoryFilter,
  StockHistoryResponse,
} from '../types/api';
import { normalizeApiBaseUrl } from '../utils/formatters';

const DEFAULT_TIMEOUT_MS = 12_000;

async function requestJson<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const url = `${normalizeApiBaseUrl(baseUrl)}${path}`;

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const text = await response.text();
        if (text) {
          detail = `${detail}: ${text.slice(0, 180)}`;
        }
      } catch {
        // Ignore body read error
      }
      throw new Error(detail);
    }

    return (await response.json()) as T;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Hết thời gian kết nối tới ${url}`);
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Không thể kết nối tới Backend API.');
  } finally {
    clearTimeout(timer);
  }
}

export const stockApi = {
  getLatestStock(baseUrl: string): Promise<LatestStockResponse> {
    return requestJson<LatestStockResponse>(baseUrl, '/api/v1/stock/latest');
  },

  getStockHistory(
    baseUrl: string,
    type: StockHistoryFilter = 'normal',
    limit: number = 10,
  ): Promise<StockHistoryResponse> {
    const query = `?type=${encodeURIComponent(type)}&limit=${encodeURIComponent(String(limit))}`;
    return requestJson<StockHistoryResponse>(baseUrl, `/api/v1/stock/history${query}`);
  },

  getFruitsCatalog(baseUrl: string): Promise<FruitsCatalogResponse> {
    return requestJson<FruitsCatalogResponse>(baseUrl, '/api/v1/fruits');
  },

  subscribeDevice(
    baseUrl: string,
    payload: DeviceSubscribeRequest,
  ): Promise<DeviceSubscribeResponse> {
    return requestJson<DeviceSubscribeResponse>(baseUrl, '/api/v1/devices/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendAdminTestPush(
    baseUrl: string,
    payload: AdminTestPushRequest,
  ): Promise<AdminTestPushResponse> {
    return requestJson<AdminTestPushResponse>(baseUrl, '/api/v1/admin/test-push', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  checkHealth(baseUrl: string): Promise<HealthResponse> {
    return requestJson<HealthResponse>(baseUrl, '/health', undefined, 6_000);
  },
};
