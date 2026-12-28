# Runoff

A real-world manhunt for up to 10 players. One Hunter, the rest Runners, one
geographic zone you are not allowed to leave.

Built with **React Native + Expo (SDK 58)**, **Expo Router**, **Firebase Realtime
Database**, **Leaflet + Esri Dark Gray Canvas** tiles in a WebView (`react-native-webview`),
**expo-location** (foreground and background), **expo-notifications** and **expo-audio**.

## The rules, as implemented

| Rule | Implementation |
| --- | --- |
| One Hunter, the rest Runners | Roles are drawn on the host's phone when the hunt starts and written to the database. |
| Runners' live location reaches the Hunter every 10 minutes | Each Runner writes a snapshot to `feed/{code}/{runnerId}` on arrival and then at most once per `broadcastMinutes`. The Hunter's map only shows those snapshots, so the Hunter never sees a Runner's live position. |
| Hunter and Runner near each other start a quick-time event | Every active phone advertises and scans over Bluetooth Low Energy (`munim-bluetooth`, service `6f1c2a90-4a3b-4c5d-9e8f-0a1b2c3d4e5f`, local name `runoff-{hunter\|runner}`). On iOS it also discovers the other side over Wi-Fi with Apple Multipeer Connectivity (`munim-mesh`). When the opposite role has been near for 15 continuous seconds, the phone writes `qte/triggeredAt` in a transaction. Both phones then show a closing-heart timing tap. |
| Quick-time event result | Each phone writes `qte/results/{playerId}` (`win` or `lose`). Once the Hunter and a Runner both report, the Hunter's phone settles it: Runner wins → the Runner escapes; Hunter wins → the Runner is eliminated (`eliminationReason: 'qte'`). A missed tap counts as `lose`. |
| Close proximity for 5 continuous minutes plays a faint warning on the Runner's phone | The Runner compares its own position to the Hunter's live position every 5 s. Five uninterrupted minutes inside `proximityM` (default 30 m, reset with hysteresis at 1.5×) plays a soft cue at 30 % volume plus a notification. |
| Eliminated Runners spectate or switch to Hunter | Eliminated players land on the spectator screen and can "Join the Hunt" as a second Hunter, who can also start quick-time events. |
| Crossing the boundary warns, leaving eliminates | Crossing shows a red warning and starts a countdown (`boundaryGraceSec`, default 20 s). Getting back inside clears it; staying out eliminates you. This grace period is an interpretation of "triggers a warning; leaving it eliminates you" — see below. |

The hunt also ends when the last Runner is eliminated (Hunter wins) or when
`durationMinutes` (default 60) runs out (Runners win).

### Choices worth knowing

- **Live positions are hidden from the Hunter.** Runners keep publishing to
  `live/`, but the Hunter's UI never renders that data — only the 10-minute
  `feed/` snapshots. Live data is used only to feed the Runner's distance-based
  proximity warning.
- **Nearby detection needs a custom build.** Bluetooth and Wi-Fi discovery come
  from the native `munim-bluetooth` module, so it does not run in Expo Go. iOS
  needs Local Network access for the Wi-Fi channel. Android has no Wi-Fi peer
  discovery in this module, so it uses Bluetooth only.
- **Hunter location is shared live.** That is what lets a Runner's phone know it
  has been in contact for five minutes; it is also what makes the chase feel real.
- **Boundary grace period.** "Leaving it eliminates you" is enforced after a short,
  visible countdown instead of instantly, so a GPS wobble at the edge does not kill
  a run. Change `DEFAULT_SETTINGS.boundaryGraceSec` in `src/lib/api.ts` to 0 for a
  hard edge.
- **Background writes use REST.** The background task writes to the database with
  plain `fetch`, so it does not have to re-initialise Firebase in a headless JS
  context.
- **A host who leaves a lobby hands the host role to the next player**, so a room
  can never be stuck with nobody able to start it.

## Setup

### 1. Firebase

1. Create a Firebase project, then add a **Realtime Database**.
2. Copy the database URL (`https://<project>-default-rtdb.<region>.firebasedatabase.app`).
3. Deploy the rules in [`database.rules.json`](./database.rules.json):
   ```bash
   npx firebase-tools deploy --only database
   ```

> These rules are open by design: this build has no sign-in, so anyone with the
> database URL can read and write. That is fine for a private beta with friends.
> Before you ship publicly, add Firebase Anonymous Auth and scope every rule to
> `auth.uid`, and derive the player id from the auth uid instead of the local
> device id (`src/state/SessionProvider.tsx`).

### 2. Map

No map key is needed. The map (`src/components/GameMap.tsx`) is Leaflet 1.9.4
(inlined in `src/components/leafletAssets.ts`) drawing the free Esri "Dark Gray
Canvas" tiles (map and labels from OpenStreetMap data). Tiles load over the
internet, so the phone needs a connection. The tile terms are light use with
attribution, which the map shows; for a public release switch the tile URLs to
your own tile host or provider.

To try another provider, change `TILE_BASE_URL`, `TILE_LABEL_URL` and
`TILE_ATTRIBUTION` in `src/components/GameMap.tsx`.

### 3. Environment

```bash
cp .env.example .env
```

Fill in:

```
EXPO_PUBLIC_FIREBASE_API_KEY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
EXPO_PUBLIC_FIREBASE_DATABASE_URL
EXPO_PUBLIC_FIREBASE_PROJECT_ID
EXPO_PUBLIC_FIREBASE_APP_ID
EXPO_PUBLIC_EAS_PROJECT_ID   # optional, only for Expo push tokens
```

`app.config.js` reads these and forwards them through
`Constants.expoConfig.extra`, so no secret is hard-coded in the app bundle.
The app shows a setup card instead of crashing when the database URL is missing.

### 4. Run

```bash
npm install
npx expo start
```

Background location and push credentials need a **development build** (Expo Go on
Android does not provide a location foreground service):

```bash
npx expo run:android     # or: eas build --profile development --platform android
```

## Screens

| Route | Screen |
| --- | --- |
| `/` | Home / lobby entry: name, host a hunt, join by five-character code |
| `/lobby` | Lobby: share code, draw the zone (host), see who is in, start |
| `/reveal` | Role reveal: HUNTER or RUNNER, what it means |
| `/game` | Map: Hunter UI (10-minute reports) or Runner UI (zone, proximity); both run nearby detection and the quick-time event overlay |
| `/spectator` | Spectator: live map of everyone, final actions |
| `/end` | End screen: winner, caught count, length, standings |

## Project layout

```
src/app/            Expo Router screens
src/components/     Map, zone editor, player row, UI kit
src/hooks/          Location publishing, boundary, proximity, route guard
src/lib/            Firebase data layer, geo maths, audio, notifications, background task
src/state/          Session (device identity) and game subscriptions
scripts/            Generates the faint proximity cue asset
```

## Notifications and push

Local notifications (boundary warnings, proximity cue, eliminations)
work without any extra setup. **Remote** push (waking a sleeping phone) needs an
EAS project id plus a sender. `src/lib/notifications.ts` can register an Expo
push token and store it at `pushTokens/{playerId}`, but the `expo-notifications`
plugin in `app.config.js` has `enableRemoteNotifications: false`, so no APNs key
is required to build. Flip that flag to `true`, set
`EXPO_PUBLIC_EAS_PROJECT_ID`, and add a Cloud Function (or any small server)
that listens for quick-time and elimination events and posts to
`https://exp.host/--/api/v2/push/send`.

## Checks

```bash
npm run typecheck   # tsc --noEmit
```
