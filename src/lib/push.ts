import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';

// The conversation on screen, so its own notifications don't pop up over it.
let openConversation: string | null = null;
export function setOpenConversation(uuid: string | null) {
  openConversation = uuid;
}

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const here = n.request.content.data?.conversation_uuid === openConversation && openConversation !== null;
    return { shouldPlaySound: !here, shouldSetBadge: false, shouldShowBanner: !here, shouldShowList: !here };
  },
});

export type PushStatus = 'registered' | 'denied' | 'unsupported' | 'error';
let lastStatus: PushStatus | null = null;
export const pushStatus = () => lastStatus;

export async function registerForPush(): Promise<PushStatus> {
  if (!Device.isDevice) return (lastStatus = 'unsupported');
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Conversations',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#2F6A4E',
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } })).status;
  }
  if (status !== 'granted') return (lastStatus = 'denied');
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/api/v1/mobile/push-token', { method: 'PUT', body: { expo_push_token: token } });
    return (lastStatus = 'registered');
  } catch {
    return (lastStatus = 'error');
  }
}

export async function unregisterPush() {
  await Notifications.setBadgeCountAsync(0).catch(() => {});
}

// Registers only if the user has already allowed notifications (never shows the system prompt).
export async function registerIfAllowed(): Promise<PushStatus | null> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? registerForPush() : null;
}

// Whether iOS/Android has never been asked, so onboarding should explain before prompting.
export async function shouldAskForPush() {
  if (!Device.isDevice) return false;
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  return status === 'undetermined' && canAskAgain;
}
