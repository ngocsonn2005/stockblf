import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CountdownTimer } from '../components/CountdownTimer';
import { FruitStockCard } from '../components/FruitStockCard';
import { StockHistoryModal } from '../components/StockHistoryModal';
import { useLatestStock } from '../hooks/useStockQueries';
import { useAppStore } from '../store/useAppStore';
import { colors } from '../theme/colors';
import type { StockFruitItem, StockType } from '../types/api';
import { formatFetchedTime, formatSourceLabel } from '../utils/formatters';

interface StockScreenProps {
  onOpenSettings: () => void;
}

export function StockScreen({ onOpenSettings }: StockScreenProps) {
  const [selectedType, setSelectedType] = useState<StockType>('normal');
  const [historyVisible, setHistoryVisible] = useState<boolean>(false);

  const watchlist = useAppStore((s) => s.watchlist);
  const toggleFruit = useAppStore((s) => s.toggleFruit);
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);

  const {
    data,
    isLoading,
    isRefetching,
    isError,
    error,
    refetch,
  } = useLatestStock();

  const watchedSet = useMemo(() => new Set(watchlist), [watchlist]);

  const activeSection = selectedType === 'normal' ? data?.normal : data?.mirage;
  const accentColor =
    selectedType === 'normal' ? colors.accentNormal : colors.accentMirage;
  const accentBg =
    selectedType === 'normal' ? colors.accentNormalBg : colors.accentMirageBg;

  const sortedItems = useMemo<StockFruitItem[]>(() => {
    const items = activeSection?.items ?? [];
    // Put watched fruits first so users spot matches immediately, preserving original order within groups
    return [...items].sort((a, b) => {
      const aWatched = watchedSet.has(a.id) ? 1 : 0;
      const bWatched = watchedSet.has(b.id) ? 1 : 0;
      return bWatched - aWatched;
    });
  }, [activeSection?.items, watchedSet]);

  const matchedCount = useMemo(
    () => sortedItems.filter((item) => watchedSet.has(item.id)).length,
    [sortedItems, watchedSet],
  );

  const handleRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const renderItem = useCallback(
    ({ item }: { item: StockFruitItem }) => (
      <FruitStockCard
        fruit={item}
        isWatched={watchedSet.has(item.id)}
        onToggleWatch={toggleFruit}
      />
    ),
    [watchedSet, toggleFruit],
  );

  const keyExtractor = useCallback((item: StockFruitItem) => item.id, []);

  const sectionSource = activeSection?.sourceName ?? data?.sourceName ?? null;
  const sectionFetchedAt = activeSection?.fetchedAtUtc ?? data?.fetchedAtUtc ?? null;
  const sectionNextReset = activeSection?.nextResetUtc ?? data?.nextResetUtc ?? '';

  const renderHeader = () => (
    <View style={styles.listHeader}>
      {/* Segmented Control */}
      <View style={styles.segmented}>
        <Pressable
          onPress={() => setSelectedType('normal')}
          style={[
            styles.segmentBtn,
            selectedType === 'normal' ? styles.segmentActiveNormal : null,
          ]}
        >
          <Ionicons
            name="storefront-outline"
            size={16}
            color={selectedType === 'normal' ? colors.accentNormal : colors.textSecondary}
          />
          <Text
            style={[
              styles.segmentText,
              selectedType === 'normal' ? styles.segmentTextActiveNormal : null,
            ]}
          >
            Normal Stock
          </Text>
          {data ? (
            <View style={styles.segmentCount}>
              <Text style={styles.segmentCountText}>{data.normal.items.length}</Text>
            </View>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => setSelectedType('mirage')}
          style={[
            styles.segmentBtn,
            selectedType === 'mirage' ? styles.segmentActiveMirage : null,
          ]}
        >
          <Ionicons
            name="sparkles-outline"
            size={16}
            color={selectedType === 'mirage' ? colors.accentMirage : colors.textSecondary}
          />
          <Text
            style={[
              styles.segmentText,
              selectedType === 'mirage' ? styles.segmentTextActiveMirage : null,
            ]}
          >
            Mirage Stock
          </Text>
          {data ? (
            <View style={styles.segmentCount}>
              <Text style={styles.segmentCountText}>{data.mirage.items.length}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Countdown & Metadata Hero */}
      {data ? (
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <CountdownTimer
              nextResetUtc={sectionNextReset}
              accentColor={accentColor}
              onResetDue={handleRefresh}
            />
            <View style={styles.heroRightCol}>
              <View style={[styles.cycleBadge, { backgroundColor: accentBg }]}>
                <Text style={[styles.cycleBadgeText, { color: accentColor }]}>
                  {selectedType === 'normal' ? 'Chu kỳ 4 giờ' : 'Chu kỳ 2 giờ'}
                </Text>
              </View>
              <Pressable
                onPress={() => setHistoryVisible(true)}
                style={({ pressed }) => [styles.historyBtn, pressed ? styles.pressed : null]}
              >
                <Ionicons name="time-outline" size={14} color={colors.textPrimary} />
                <Text style={styles.historyBtnText}>Lịch sử gần đây</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Ionicons name="globe-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaLabel}>Nguồn:</Text>
              <Text style={styles.metaValue}>
                {formatSourceLabel(sectionSource)}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaLabel}>Cập nhật:</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {formatFetchedTime(sectionFetchedAt)}
              </Text>
            </View>
          </View>

          {matchedCount > 0 ? (
            <View style={styles.matchBanner}>
              <Ionicons name="notifications" size={16} color={colors.watchlistText} />
              <Text style={styles.matchBannerText}>
                Có {matchedCount} trái trong Watchlist của bạn đang mở bán!
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <View style={styles.stateCard}>
          <ActivityIndicator size="large" color={accentColor} />
          <Text style={styles.stateTitle}>Đang tải dữ liệu stock...</Text>
          <Text style={styles.stateSubtitle}>{apiBaseUrl}</Text>
        </View>
      );
    }

    if (isError) {
      const errorMessage =
        error instanceof Error ? error.message : 'Không thể tải dữ liệu từ Backend.';
      return (
        <View style={styles.stateCard}>
          <View style={[styles.stateIconWrap, { backgroundColor: colors.dangerBg }]}>
            <Ionicons name="cloud-offline-outline" size={28} color={colors.danger} />
          </View>
          <Text style={styles.stateTitle}>Không thể kết nối Backend</Text>
          <Text style={styles.stateSubtitle}>{errorMessage}</Text>
          <Text style={styles.stateHint}>
            API hiện tại: {apiBaseUrl}
          </Text>
          <View style={styles.stateActions}>
            <Pressable
              onPress={handleRefresh}
              style={({ pressed }) => [styles.retryBtn, pressed ? styles.pressed : null]}
            >
              <Ionicons name="refresh" size={16} color="#06101C" />
              <Text style={styles.retryBtnText}>Thử lại</Text>
            </Pressable>
            <Pressable
              onPress={onOpenSettings}
              style={({ pressed }) => [styles.settingsActionBtn, pressed ? styles.pressed : null]}
            >
              <Ionicons name="settings-outline" size={16} color={colors.textPrimary} />
              <Text style={styles.settingsActionBtnText}>Đổi API URL</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    if (selectedType === 'mirage' && activeSection && !activeSection.available) {
      return (
        <View style={styles.stateCard}>
          <View style={[styles.stateIconWrap, { backgroundColor: colors.accentMirageBg }]}>
            <Ionicons name="sparkles-outline" size={28} color={colors.accentMirage} />
          </View>
          <Text style={styles.stateTitle}>
            Mirage Stock tạm chưa có dữ liệu từ nguồn hiện tại
          </Text>
          <Text style={styles.stateSubtitle}>
            Nguồn dự phòng ({formatSourceLabel(data?.sourceName ?? null)}) hiện chỉ cập nhật
            Normal Stock. Khi nguồn Mirage khả dụng trở lại, danh sách sẽ tự động hiển thị tại đây.
          </Text>
          <Pressable
            onPress={handleRefresh}
            style={({ pressed }) => [styles.settingsActionBtn, pressed ? styles.pressed : null]}
          >
            <Ionicons name="refresh-outline" size={16} color={colors.textPrimary} />
            <Text style={styles.settingsActionBtnText}>Kiểm tra lại ngay</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.stateCard}>
        <View style={[styles.stateIconWrap, { backgroundColor: colors.accentNormalBg }]}>
          <Ionicons name="cube-outline" size={28} color={colors.accentNormal} />
        </View>
        <Text style={styles.stateTitle}>Chưa có trái nào trong đợt stock này</Text>
        <Text style={styles.stateSubtitle}>Kéo xuống để làm mới dữ liệu từ Backend.</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.screenTitle}>Blox Fruit Stock</Text>
          <Text style={styles.screenSubtitle}>Tự động làm mới mỗi 60 giây</Text>
        </View>

        <View style={styles.topBarRight}>
          <View style={styles.watchCountBadge}>
            <Ionicons name="notifications" size={13} color={colors.watchlistText} />
            <Text style={styles.watchCountText}>{watchlist.length}</Text>
          </View>
          <Pressable
            onPress={onOpenSettings}
            style={({ pressed }) => [styles.iconBtn, pressed ? styles.pressed : null]}
            accessibilityLabel="Cài đặt Backend API"
          >
            <Ionicons name="settings-outline" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={sortedItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={ListSeparator}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={accentColor}
            colors={[accentColor]}
            progressBackgroundColor={colors.surface}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      <StockHistoryModal
        visible={historyVisible}
        initialFilter={selectedType}
        onClose={() => setHistoryVisible(false)}
      />
    </SafeAreaView>
  );
}

function ListSeparator() {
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
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  watchCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.watchlistBadgeBg,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  watchCountText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.watchlistText,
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
  listContent: {
    padding: 16,
    paddingBottom: 32,
    flexGrow: 1,
  },
  listHeader: {
    gap: 14,
    marginBottom: 16,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  segmentActiveNormal: {
    backgroundColor: colors.accentNormalBg,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  segmentActiveMirage: {
    backgroundColor: colors.accentMirageBg,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.4)',
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  segmentTextActiveNormal: {
    color: colors.accentNormal,
  },
  segmentTextActiveMirage: {
    color: colors.accentMirage,
  },
  segmentCount: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  segmentCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroRightCol: {
    alignItems: 'flex-end',
    gap: 8,
  },
  cycleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cycleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  historyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  metaGrid: {
    gap: 6,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaLabel: {
    fontSize: 12.5,
    color: colors.textMuted,
    fontWeight: '600',
  },
  metaValue: {
    flex: 1,
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '700',
  },
  matchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.watchlistBadgeBg,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  matchBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.watchlistText,
  },
  stateCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  stateIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  stateHint: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  stateActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accentNormal,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#06101C',
  },
  settingsActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  settingsActionBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  separator: {
    height: 10,
  },
  pressed: {
    opacity: 0.78,
  },
});
