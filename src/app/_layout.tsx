import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, useFonts } from '@expo-google-fonts/geist';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { AuthProvider, useAuth } from '@/lib/auth';
import { realtime } from '@/lib/realtime';
import { palette } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});
realtime.attach(queryClient);

// Over-the-air updates (EAS Update): the build checks on launch and applies on the next one. Also
// check when the app comes back to the foreground and, if there's a new version, switch to it then,
// before it's in use again (iOS rarely cold-starts an app).
function useOtaUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let busy = false;
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || busy) return;
      busy = true;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable && (await Updates.fetchUpdateAsync()).isNew) await Updates.reloadAsync();
      } catch {
        // Offline or the update server is unreachable: try again next time.
      } finally {
        busy = false;
      }
    });
    return () => sub.remove();
  }, []);
}

function Root() {
  const { ready, user } = useAuth();
  const scheme = useColorScheme();
  const router = useRouter();
  const c = scheme === 'dark' ? palette.dark : palette.light;
  const [fontsLoaded] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold });
  const lastResponse = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useOtaUpdates();

  useEffect(() => {
    if (ready && fontsLoaded) SplashScreen.hideAsync();
  }, [ready, fontsLoaded]);

  // Tapping a notification opens its conversation.
  useEffect(() => {
    const id = lastResponse?.notification.request.identifier;
    const uuid = lastResponse?.notification.request.content.data?.conversation_uuid as string | undefined;
    if (!user || !id || !uuid || handled.current === id) return;
    if (lastResponse?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    handled.current = id;
    router.push({ pathname: '/conversation/[uuid]', params: { uuid } });
  }, [lastResponse, user, router]);

  if (!ready || !fontsLoaded) return null;

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: c.primary, background: c.background, card: c.background, text: c.foreground, border: c.border },
  };

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="dev-login" />
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="conversation/[uuid]/index" />
          {/* Native sheets: Liquid Glass at the half-height detent on iOS 26. */}
          <Stack.Screen
            name="conversation/[uuid]/macros"
            options={{ presentation: 'formSheet', headerShown: true, sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true, headerTransparent: true }}
          />
          <Stack.Screen
            name="conversation/[uuid]/contact"
            options={{ presentation: 'formSheet', headerShown: true, sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, headerTransparent: true }}
          />
          <Stack.Screen
            name="conversation/[uuid]/snooze"
            options={{ presentation: 'formSheet', headerShown: true, sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true, headerTransparent: true }}
          />
          <Stack.Screen
            name="conversation/[uuid]/templates"
            options={{ presentation: 'formSheet', headerShown: true, sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, headerTransparent: true }}
          />
          <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
          <Stack.Screen name="compose" options={{ presentation: 'modal', headerShown: true, headerTransparent: true }} />
          <Stack.Screen
            name="contact-new"
            options={{ presentation: 'formSheet', headerShown: true, headerTransparent: true, sheetAllowedDetents: [0.75, 1], sheetGrabberVisible: true }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="server" />
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Root />
          </AuthProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
