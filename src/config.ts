import Constants from 'expo-constants';

type Extra = {
  firebase?: {
    apiKey?: string;
    authDomain?: string;
    databaseURL?: string;
    projectId?: string;
    appId?: string;
  };
  googleMapsApiKey?: string;
  eas?: { projectId?: string };
};

const extra: Extra = (Constants.expoConfig?.extra as Extra | undefined) ?? {};

export const firebaseConfig = {
  apiKey: extra.firebase?.apiKey ?? '',
  authDomain: extra.firebase?.authDomain ?? '',
  databaseURL: extra.firebase?.databaseURL ?? '',
  projectId: extra.firebase?.projectId ?? '',
  appId: extra.firebase?.appId ?? '',
};

/** Database root without a trailing slash, used by the background REST writer. */
export const databaseURL = firebaseConfig.databaseURL.replace(/\/+$/, '');

export const isFirebaseConfigured = /^https?:\/\/.+/.test(databaseURL);

export const easProjectId = extra.eas?.projectId ?? '';

export const googleMapsApiKey = extra.googleMapsApiKey ?? '';
