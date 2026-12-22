import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { easProjectId } from '../config';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const CHANNEL_ID = 'runoff';
let prepared = false;

/** Asks for notification permission once per launch and creates the Android channel. */
export async function prepareNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Hunt alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 220, 180, 220],
        lightColor: '#AC0707',
        sound: 'default',
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    prepared = status === 'granted';
    return prepared;
  } catch {
    return false;
  }
}

export async function notify(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null,
    });
  } catch {
    // Notifications are a nice-to-have; never break the game loop over them.
  }
}

/**
 * Expo push token, stored so a server (Cloud Functions, etc.) could deliver
 * remote pushes. Remote delivery needs an EAS project id and a sender; local
 * notifications above work without either.
 */
export async function registerPushToken(): Promise<string | null> {
  if (!prepared || !easProjectId) return null;
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId: easProjectId });
    return token.data;
  } catch {
    return null;
  }
}
