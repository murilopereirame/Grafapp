# Grafapp

A companion app for [Grafana](https://grafana.com). It reads the dashboards you already have and lets you build your own screens and home screen widgets from their panels. It runs on iPhone, iPad, Android, Windows, Linux, and macOS, and works with Grafana Cloud or your own server.

Grafapp is an independent project and isn't affiliated with Grafana Labs.

## What it does

- **Dashboards**: browse, search, and open them, with variables, time ranges, rows, and repeated panels.
- **Home and views**: collect whole panels, single values, or an alert summary from any dashboard. One view can mix several Grafana instances.
- **Widgets**: put the same cards, with their graphs, on your iOS or Android home screen, and values on the iOS Lock Screen.
- **Alerts**: see which rules are firing, pending, or failing.

The app only reads from Grafana. Views and widgets are saved on the device. Credentials go in the Keychain, the Android Keystore, or the desktop system's credential store.

## Connect it

1. In Grafana, open **Administration > Users and access > Service accounts** and add one with the **Viewer** role.
2. Add a token to it and copy the token.
3. In the app, choose **Connect**. For Grafana Cloud, enter the stack name (`mystack` or `mystack.grafana.net`). For your own server, enter its address, such as `http://192.168.1.10:3000`.

Your own server also accepts a username and password.

## Install it

Every run of the [build workflows](../../actions) keeps its files for 14 days. A `v*` tag also attaches them to a release.

| Device | Artifact | How |
| --- | --- | --- |
| iPhone, iPad | `grafapp-ios` | Sideload the `.ipa` with AltStore, SideStore, or Sideloadly |
| Android | `grafapp-android` | Open the `.apk` and allow installing from that source |
| Windows | `grafapp-windows` | Run the `x64` or `arm64` `.exe`. SmartScreen warns because it isn't signed |
| Linux | `grafapp-linux` | `.AppImage` or `.deb`, for x64 or arm64 |
| macOS | `grafapp-macos` | Open the `.dmg`. The first time, allow it in **System Settings > Privacy & Security** |

Surface devices with a Snapdragon processor need the `arm64` files. The others need `x64`.

### Sideloading with widgets

Keep the app extension when your sideloading tool asks. AltStore, for example, offers to remove it, and the widgets go with it. A free Apple account allows 3 sideloaded apps and 10 app IDs per week, and Grafapp uses 2 IDs.

## Widgets

Set them up in **Settings > Widgets**.

- **iOS** (17 or later): add the Grafapp widget, touch and hold it, choose **Edit Widget**, and pick one of yours.
- **Android**: add one of the four Grafapp widgets. "Grafapp 1" shows the first one in the list, "Grafapp 2" the second, and so on.

Small widgets show the first card. Larger ones show as many as fit, each with its graph. Tap a card to open it, or the arrow next to the time to refresh the widget.

Widgets also refresh without the app, about every 15 minutes. The system decides the exact time, and can wait longer to save power.

- **iOS** rarely starts apps in the background, so the widget reads Grafana by itself. The app shares the connections it needs with it through the Keychain. **Settings > Widgets** says when it last refreshed this way.
- **Android** runs the app's background task, without opening the app.

## Limits

- Time series, stat, gauge, bar gauge, bar chart, pie, table, state timeline, status history, logs, text, and alert list panels are drawn natively. For other types, the phone app shows an image if the server has the Grafana image renderer, and otherwise the panel's data as a table.
- Queries run through Grafana's `/api/ds/query`, so very old data source plugins that only run in the browser won't load.
- Some transformations aren't supported. A panel's own screen says so when that affects it.
- Phones reject self-signed TLS certificates. Use a trusted certificate, or plain HTTP on your own network.
- On Linux without a keyring, credentials are stored without encryption, in a file only your user can read.

## Develop

```sh
npm install
npm run ios        # or: npm run android
npm run typecheck && npm run lint && npm test
```

Widgets and other native parts need these builds. Expo Go can't run the app.

For the desktop app:

```sh
npm run build:web
cd desktop && npm install && npm start
```

`node scripts/seed-grafana.mjs http://localhost:3000 admin admin` fills a throwaway Grafana with a demo dashboard and prints a token for it. Only use it on a server you can throw away.

The [simulator tests](../../actions/workflows/device-test.yml) tour the app on an iPhone, an iPad, and an Android phone. They only run when you choose **Run workflow**.

### Building on your own Mac

The macOS jobs run on GitHub's macOS 27 image with Xcode 27. They use a self-hosted Mac instead when one is online, for the repository owner's runs only. This needs:

- An Apple silicon Mac [registered as a runner](../../settings/actions/runners/new) for this repository, with Xcode 27, its iOS simulator (`xcodebuild -downloadPlatform iOS`), and CocoaPods (`brew install cocoapods`).
- A repository secret `RUNNER_ADMIN_TOKEN`: a fine-grained token for this repository with "Administration: read".
