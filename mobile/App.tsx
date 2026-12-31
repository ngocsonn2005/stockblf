import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  DarkTheme,
  NavigationContainer,
  type Theme,
} from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsModal } from './src/components/SettingsModal';
import { StockScreen } from './src/screens/StockScreen';
import { WatchlistScreen } from './src/screens/WatchlistScreen';
import { configureNotificationHandler } from './src/services/notifications';
import { useAppStore } from './src/store/useAppStore';
import { colors } from './src/theme/colors';

type RootTabParamList = {
  Stock: undefined;
  Watchlist: undefined;
};

configureNotificationHandler();

const Tab = createBottomTabNavigator<RootTabParamList>();
const navigationRef = createNavigationContainerRef<RootTabParamList>();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnReconnect: true,
    },
  },
});

const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accentNormal,
    background: colors.bg,
    card: colors.tabBarBg,
    text: colors.textPrimary,
    border: colors.borderSubtle,
    notification: colors.watchlistBorder,
  },
};

export default function App() {
  const [settingsVisible, setSettingsVisible] = useState<boolean>(false);
  const watchlistCount = useAppStore((s) => s.watchlist.length);
  const hasHydrated = useAppStore((s) => s.hasHydrated);
  const refreshPushRegistration = useAppStore((s) => s.refreshPushRegistration);

  const hasRegisteredRef = useRef<boolean>(false);
  const pendingNavigateToStockRef = useRef<boolean>(false);

  const openSettings = useCallback(() => setSettingsVisible(true), []);
  const closeSettings = useCallback(() => setSettingsVisible(false), []);

  const navigateToStockTab = useCallback(() => {
    setSettingsVisible(false);
    if (navigationRef.isReady()) {
      navigationRef.navigate('Stock');
      pendingNavigateToStockRef.current = false;
    } else {
      pendingNavigateToStockRef.current = true;
    }
    void queryClient.invalidateQueries({ queryKey: ['stock', 'latest'] });
  }, []);

  // Automatically register for Push Notifications & subscribe device once persisted store is ready
  useEffect(() => {
    if (!hasHydrated || hasRegisteredRef.current) {
      return;
    }
    hasRegisteredRef.current = true;
    void refreshPushRegistration();
  }, [hasHydrated, refreshPushRegistration]);

  // Listen for incoming foreground notifications and notification taps (native only)
  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: ['stock', 'latest'] });
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(() => {
      navigateToStockTab();
    });

    try {
      const initialResponse = Notifications.getLastNotificationResponse();
      if (initialResponse) {
        navigateToStockTab();
        Notifications.clearLastNotificationResponse();
      }
    } catch {
      // Ignore if native notification module is unavailable on the current platform
    }

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [navigateToStockTab]);

  const handleNavigationReady = useCallback(() => {
    if (pendingNavigateToStockRef.current && navigationRef.isReady()) {
      navigationRef.navigate('Stock');
      pendingNavigateToStockRef.current = false;
    }
  }, []);

  const renderStockScreen = useCallback(
    () => <StockScreen onOpenSettings={openSettings} />,
    [openSettings],
  );

  const renderWatchlistScreen = useCallback(
    () => <WatchlistScreen onOpenSettings={openSettings} />,
    [openSettings],
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer
          ref={navigationRef}
          theme={navigationTheme}
          onReady={handleNavigationReady}
        >
          <StatusBar style="light" />
          <Tab.Navigator
            screenOptions={({ route }) => ({
              headerShown: false,
              tabBarActiveTintColor: colors.accentNormal,
              tabBarInactiveTintColor: colors.textMuted,
              tabBarStyle: {
                backgroundColor: colors.tabBarBg,
                borderTopColor: colors.borderSubtle,
                height: 62,
                paddingBottom: 8,
                paddingTop: 6,
              },
              tabBarLabelStyle: {
                fontSize: 12,
                fontWeight: '700',
              },
              tabBarIcon: ({ focused, color, size }) => {
                const iconName =
                  route.name === 'Stock'
                    ? focused
                      ? 'flash'
                      : 'flash-outline'
                    : focused
                      ? 'notifications'
                      : 'notifications-outline';
                return <Ionicons name={iconName} size={size} color={color} />;
              },
            })}
          >
            <Tab.Screen name="Stock" options={{ title: 'Stock' }}>
              {renderStockScreen}
            </Tab.Screen>
            <Tab.Screen
              name="Watchlist"
              options={{
                title: 'Watchlist',
                tabBarBadge: watchlistCount > 0 ? watchlistCount : undefined,
                tabBarBadgeStyle: {
                  backgroundColor: colors.watchlistBorder,
                  color: '#06101C',
                  fontSize: 11,
                  fontWeight: '800',
                },
              }}
            >
              {renderWatchlistScreen}
            </Tab.Screen>
          </Tab.Navigator>

          <SettingsModal visible={settingsVisible} onClose={closeSettings} />
        </NavigationContainer>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
