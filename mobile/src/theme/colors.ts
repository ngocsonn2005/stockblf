import type { FruitRarity } from '../types/api';

export const colors = {
  bg: '#0B0F17',
  surface: '#131A26',
  surfaceAlt: '#1A2333',
  surfacePressed: '#212D40',
  border: '#223047',
  borderSubtle: '#1B2537',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

  accentNormal: '#38BDF8',
  accentNormalBg: 'rgba(56, 189, 248, 0.14)',
  accentMirage: '#A855F7',
  accentMirageBg: 'rgba(168, 85, 247, 0.16)',

  watchlistBorder: '#F59E0B',
  watchlistBg: '#1C1810',
  watchlistBadgeBg: 'rgba(245, 158, 11, 0.18)',
  watchlistText: '#FBBF24',

  success: '#34D399',
  successBg: 'rgba(52, 211, 153, 0.15)',
  danger: '#F87171',
  dangerBg: 'rgba(248, 113, 113, 0.15)',

  tabBarBg: '#0E1420',
  overlay: 'rgba(5, 8, 14, 0.78)',
} as const;

export interface RarityStyle {
  text: string;
  bg: string;
  border: string;
}

export const rarityStyles: Record<FruitRarity, RarityStyle> = {
  Common: {
    text: '#CBD5E1',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
  },
  Uncommon: {
    text: '#34D399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.38)',
  },
  Rare: {
    text: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
  },
  Legendary: {
    text: '#C084FC',
    bg: 'rgba(192, 132, 252, 0.16)',
    border: 'rgba(192, 132, 252, 0.42)',
  },
  Mythical: {
    text: '#FB7185',
    bg: 'rgba(251, 113, 133, 0.18)',
    border: 'rgba(251, 113, 133, 0.48)',
  },
  Unknown: {
    text: '#94A3B8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.3)',
  },
};

export function getRarityStyle(rarity: FruitRarity): RarityStyle {
  return rarityStyles[rarity] ?? rarityStyles.Unknown;
}
