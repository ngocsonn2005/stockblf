import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { stockApi } from '../api/stockApi';
import {
  truncateExpoToken,
  type PushPermissionStatus,
} from '../services/notifications';
import { useAppStore } from '../store/useAppStore';
import { colors } from '../theme/colors';
import { formatFetchedTime, normalizeApiBaseUrl } from '../utils/formatters';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

interface ActionFeedback {
  ok: boolean;
  message: string;
}

const PRESET_URLS = [
  { label: 'Android Emulator', url: 'http://10.0.2.2:5099' },
  { label: 'Localhost', url: 'http://localhost:5099' },
] as const;

function getPushBadgeInfo(status: PushPermissionStatus): {
  label: string;
  color: string;
  bg: string;
  icon: 'checkmark-circle' | 'close-circle' | 'phone-portrait-outline' | 'alert-circle' | 'sync';
} {
  switch (status) {
    case 'granted':
      return {
        label: 'Đã cấp quyền',
        color: colors.success,
        bg: colors.successBg,
        icon: 'checkmark-circle',
      };
    case 'denied':
      return {
        label: 'Chưa cấp quyền',
        color: colors.danger,
        bg: colors.dangerBg,
        icon: 'close-circle',
      };
    case 'simulator':
      return {
        label: 'Đang chạy trên máy ảo',
        color: colors.watchlistText,
        bg: colors.watchlistBadgeBg,
        icon: 'phone-portrait-outline',
      };
    case 'error':
      return {
        label: 'Lỗi đăng ký',
        color: colors.danger,
        bg: colors.dangerBg,
        icon: 'alert-circle',
      };
    case 'registering':
    case 'idle':
    default:
      return {
        label: 'Đang kiểm tra...',
        color: colors.accentNormal,
        bg: colors.accentNormalBg,
        icon: 'sync',
      };
  }
}

