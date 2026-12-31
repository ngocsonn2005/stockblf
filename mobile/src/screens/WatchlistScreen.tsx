import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RarityBadge } from '../components/RarityBadge';
import { useFruitsCatalog } from '../hooks/useStockQueries';
import { useAppStore } from '../store/useAppStore';
import { colors, getRarityStyle } from '../theme/colors';
import type { RarityFilter, StockFruitItem } from '../types/api';
import { formatBeli, formatRobux } from '../utils/formatters';

interface WatchlistScreenProps {
  onOpenSettings: () => void;
}

const RARITY_FILTERS: readonly RarityFilter[] = [
  'All',
  'Mythical',
  'Legendary',
  'Rare',
  'Uncommon',
  'Common',
];

export function WatchlistScreen({ onOpenSettings }: WatchlistScreenProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('All');

  const watchlist = useAppStore((s) => s.watchlist);
  const notifyNormal = useAppStore((s) => s.notifyNormal);
  const notifyMirage = useAppStore((s) => s.notifyMirage);
  const toggleFruit = useAppStore((s) => s.toggleFruit);
  const setNotifyNormal = useAppStore((s) => s.setNotifyNormal);
  const setNotifyMirage = useAppStore((s) => s.setNotifyMirage);
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);

  const {
    data,
    isLoading,
    isRefetching,
    isError,
    error,
    refetch,
  } = useFruitsCatalog();

  const watchedSet = useMemo(() => new Set(watchlist), [watchlist]);

  const filteredFruits = useMemo<StockFruitItem[]>(() => {
    const allFruits = data?.fruits ?? [];
    const term = searchQuery.trim().toLowerCase();

    return allFruits.filter((fruit) => {
      const matchesRarity =
        rarityFilter === 'All' || fruit.rarity === rarityFilter;
      if (!matchesRarity) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        fruit.name.toLowerCase().includes(term) ||
        fruit.id.toLowerCase().includes(term)
      );
    });
  }, [data?.fruits, rarityFilter, searchQuery]);

  const handleRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const renderFruitRow = useCallback(
    ({ item }: { item: StockFruitItem }) => {
      const isWatched = watchedSet.has(item.id);
      return (
        <Pressable
          onPress={() => toggleFruit(item.id)}
          style={({ pressed }) => [
            styles.fruitRow,
            isWatched ? styles.fruitRowWatched : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <View style={styles.fruitLeft}>
            <View style={styles.fruitNameRow}>
              <Text style={styles.fruitName}>{item.name}</Text>
              <RarityBadge rarity={item.rarity} compact />
            </View>
            <View style={styles.fruitMetaRow}>
              <Text style={styles.fruitType}>{item.type}</Text>
              <Text style={styles.metaDot}>•</Text>
              <Text style={styles.fruitBeli}>{formatBeli(item.beliPrice)}</Text>
              <Text style={styles.metaDot}>•</Text>
              <Text style={styles.fruitRobux}>{formatRobux(item.robuxPrice)}</Text>
            </View>
          </View>

          <Switch
            value={isWatched}
            onValueChange={() => toggleFruit(item.id)}
            trackColor={{ false: colors.surfaceAlt, true: 'rgba(245, 158, 11, 0.5)' }}
            thumbColor={isWatched ? colors.watchlistText : colors.textSecondary}
            ios_backgroundColor={colors.surfaceAlt}
          />
        </Pressable>
      );
    },
    [watchedSet, toggleFruit],
  );

  const keyExtractor = useCallback((item: StockFruitItem) => item.id, []);

  const totalFruitsCount = data?.count ?? 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.screenTitle}>Watchlist</Text>
          <Text style={styles.screenSubtitle}>
            Đang theo dõi {watchlist.length}
            {totalFruitsCount > 0 ? ` / ${totalFruitsCount} trái` : ' trái'}
          </Text>
        </View>

        <Pressable
          onPress={onOpenSettings}
          style={({ pressed }) => [styles.iconBtn, pressed ? styles.pressed : null]}
          accessibilityLabel="Cài đặt Backend API"
        >
          <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      {/* Static Controls Header (outside FlatList so TextInput keeps focus cleanly) */}
      <View style={styles.controlsContainer}>
        {/* Notification Channel Switches */}
        <View style={styles.notifyCard}>
          <View style={styles.notifyRow}>
            <View style={styles.notifyInfo}>
              <Ionicons name="storefront-outline" size={18} color={colors.accentNormal} />
              <View style={styles.notifyTextCol}>
                <Text style={styles.notifyTitle}>Thông báo Normal Stock</Text>
                <Text style={styles.notifyDesc}>Đổi stock mỗi 4 giờ</Text>
              </View>
            </View>
            <Switch
              value={notifyNormal}
              onValueChange={setNotifyNormal}
              trackColor={{ false: colors.surfaceAlt, true: 'rgba(56, 189, 248, 0.45)' }}
              thumbColor={notifyNormal ? colors.accentNormal : colors.textSecondary}
              ios_backgroundColor={colors.surfaceAlt}
            />
          </View>

          <View style={styles.notifyDivider} />

          <View style={styles.notifyRow}>
            <View style={styles.notifyInfo}>
              <Ionicons name="sparkles-outline" size={18} color={colors.accentMirage} />
              <View style={styles.notifyTextCol}>
                <Text style={styles.notifyTitle}>Thông báo Mirage Stock</Text>
                <Text style={styles.notifyDesc}>Đổi stock mỗi 2 giờ</Text>
              </View>
            </View>
            <Switch
              value={notifyMirage}
              onValueChange={setNotifyMirage}
              trackColor={{ false: colors.surfaceAlt, true: 'rgba(168, 85, 247, 0.5)' }}
              thumbColor={notifyMirage ? colors.accentMirage : colors.textSecondary}
              ios_backgroundColor={colors.surfaceAlt}
            />
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm trái ác quỷ (VD: Kitsune, Dough, Dragon...)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Rarity Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {RARITY_FILTERS.map((filter) => {
            const active = rarityFilter === filter;
            const palette = filter === 'All' ? null : getRarityStyle(filter);
            return (
              <Pressable
                key={filter}
                onPress={() => setRarityFilter(filter)}
                style={[
                  styles.filterChip,
                  active
                    ? {
                        backgroundColor: palette ? palette.bg : colors.accentNormalBg,
                        borderColor: palette ? palette.border : colors.accentNormal,
                      }
                    : null,
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active
                      ? { color: palette ? palette.text : colors.accentNormal }
                      : null,
                  ]}
                >
                  {filter}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Fruits Catalog List */}
      <FlatList
        data={filteredFruits}
        keyExtractor={keyExtractor}
        renderItem={renderFruitRow}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={RowSeparator}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.accentNormal}
            colors={[colors.accentNormal]}
            progressBackgroundColor={colors.surface}
          />
        }
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="large" color={colors.accentNormal} />
              <Text style={styles.stateTitle}>Đang tải danh sách trái ác quỷ...</Text>
            </View>
          ) : isError ? (
            <View style={styles.stateBox}>
              <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
              <Text style={styles.stateTitle}>Không tải được danh sách trái</Text>
              <Text style={styles.stateSub}>
                {error instanceof Error ? error.message : 'Lỗi kết nối Backend.'}
              </Text>
              <Text style={styles.stateHint}>API: {apiBaseUrl}</Text>
              <View style={styles.stateActions}>
                <Pressable onPress={handleRefresh} style={styles.retryBtn}>
                  <Text style={styles.retryBtnText}>Thử lại</Text>
                </Pressable>
                <Pressable onPress={onOpenSettings} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Đổi API URL</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.stateBox}>
              <Ionicons name="search-outline" size={28} color={colors.textMuted} />
              <Text style={styles.stateTitle}>Không tìm thấy trái phù hợp</Text>
              <Text style={styles.stateSub}>
                Thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc All.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

function RowSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  notifyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  notifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 12,
  },
  notifyInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  notifyTextCol: {
    flex: 1,
    gap: 1,
  },
  notifyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  notifyDesc: {
    fontSize: 12,
    color: colors.textMuted,
  },
  notifyDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 32,
    flexGrow: 1,
  },
  fruitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  fruitRowWatched: {
    backgroundColor: colors.watchlistBg,
    borderColor: colors.watchlistBorder,
  },
  fruitLeft: {
    flex: 1,
    gap: 5,
  },
  fruitNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  fruitName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  fruitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  fruitType: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  metaDot: {
    fontSize: 12,
    color: colors.textMuted,
  },
  fruitBeli: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.success,
    fontVariant: ['tabular-nums'],
  },
  fruitRobux: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  separator: {
    height: 8,
  },
  stateBox: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  stateTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  stateHint: {
    fontSize: 12,
    color: colors.textMuted,
  },
  stateActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    backgroundColor: colors.accentNormal,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  retryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#06101C',
  },
  secondaryBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
});
