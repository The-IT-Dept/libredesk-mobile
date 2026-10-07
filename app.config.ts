import type { ConfigContext, ExpoConfig } from 'expo/config';

// Two apps side by side on a phone:
//   Libredesk      au.theitdept.libredesk      the app itself (preview/production builds), with its
//                                              JavaScript updated over the air by EAS Update
//   Libredesk Dev  au.theitdept.libredesk.dev  the development client (APP_VARIANT=development), for
//                                              working against Metro
const dev = process.env.APP_VARIANT === 'development';

export default ({ config }: ConfigContext): ExpoConfig =>
  dev
    ? {
        ...(config as ExpoConfig),
        name: 'Libredesk Dev',
        scheme: 'libredesk-dev',
        ios: { ...config.ios, bundleIdentifier: 'au.theitdept.libredesk.dev' },
        android: { ...config.android, package: 'au.theitdept.libredesk.dev' },
      }
    : (config as ExpoConfig);