export function SettingsModal({ visible, onClose }: SettingsModalProps) {
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useAppStore((s) => s.setApiBaseUrl);
  const expoPushToken = useAppStore((s) => s.expoPushToken);
  const pushStatus = useAppStore((s) => s.pushStatus);
  const pushStatusMessage = useAppStore((s) => s.pushStatusMessage);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const syncError = useAppStore((s) => s.syncError);
  const lastSyncedAtUtc = useAppStore((s) => s.lastSyncedAtUtc);
  const refreshPushRegistration = useAppStore((s) => s.refreshPushRegistration);
  const syncSubscriptionIfReady = useAppStore((s) => s.syncSubscriptionIfReady);
  const queryClient = useQueryClient();

  const [draftUrl, setDraftUrl] = useState<string>(apiBaseUrl);
  const [testingHealth, setTestingHealth] = useState<boolean>(false);
  const [healthResult, setHealthResult] = useState<ActionFeedback | null>(null);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [sendingTestPush, setSendingTestPush] = useState<boolean>(false);
  const [testPushResult, setTestPushResult] = useState<ActionFeedback | null>(null);

  useEffect(() => {
    if (visible) {
      setDraftUrl(apiBaseUrl);
      setHealthResult(null);
      setTestPushResult(null);
      setCopiedToken(false);
    }
  }, [visible, apiBaseUrl]);

  const handleTestConnection = async () => {
    const normalized = normalizeApiBaseUrl(draftUrl);
    setTestingHealth(true);
    setHealthResult(null);
    const startMs = Date.now();
    try {
      const health = await stockApi.checkHealth(normalized);
      const latency = Date.now() - startMs;
      setHealthResult({
        ok: true,
        message: `Kết nối thành công (${latency}ms) • ${health.snapshotCount} snapshot, ${health.activeDevices} thiết bị.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối Backend.';
      setHealthResult({ ok: false, message: msg });
    } finally {
      setTestingHealth(false);
    }
  };

  const handleSave = () => {
    const normalized = normalizeApiBaseUrl(draftUrl);
    setApiBaseUrl(normalized);
    void queryClient.invalidateQueries();
    onClose();
  };

  const handleCopyToken = async () => {
    if (!expoPushToken) {
      return;
    }
    await Clipboard.setStringAsync(expoPushToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleReRegisterPush = async () => {
    setTestPushResult(null);
    await refreshPushRegistration();
  };

  const handleManualSync = async () => {
    await syncSubscriptionIfReady();
  };

  const handleSendTestPush = async () => {
    if (!expoPushToken) {
      setTestPushResult({
        ok: false,
        message: 'Chưa có ExpoPushToken. Hãy chạy trên điện thoại thật và cấp quyền thông báo.',
      });
      return;
    }

    const targetUrl = normalizeApiBaseUrl(draftUrl);
    setSendingTestPush(true);
    setTestPushResult(null);

    try {
      const response = await stockApi.sendAdminTestPush(targetUrl, {
        expoPushToken,
        fruitName: 'Kitsune',
        stockType: 'mirage',
      });

      if (response.delivery.success) {
        setTestPushResult({
          ok: true,
          message: `Đã gửi thông báo ${response.simulatedFruit} (Mirage)! Ticket: ${response.delivery.ticketId ?? 'ok'}`,
        });
      } else {
        setTestPushResult({
          ok: false,
          message: `Expo từ chối (${response.delivery.status}): ${response.delivery.errorMessage ?? 'Không rõ nguyên nhân'}`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể gọi /api/v1/admin/test-push.';
      setTestPushResult({ ok: false, message: msg });
    } finally {
      setSendingTestPush(false);
    }
  };

  const pushBadge = getPushBadgeInfo(pushStatus);
  const isRegisteringPush = pushStatus === 'registering';

  const syncSummaryText =
    syncStatus === 'syncing'
      ? 'Đang đồng bộ lên Backend...'
      : syncStatus === 'synced'
        ? `Đã đồng bộ: ${formatFetchedTime(lastSyncedAtUtc)}`
        : syncStatus === 'error'
          ? `Lỗi đồng bộ: ${syncError ?? 'Không thể kết nối'}`
          : expoPushToken
            ? 'Chưa đồng bộ với Backend hiện tại'
            : 'Chờ ExpoPushToken để đồng bộ';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="settings-outline" size={20} color={colors.accentNormal} />
              <Text style={styles.title}>Cài đặt & Thông báo</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={styles.closeBtn}
              accessibilityLabel="Đóng cài đặt"
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            {/* Section 1: Backend API */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Ionicons name="server-outline" size={16} color={colors.accentNormal} />
                <Text style={styles.sectionTitle}>Backend API URL</Text>
              </View>

              <Text style={styles.description}>
                Khi test trên điện thoại thật qua Expo Go, nhập IP LAN máy tính chạy ASP.NET Core,
                ví dụ: <Text style={styles.mono}>http://192.168.1.10:5099</Text>
              </Text>

              <TextInput
                value={draftUrl}
                onChangeText={(text) => {
                  setDraftUrl(text);
                  setHealthResult(null);
                }}
                placeholder="http://192.168.1.x:5099"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
              />

              <View style={styles.presetsRow}>
                {PRESET_URLS.map((preset) => (
                  <Pressable
                    key={preset.url}
                    onPress={() => {
                      setDraftUrl(preset.url);
                      setHealthResult(null);
                    }}
                    style={({ pressed }) => [
                      styles.presetChip,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <Text style={styles.presetChipText}>{preset.label}</Text>
                  </Pressable>
                ))}
              </View>

              {healthResult ? (
                <View
                  style={[
                    styles.statusBox,
                    healthResult.ok ? styles.statusSuccess : styles.statusError,
                  ]}
                >
                  <Ionicons
                    name={healthResult.ok ? 'checkmark-circle' : 'alert-circle'}
                    size={17}
                    color={healthResult.ok ? colors.success : colors.danger}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: healthResult.ok ? colors.success : colors.danger },
                    ]}
                  >
                    {healthResult.message}
                  </Text>
                </View>
              ) : null}

              <View style={styles.actions}>
                <Pressable
                  onPress={handleTestConnection}
                  disabled={testingHealth}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  {testingHealth ? (
                    <ActivityIndicator size="small" color={colors.textPrimary} />
                  ) : (
                    <>
                      <Ionicons name="pulse-outline" size={16} color={colors.textPrimary} />
                      <Text style={styles.secondaryBtnText}>Kiểm tra</Text>
                    </>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleSave}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Lưu & Tải lại</Text>
                </Pressable>
              </View>
            </View>

            {/* Section 2: Push Notification */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="notifications-outline" size={16} color={colors.watchlistText} />
                  <Text style={styles.sectionTitle}>Push Notification (Expo)</Text>
                </View>

                <Pressable
                  onPress={handleReRegisterPush}
                  disabled={isRegisteringPush}
                  style={({ pressed }) => [
                    styles.miniActionBtn,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  {isRegisteringPush ? (
                    <ActivityIndicator size="small" color={colors.accentNormal} />
                  ) : (
                    <>
                      <Ionicons name="refresh-outline" size={14} color={colors.accentNormal} />
                      <Text style={styles.miniActionText}>Đăng ký lại</Text>
                    </>
                  )}
                </Pressable>
              </View>

              {/* Permission / Device Status Pill */}
              <View style={[styles.pushStatusBadge, { backgroundColor: pushBadge.bg }]}>
                <Ionicons name={pushBadge.icon} size={16} color={pushBadge.color} />
                <Text style={[styles.pushStatusLabel, { color: pushBadge.color }]}>
                  {pushBadge.label}
                </Text>
              </View>

              {pushStatusMessage ? (
                <Text style={styles.pushMessage}>{pushStatusMessage}</Text>
              ) : null}

              {/* Token Row */}
              <View style={styles.tokenBox}>
                <View style={styles.tokenTextCol}>
                  <Text style={styles.tokenLabel}>ExpoPushToken</Text>
                  <Text style={styles.tokenValue} numberOfLines={1}>
                    {expoPushToken ? truncateExpoToken(expoPushToken) : 'Chưa có token'}
                  </Text>
                </View>

                {expoPushToken ? (
                  <Pressable
                    onPress={handleCopyToken}
                    style={({ pressed }) => [
                      styles.copyBtn,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <Ionicons
                      name={copiedToken ? 'checkmark' : 'copy-outline'}
                      size={15}
                      color={copiedToken ? colors.success : colors.textPrimary}
                    />
                    <Text
                      style={[
                        styles.copyBtnText,
                        copiedToken ? { color: colors.success } : null,
                      ]}
                    >
                      {copiedToken ? 'Đã copy' : 'Copy'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Backend Sync Row */}
              <View style={styles.syncRow}>
                <Ionicons
                  name={
                    syncStatus === 'synced'
                      ? 'cloud-done-outline'
                      : syncStatus === 'error'
                        ? 'cloud-offline-outline'
                        : 'cloud-upload-outline'
                  }
                  size={16}
                  color={
                    syncStatus === 'synced'
                      ? colors.success
                      : syncStatus === 'error'
                        ? colors.danger
                        : colors.textMuted
                  }
                />
                <Text
                  style={[
                    styles.syncText,
                    syncStatus === 'synced'
                      ? { color: colors.success }
                      : syncStatus === 'error'
                        ? { color: colors.danger }
                        : null,
                  ]}
                >
                  {syncSummaryText}
                </Text>
                {expoPushToken ? (
                  <Pressable
                    onPress={handleManualSync}
                    disabled={syncStatus === 'syncing'}
                    hitSlop={8}
                  >
                    <Text style={styles.syncNowLink}>Đồng bộ</Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Test Push Button */}
              <Pressable
                onPress={handleSendTestPush}
                disabled={sendingTestPush || !expoPushToken}
                style={({ pressed }) => [
                  styles.testPushBtn,
                  !expoPushToken ? styles.testPushBtnDisabled : null,
                  pressed && expoPushToken ? styles.pressed : null,
                ]}
              >
                {sendingTestPush ? (
                  <ActivityIndicator size="small" color="#06101C" />
                ) : (
                  <>
                    <Ionicons
                      name="paper-plane"
                      size={16}
                      color={expoPushToken ? '#06101C' : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.testPushBtnText,
                        !expoPushToken ? styles.testPushBtnTextDisabled : null,
                      ]}
                    >
                      Gửi thông báo test (Kitsune)
                    </Text>
                  </>
                )}
              </Pressable>

              {testPushResult ? (
                <View
                  style={[
                    styles.statusBox,
                    testPushResult.ok ? styles.statusSuccess : styles.statusError,
                  ]}
                >
                  <Ionicons
                    name={testPushResult.ok ? 'checkmark-circle' : 'alert-circle'}
                    size={17}
                    color={testPushResult.ok ? colors.success : colors.danger}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: testPushResult.ok ? colors.success : colors.danger },
                    ]}
                  >
                    {testPushResult.message}
                  </Text>
                </View>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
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
    maxHeight: '88%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 4,
  },
  sectionCard: {
    backgroundColor: colors.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 14,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  description: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  mono: {
    color: colors.accentNormal,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    color: colors.textPrimary,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  statusSuccess: {
    backgroundColor: colors.successBg,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  statusError: {
    backgroundColor: colors.dangerBg,
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  primaryBtn: {
    flex: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: colors.accentNormal,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#06101C',
  },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.accentNormalBg,
  },
  miniActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentNormal,
  },
  pushStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pushStatusLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  pushMessage: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  tokenBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tokenTextCol: {
    flex: 1,
    gap: 2,
  },
  tokenLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  tokenValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  syncText: {
    flex: 1,
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  syncNowLink: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentNormal,
  },
  testPushBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.watchlistBorder,
    marginTop: 2,
  },
  testPushBtnDisabled: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  testPushBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#06101C',
  },
  testPushBtnTextDisabled: {
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.8,
  },
});
