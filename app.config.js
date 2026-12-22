/**
 * Runoff app config.
 *
 * Secrets never live in the repo: put them in `.env` (see `.env.example`) and
 * they are forwarded to the app through `Constants.expoConfig.extra`.
 */
const firebase = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL || '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '',
};

module.exports = ({ config }) => ({
  ...config,
  name: 'Runoff',
  slug: 'runoff',
  scheme: 'runoff',
  version: config.version || '1.0.0',
  userInterfaceStyle: 'dark',
  backgroundColor: '#000000',
  ios: {
    ...(config.ios || {}),
    bundleIdentifier: 'com.runoff.game',
    supportsTablet: true,
    infoPlist: {
      ...(config.ios && config.ios.infoPlist ? config.ios.infoPlist : {}),
      UIBackgroundModes: ['location'],
    },
  },
  android: {
    ...(config.android || {}),
    package: 'com.runoff.game',
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
      'VIBRATE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-asset',
    'expo-audio',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Runoff uses your location to place you on the map while a hunt is running.',
        locationAlwaysAndWhenInUsePermission:
          'Runoff keeps sharing your location with the hunt while the app is in the background.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      // R8 in release builds breaks WorkManager's Room database (expo-notifications
      // and expo-task-manager start it at process launch), which crashes the app
      // before any React code runs. Keep R8 off for release builds.
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: false,
        },
      },
    ],
    [
      'expo-notifications',
      {
        color: '#AC0707',
        defaultChannel: 'runoff',
        // Local notifications only: no server sends remote pushes yet, and this
        // keeps iOS builds from needing an APNs key. Flip to true when you add
        // a sender (see README).
        enableRemoteNotifications: false,
      },
    ],
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        iosGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '',
      },
    ],
  ],
  extra: {
    ...(config.extra || {}),
    firebase,
    googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '',
    },
  },
});
