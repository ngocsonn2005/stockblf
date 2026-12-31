import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import type { StockFruitItem } from '../types/api';
import { formatBeli, formatRobux } from '../utils/formatters';
import { RarityBadge } from './RarityBadge';

interface FruitStockCardProps {
  fruit: StockFruitItem;
  isWatched: boolean;
  onToggleWatch: (fruitId: string) => void;
}

export function FruitStockCard({
  fruit,
  isWatched,
  onToggleWatch,
}: FruitStockCardProps) {
  return (
    <Pressable
      onPress={() => onToggleWatch(fruit.id)}
      style={({ pressed }) => [
        styles.card,
        isWatched ? styles.cardWatched : null,
        pressed ? styles.cardPressed : null,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${fruit.name}, ${fruit.rarity}, ${isWatched ? 'đang theo dõi' : 'chưa theo dõi'}`}
    >
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {fruit.name}
            </Text>
            {isWatched ? (
              <View style={styles.watchPill}>
                <Ionicons
                  name="notifications"
                  size={12}
                  color={colors.watchlistText}
                />
                <Text style={styles.watchPillText}>Watchlist</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.metaRow}>
            <RarityBadge rarity={fruit.rarity} compact />
            <Text style={styles.typeText}>{fruit.type}</Text>
          </View>
        </View>

        <View
          style={[
            styles.bellButton,
            isWatched ? styles.bellButtonActive : styles.bellButtonInactive,
          ]}
        >
          <Ionicons
            name={isWatched ? 'notifications' : 'notifications-outline'}
            size={18}
            color={isWatched ? colors.watchlistText : colors.textMuted}
          />
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.priceRow}>
        <View style={styles.priceCol}>
          <Text style={styles.priceLabel}>Beli</Text>
          <Text style={styles.beliValue}>{formatBeli(fruit.beliPrice)}</Text>
        </View>
        <View style={styles.priceColRight}>
          <Text style={styles.priceLabel}>Robux</Text>
          <Text style={styles.robuxValue}>{formatRobux(fruit.robuxPrice)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  cardWatched: {
    backgroundColor: colors.watchlistBg,
    borderColor: colors.watchlistBorder,
    borderWidth: 1.5,
  },
  cardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 7,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  watchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.watchlistBadgeBg,
  },
  watchPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.watchlistText,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  bellButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  bellButtonActive: {
    backgroundColor: colors.watchlistBadgeBg,
    borderColor: colors.watchlistBorder,
  },
  bellButtonInactive: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.borderSubtle,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceCol: {
    gap: 2,
  },
  priceColRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  priceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  beliValue: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.success,
    fontVariant: ['tabular-nums'],
  },
  robuxValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
