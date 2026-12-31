export type StockType = 'normal' | 'mirage';

export type FruitRarity =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Legendary'
  | 'Mythical'
  | 'Unknown';

export type RarityFilter = 'All' | 'Mythical' | 'Legendary' | 'Rare' | 'Uncommon' | 'Common';

export type FruitType = 'Natural' | 'Elemental' | 'Beast' | 'Unknown';

export interface StockFruitItem {
  id: string;
  name: string;
  rarity: FruitRarity;
  type: FruitType;
  beliPrice: number | null;
  robuxPrice: number | null;
}

export interface StockSectionDto {
  stockType: StockType;
  items: StockFruitItem[];
  snapshotHash: string | null;
  sourceName: string | null;
  fetchedAtUtc: string | null;
  nextResetUtc: string;
  available: boolean;
}

export interface LatestStockResponse {
  normal: StockSectionDto;
  mirage: StockSectionDto;
  sourceName: string;
  fetchedAtUtc: string;
  nextResetUtc: string;
}

export type StockHistoryFilter = StockType | 'all';

export interface StockHistoryEntry {
  id: number;
  stockType: StockType;
  items: StockFruitItem[];
  sourceName: string;
  fetchedAtUtc: string;
  snapshotHash: string;
}

export interface StockHistoryResponse {
  type: StockHistoryFilter;
  limit: number;
  count: number;
  history: StockHistoryEntry[];
}

export interface FruitsCatalogResponse {
  count: number;
  fruits: StockFruitItem[];
}

export interface DeviceSubscribeRequest {
  expoPushToken: string;
  watchlist: string[];
  notifyNormal: boolean;
  notifyMirage: boolean;
  isActive?: boolean;
}

export interface DeviceSubscribeResponse {
  id: number;
  expoPushToken: string;
  watchlist: string[];
  notifyNormal: boolean;
  notifyMirage: boolean;
  isActive: boolean;
  updatedAtUtc: string;
}

export interface AdminTestPushRequest {
  expoPushToken: string;
  fruitName?: string;
  stockType?: StockType;
  title?: string;
  body?: string;
}

export interface PushDeliveryResult {
  token: string;
  success: boolean;
  status: string;
  ticketId: string | null;
  errorMessage: string | null;
}

export interface AdminTestPushResponse {
  simulatedFruit: string;
  stockType: StockType;
  delivery: PushDeliveryResult;
}

export interface HealthResponse {
  status: string;
  utcNow: string;
  snapshotCount: number;
  activeDevices: number;
}
