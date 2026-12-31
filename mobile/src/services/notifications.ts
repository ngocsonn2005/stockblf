import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const STOCK_ALERTS_CHANNEL_ID = 'stock-alerts';

export type PushPermissionStatus =
  | 'idle'
  | 'registering'
  | 'granted'
  | 'denied'
  | 'simulator'
  | 'error';

export interface PushRegistrationResult {
  status: Exclude<PushPermissionStatus, 'idle' | 'registering'>;
  token: string | null;
  message: string;
}

let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') {
    return;
  }
  handlerConfigured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// Configure immediately on module load so foreground banners and sound are always enabled
configureNotificationHandler();

async function ensureAndroidNotificationChannelAsync(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(STOCK_ALERTS_CHANNEL_ID, {
    name: 'Cảnh báo Stock Blox Fruits',
    description: 'Thông báo ưu tiên cao khi trái trong Watchlist vừa lên kệ.',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
    enableVibrate: true,
    enableLights: true,
    lightColor: '#F59E0B',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function resolveEasProjectId(): string | undefined {
  const extra: unknown = Constants.expoConfig?.extra;
  if (isRecord(extra)) {
    const eas: unknown = extra.eas;
    if (isRecord(eas) && typeof eas.projectId === 'string' && eas.projectId.trim().length > 0) {
      return eas.projectId.trim();
    }
  }

  const easConfigProjectId = Constants.easConfig?.projectId;
  if (typeof easConfigProjectId === 'string' && easConfigProjectId.trim().length > 0) {
    return easConfigProjectId.trim();
  }

  return undefined;
}

export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  configureNotificationHandler();

  if (Platform.OS === 'web') {
    return {
      status: 'simulator',
      token: null,
      message: 'Trình duyệt web không hỗ trợ Expo Push Notification. Hãy test trên điện thoại thật.',
    };
  }

  try {
    await ensureAndroidNotificationChannelAsync();
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : 'Lỗi không xác định';
    return {
      status: 'error',
      token: null,
      message: `Không tạo được kênh thông báo Android (${STOCK_ALERTS_CHANNEL_ID}): ${detail}`,
    };
  }

  if (!Device.isDevice) {
    return {
      status: 'simulator',
      token: null,
      message: 'Đang chạy trên máy ảo (Simulator/Emulator). Cần điện thoại thật để lấy ExpoPushToken.',
    };
  }

  try {
    const existingPermissions = await Notifications.getPermissionsAsync();
    let finalStatus = existingPermissions.status;

    if (finalStatus !== 'granted') {
      const requestedPermissions = await Notifications.requestPermissionsAsync();
      finalStatus = requestedPermissions.status;
    }

    if (finalStatus !== 'granted') {
      return {
        status: 'denied',
        token: null,
        message: 'Chưa cấp quyền thông báo. Hãy bật quyền thông báo cho ứng dụng trong Cài đặt thiết bị.',
      };
    }

    const projectId = resolveEasProjectId();
    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const token = tokenResponse.data.trim();
    if (!token) {
      return {
        status: 'error',
        token: null,
        message: 'Expo trả về Push Token rỗng. Vui lòng thử đăng ký lại.',
      };
    }

    return {
      status: 'granted',
      token,
      message: 'Đã cấp quyền và sẵn sàng nhận thông báo đẩy.',
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Không thể lấy ExpoPushToken.';
    const needsProjectIdHint =
      rawMsg.toLowerCase().includes('projectid') || rawMsg.toLowerCase().includes('eas');

    return {
      status: 'error',
      token: null,
      message: needsProjectIdHint
        ? `Chưa lấy được token (cần EAS projectId trên môi trường này): ${rawMsg}`
        : `Lỗi đăng ký Push Notification: ${rawMsg}`,
    };
  }
}

export function truncateExpoToken(token: string): string {
  const trimmed = token.trim();
  if (trimmed.length <= 28) {
    return trimmed;
  }
  return `${trimmed.slice(0, 20)}...${trimmed.slice(-8)}`;
}
