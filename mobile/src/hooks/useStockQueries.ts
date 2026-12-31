import { useQuery } from '@tanstack/react-query';
import { stockApi } from '../api/stockApi';
import { useAppStore } from '../store/useAppStore';
import type { StockHistoryFilter } from '../types/api';

export const queryKeys = {
  latestStock: (apiBaseUrl: string) => ['stock', 'latest', apiBaseUrl] as const,
  stockHistory: (apiBaseUrl: string, type: StockHistoryFilter, limit: number) =>
    ['stock', 'history', apiBaseUrl, type, limit] as const,
  fruitsCatalog: (apiBaseUrl: string) => ['fruits', 'catalog', apiBaseUrl] as const,
};

export function useLatestStock() {
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const hasHydrated = useAppStore((s) => s.hasHydrated);

  return useQuery({
    queryKey: queryKeys.latestStock(apiBaseUrl),
    queryFn: () => stockApi.getLatestStock(apiBaseUrl),
    enabled: hasHydrated,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    staleTime: 30_000,
    retry: 1,
  });
}

export function useStockHistory(
  type: StockHistoryFilter = 'normal',
  limit: number = 10,
  enabled: boolean = true,
) {
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const hasHydrated = useAppStore((s) => s.hasHydrated);

  return useQuery({
    queryKey: queryKeys.stockHistory(apiBaseUrl, type, limit),
    queryFn: () => stockApi.getStockHistory(apiBaseUrl, type, limit),
    enabled: hasHydrated && enabled,
    staleTime: 30_000,
    retry: 1,
  });
}

export function useFruitsCatalog() {
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const hasHydrated = useAppStore((s) => s.hasHydrated);

  return useQuery({
    queryKey: queryKeys.fruitsCatalog(apiBaseUrl),
    queryFn: () => stockApi.getFruitsCatalog(apiBaseUrl),
    enabled: hasHydrated,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
