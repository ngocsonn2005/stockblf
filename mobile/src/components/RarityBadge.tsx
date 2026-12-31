import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getRarityStyle } from '../theme/colors';
import type { FruitRarity } from '../types/api';

interface RarityBadgeProps {
  rarity: FruitRarity;
  compact?: boolean;
}

export function RarityBadge({ rarity, compact = false }: RarityBadgeProps) {
  const palette = getRarityStyle(rarity);

  return (
    <View
      style={[
        styles.badge,
        compact ? styles.badgeCompact : null,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: palette.text }]} />
      <Text style={[styles.label, compact ? styles.labelCompact : null, { color: palette.text }]}>
        {rarity}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  labelCompact: {
    fontSize: 11,
  },
});
