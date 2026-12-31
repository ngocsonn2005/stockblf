import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useStockHistory } from '../hooks/useStockQueries';
import { useAppStore } from '../store/useAppStore';
import { colors, getRarityStyle } from '../theme/colors';
import type { StockHistoryEntry, StockHistoryFilter } from '../types/api';
import { formatFetchedTime, formatSourceLabel } from '../utils/formatters';

interface StockHistoryModalProps {
  visible: boolean;
  initialFilter: StockHistoryFilter;
  onClose: () => void;
}

const FILTER_OPTIONS: ReadonlyArray<{ value: StockHistoryFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'normal', label: 'Normal' },
  { value: 'mirage', label: 'Mirage' },
];

export function StockHistoryModal({
  visible,
  initialFilter,
  onClose,
}: StockHistoryModalProps) {
  const [filter, setFilter] = useState<StockHistoryFilter>(initialFilter);
  const watchlist = useAppStore((s) => s.watchlist);

  useEffect(() => {
    if (visible) {
      setFilter(initialFilter);
    }
  }, [visible, initialFilter]);

  const watchedSet = useMemo(() => new Set(watchlist), [watchlist]);

  const { data, isLoading, isRefetching, isError, error, refetch } = useStockHistory(
    filter,
    15,
    visible,
  );

  const renderEntry = ({ item }: { item: StockHistoryEntry }) => {
    const isMirage = item.stockType === 'mirage';
    const matchedCount = item.items.filter((f) => watchedSet.has(f.id)).length;

    return (
      <View
        style={[
          styles.entryCard,
          matchedCount > 0 ? styles.entryCardMatched : null,
        ]}
      >
        <View style={styles.entryHeader}>
          <View
            style={[
              styles.typeBadge,
              {
                backgroundColor: isMirage
                  ? colors.accentMirageBg
                  : colors.accentNormalBg,
              },
            ]}
          >
            <Ionicons
              name={isMirage ? 'sparkles-outline' : 'storefront-outline'}
              size={12}
              color={isMirage ? colors.accentMirage : colors.accentNormal}
            />
            <Text
              style={[
                styles.typeBadgeText,
                { color: isMirage ? colors.accentMirage : colors.accentNormal },
              ]}
            >
              {isMirage ? 'Mirage' : 'Normal'}
            </Text>
          </View>

          <Text style={styles.sourceText}>{formatSourceLabel(item.sourceName)}</Text>
        </View>

        <View style={styles.timeRow}>
          <Ionicons name="time-outline" size={13} color={colors.textMuted} />
          <Text style={styles.timeText}>{formatFetchedTime(item.fetchedAtUtc)}</Text>
        </View>

        <View style={styles.fruitsWrap}>
          {item.items.map((fruit) => {
            const isWatched = watchedSet.has(fruit.id);
            const rarityPalette = getRarityStyle(fruit.rarity);
            return (
              <View
                key={`${item.id}-${fruit.id}`}
                style={[
                  styles.fruitChip,
                  isWatched
                    ? styles.fruitChipWatched
                    : {
                        backgroundColor: rarityPalette.bg,
                        borderColor: rarityPalette.border,
                      },
                ]}
              >
                {isWatched ? (
                  <Ionicons
                    name="notifications"
                    size={11}
                    color={colors.watchlistText}
                  />
                ) : null}
                <Text
                  style={[
                    styles.fruitChipText,
                    { color: isWatched ? colors.watchlistText : rarityPalette.text },
                  ]}
                >
                  {fruit.name}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="time-outline" size={20} color={colors.accentNormal} />
              <Text style={styles.title}>Lịch sử Stock gần đây</Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() => void refetch()}
                disabled={isRefetching}
                style={({ pressed }) => [styles.iconBtn, pressed ? styles.pressed : null]}
                accessibilityLabel="Làm mới lịch sử"
              >
                {isRefetching ? (
                  <ActivityIndicator size="small" color={colors.accentNormal} />
                ) : (
                  <Ionicons name="refresh-outline" size={18} color={colors.textSecondary} />
                )}
              </Pressable>

              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.iconBtn, pressed ? styles.pressed : null]}
                accessibilityLabel="Đóng lịch sử"
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setFilter(opt.value)}
                  style={[
                    styles.filterPill,
                    active ? styles.filterPillActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      active ? styles.filterPillTextActive : null,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* History List */}
          {isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="large" color={colors.accentNormal} />
              <Text style={styles.stateText}>Đang tải lịch sử stock...</Text>
            </View>
          ) : isError ? (
            <View style={styles.stateBox}>
              <Ionicons name="alert-circle-outline" size={28} color={colors.danger} />
              <Text style={styles.stateTitle}>Không tải được lịch sử</Text>
              <Text style={styles.stateText}>
                {error instanceof Error ? error.message : 'Lỗi kết nối Backend.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={data?.history ?? []}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderEntry}
              ItemSeparatorComponent={EntrySeparator}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.stateBox}>
                  <Ionicons name="albums-outline" size={28} color={colors.textMuted} />
                  <Text style={styles.stateTitle}>Chưa có lịch sử cho mục này</Text>
                  <Text style={styles.stateText}>
                    Các đợt đổi stock mới sẽ tự động được lưu lại tại đây.
                  </Text>
                </View>
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

function EntrySeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    maxHeight: '85%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17.5,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterPillActive: {
    backgroundColor: colors.accentNormalBg,
    borderColor: colors.accentNormal,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  filterPillTextActive: {
    color: colors.accentNormal,
  },
  listContent: {
    paddingBottom: 6,
  },
  entryCard: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 12,
    gap: 8,
  },
  entryCardMatched: {
    borderColor: colors.watchlistBorder,
    backgroundColor: colors.watchlistBg,
  },
  entryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  typeBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  sourceText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timeText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  fruitsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fruitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  fruitChipWatched: {
    backgroundColor: colors.watchlistBadgeBg,
    borderColor: colors.watchlistBorder,
  },
  fruitChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  separator: {
    height: 8,
  },
  stateBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  stateTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  stateText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});
