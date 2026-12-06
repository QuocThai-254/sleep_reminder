# Sleep Reminder — User guide

Sleep Reminder is a tiny offline Android app: a chibi boy who follows the time of day, reacts when you
poke him and sends a few cute reminders to the notification bar. It needs no account and no internet,
and nothing runs in the background.

## 1. Install the app

The app is not on the Play Store; you install the APK file directly (sideloading).

1. Copy the APK to the phone (for example `sleep-reminder-v1.0.1.apk` from the GitHub Release page,
   github.com/QuocThai-254/sleep_reminder/releases).
2. Open it from the Files app or the browser's downloads. Android asks to allow installing unknown apps
   for that app once: allow it, go back and tap **Install**.
3. Open **Sleep Reminder**.

Updating: install the newer APK over the old one; settings and the sleep diary are kept. A test (debug)
build and the signed release build are signed differently: switching between them needs an uninstall
first, which deletes the app's data.

## 2. First launch

A short welcome shows four steps:

1. **Intro** — what the app does.
2. **Notifications** — tap **Allow notifications** and confirm (Android 13 and newer ask for this).
   "Not now" is fine too; you can allow them later in Settings.
3. **Right on time** — checks that exact alarms are allowed so reminders arrive at the exact minute.
4. **Battery tip** — see section 4.

The app speaks the phone's language: Vietnamese on a phone set to Tiếng Việt, English otherwise. To
change it, open **Settings › Language · Ngôn ngữ** and pick **English** or **Tiếng Việt**: the whole app
switches at once and keeps the choice. The chibi's lines and the reminder texts are always Vietnamese.

## 3. Permissions

| Permission | Why | Where to change it |
|---|---|---|
| Notifications | Shows the reminders in the notification bar. | Android Settings › Apps › Sleep Reminder › Notifications |
| Alarms & reminders (exact alarms) | Reminders at the exact minute, even while the phone sleeps. Automatic on Android 13 and newer; on Android 12 it is on by default. | Android Settings › Apps › Special app access › Alarms & reminders |
| Usage access (optional) | Only for the sleep diary (section 6): lets the app read when the screen turned on or off and when the phone was unlocked. Nothing else. | In the app: Settings › Sleep diary › Usage access › **Open**, then allow Sleep Reminder |

The app has no internet permission, no location, no contacts and no camera.

## 4. Keep reminders on time (battery optimisation)

Some phones pause apps to save battery, which can delay alarms. If reminders come late:

- Android Settings › Apps › Sleep Reminder › Battery › **Unrestricted** (on some phones: "Don't optimise",
  "No restrictions" or "Allow background activity").
- On phones with an extra "auto-launch" or "app launch" manager, allow Sleep Reminder there as well.

Reminders are scheduled with the phone's own alarm service; the app itself does not run in the background.

## 5. A day with the chibi

All times are the phone's local time.

| Time | Scene |
|---|---|
| 00:20 – 08:00 | Asleep in bed. Poking him only gets sleepy noises. |
| 08:00 – 08:30 | Waking up, still sleepy. |
| 08:30 – 11:00 | Morning walk in a hoodie. |
| 11:00 – 13:00 | Lunch at the office, a café or cooking at home (a different place each day). |
| 13:00 – 18:00 | Working in the afternoon. |
| 18:00 – 21:00 | Evening at a street-food stall. |
| 21:00 – 00:20 | Chilling on his laptop. |

- **Poke him**: tap, double-tap, long-press or swipe his head, face, body, hands or feet; he reacts with a short
  animation and a line. In the evening, at night and while asleep he always answers with his fixed line.
- **Wardrobe** (shirt button): pick one of ten outfits. The choice lasts until the next scene, then he dresses
  for the time again. **Auto** goes back to the time-of-day outfit right away.
- **Back** (Android's back button or back gesture) closes the open panel: Wardrobe or Settings close, the sleep
  diary goes back to Settings, and the welcome steps are skipped. On the main screen it leaves the app; the
  reminders keep coming.

## 6. Reminders

- **08:00** a good-morning message, **11:00** a lunch reminder and **two afternoon check-ins** at random minutes
  between 13:00 and 18:00 (at least an hour apart). Nothing between 18:00 and 08:00.
- Each reminder is a different cute message; tapping it opens the app.
- **Settings › Reminders** has a switch for morning, lunch and afternoon, and **Send a test notification**.
- The app keeps the next 90 days scheduled and refreshes them every time it is opened, also after a phone
  restart. Opening the app at least once every 90 days keeps them going (the morning reminder is a good moment).

## 7. Sleep diary

The sleep diary is a hidden feature: it is not shown on the main screen. Open it from
**Settings › Sleep diary › Open sleep diary**.

- For each night it notes at most one entry: the date and time when the phone was put down for the night,
  with the value **khò khò**.
- "Put down for the night" means the start of the first stretch of at least **20 minutes without unlocking the
  phone** that is still going on at **00:20** or starts between 00:20 and 08:00. Going to sleep before 00:20
  counts too (the real start is noted), but never a stretch that began before 18:00. Short breaks in the evening
  (dinner, a shower) do not count when the phone is used again before 00:20.
- Notifications that light up the screen do not count as using the phone: only unlocking does.
- With **Usage access** allowed (Android 9 or newer) the app reads Android's own screen and lock log when it is
  opened and fills in the last 7 nights. Without it, the app only notices when the screen turns off while the
  app itself is open.
- New entries appear when the app is opened, usually the next morning.
- **Clear all** (tap twice) deletes every entry.

## 8. Privacy

Everything stays on the phone: settings, the outfit choice and the sleep diary. The app makes no network
connections, has no account and no analytics, and its data is excluded from cloud backups. Uninstalling the
app deletes all of it.

## 9. Troubleshooting

| Problem | What to check |
|---|---|
| No reminders | Settings › Reminders: switches on and "Notifications are on". Battery optimisation (section 4). Exact alarms (section 3). Use **Send a test notification**. |
| Reminders a few minutes late | Exact alarms are off or the phone delays apps to save battery (sections 3 and 4). |
| Sleep diary stays empty | Usage access is on (Settings › Sleep diary shows "On"). Open the app in the morning. Nights with a phone untouched since the afternoon, or used all night, are not noted. |
| Wrong times | The phone's date, time and time zone. |
