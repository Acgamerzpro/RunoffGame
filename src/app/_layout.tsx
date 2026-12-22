import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameProvider } from '../state/GameProvider';
import { SessionProvider } from '../state/SessionProvider';
import { colors } from '../theme';

export default function RootLayout() {
  // The browser document is white by default; paint it black to match the app.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const dom = globalThis as unknown as {
      document?: {
        documentElement: { style: { backgroundColor: string } };
        body: { style: { backgroundColor: string } };
      };
    };
    if (!dom.document) return;
    dom.document.documentElement.style.backgroundColor = colors.bg;
    dom.document.body.style.backgroundColor = colors.bg;
  }, []);

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <GameProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'fade',
            }}
          />
        </GameProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
