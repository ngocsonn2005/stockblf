import { DEFAULT_API_BASE_URL } from '../config/apiConfig';

export function formatBeli(price: number | null): string {
  if (price === null || Number.isNaN(price)) {
    return '—';
  }
  return `$${price.toLocaleString('en-US')}`;
}

export function formatRobux(price: number | null): string {
  if (price === null || Number.isNaN(price)) {
    return '—';
  }
  return `${price.toLocaleString('en-US')} R$`;
}

export function formatCountdown(nextResetUtc: string, nowMs: number): {
  formatted: string;
  isDue: boolean;
} {
  const targetMs = Date.parse(nextResetUtc);
  if (Number.isNaN(targetMs)) {
    return { formatted: '--:--:--', isDue: false };
  }

  const diffSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSeconds === 0) {
    return { formatted: '00:00:00', isDue: true };
  }

  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;

  const pad = (n: number): string => String(n).padStart(2, '0');
  return {
    formatted: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    isDue: false,
  };
}

export function formatFetchedTime(isoUtc: string | null): string {
  if (!isoUtc) {
    return 'Chưa có dữ liệu';
  }
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return 'Không rõ';
  }

  const pad = (n: number): string => String(n).padStart(2, '0');
  const timeStr = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) {
    return `${timeStr} (vừa xong)`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${timeStr} (${diffMin} phút trước)`;
  }
  const diffHour = Math.floor(diffMin / 60);
  return `${timeStr} (${diffHour} giờ trước)`;
}

export function formatSourceLabel(sourceName: string | null): string {
  if (!sourceName) {
    return 'Không có nguồn';
  }
  switch (sourceName.toLowerCase()) {
    case 'fruityblox':
      return 'FruityBlox';
    case 'gamersberg':
      return 'Gamersberg';
    case 'fandom-wiki':
      return 'Fandom Wiki';
    case 'unavailable':
      return 'Chưa khả dụng';
    default:
      return sourceName;
  }
}

export function normalizeApiBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return DEFAULT_API_BASE_URL;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}
