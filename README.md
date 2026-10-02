# Libredesk mobile

Native agent app (iOS and Android) for The IT Dept's Libredesk at https://support.theitdept.au.
Built with Expo (SDK 57) and expo-router, styled after Libredesk's web UI.

It needs our Libredesk fork (github.com/The-IT-Dept/libredesk), which adds:

- `POST /api/v1/mobile/login`: email and password to a per-device token, sent as
  `Authorization: Bearer ldm_...` on every request and on the `/ws` websocket.
- `PUT /api/v1/mobile/push-token`: the device's Expo push token. Libredesk's notifications
  (assignments, replies, mentions, SLA) then go to the device through Expo push.
- `POST /api/v1/mobile/logout`.

## Develop

    npm install
    npx expo start            # with the development build installed on the device

## Build

    eas build --profile development --platform ios    # dev client, internal distribution
    eas build --profile preview --platform all        # internal test build
