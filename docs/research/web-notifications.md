# Notifications from the website: what works, and where (2026-12-24)

Answers [ticket 49](https://github.com/alijohnzy/sudokusu/issues/49). All pages and source code were read on 24 December 2026.

**Tested** means I ran it. **Inferred** means I concluded it from sources. Everything else is what the linked source says.

## Short answer

- **Android and computers: yes**, in the browser and installed.
- **iPhone and iPad: only from the Home Screen**, since iOS 16.4. The current iOS 27.3 changes nothing about that.
- **It is free.** No paid service, and no account at Google, Apple or Mozilla.
- **Convex can send them itself.** The site on Bun does not have to help.
- **Our service worker can stay as it is**, without `skipWaiting`. But the game must not ask for permission while an old version of it is still active.
- **We store one address per device.** Treat it as personal data. The push companies cannot read the text, but they see when we send.
- **A notification can come late or never.** It is a reminder. The start page must show the same thing.

## Where it works

From [MDN's browser data][bcd], version 8.1.14 of 17 December 2026.

| Device                                            | In the browser              | Installed                   |
| ------------------------------------------------- | --------------------------- | --------------------------- |
| Android: Chrome, Firefox, Samsung Internet, Opera | Yes                         | Yes                         |
| iPhone and iPad, any browser                      | **No**                      | **Yes, from iOS 16.4**      |
| Mac: Safari 16 or newer, macOS 13 or newer        | Yes                         | Yes                         |
| Computer: Chrome, Edge, Firefox                   | Yes, while the browser runs | Yes, while the browser runs |
| A web page inside another app (WebView)           | No                          | –                           |

- On Android the phone [wakes the browser][faq] for a message. On a computer, Chrome must be running, though it needs no open window. For Edge and Firefox I assume the same (inferred). Safari on a Mac [does not even have to run][wk-meet].
- Chrome shows [no notifications in private windows][bcd].
- An invite link opened inside a chat app may land in a WebView. Then the player needs their normal browser first (inferred).

### What an iPhone player has to do

Steps 1 to 5 are from [Apple's guide for iOS 27][ios-guide], and the rest from [WebKit][wk-164].

1. Open the game in Safari.
2. Tap the menu button, then Share.
3. Scroll down and tap Add to Home Screen.
4. Leave Open as Web App on. It is [on by default since iOS 26][wk-26].
5. Tap Add.
6. Open the game from the new icon.
7. **Sign in again.** An installed game has [its own storage, apart from Safari][wk-itp].
8. Tap our own button for notifications. iOS only asks after such a tap.
9. Allow them in Apple's window.

Other browsers on the iPhone [can offer Add to Home Screen too][wk-164], and the result is the same kind of app. Our `manifest.json` already has the `display` setting that older versions need.

After that they behave like those of any app: on the lock screen, on an Apple Watch, and with [Focus][wk-164].

### Asking for permission

- Ask only after a tap. [Firefox][bcd] and [Safari][apple-push] insist on it.
- After "Block", [the site cannot ask again][ux]. The player has to change it in the settings.
- Chrome stops asking for 7 days after [3 dismissed or 4 ignored windows][cr-block]. These are the values in its code today.
- **New on Android since Chrome 155:** the question is a [small message that disappears by itself][cr-prompt]. No answer then counts as "not decided". The player can still say yes later in Chrome's site settings, so the game must listen for that change.

## Declarative web push

The message itself describes the notification in a fixed format. The browser then shows it without running our code.

| Browser                        | Support                                  |
| ------------------------------ | ---------------------------------------- |
| iPhone and iPad                | [18.4][wk-decl]                          |
| Safari on a Mac                | [18.5][bcd]                              |
| Firefox, also on Android       | [162][ff-162], out since 8 December 2026 |
| Chrome, Edge, Samsung Internet | [No][bcd]                                |

**It helps, and costs almost nothing.** We send one format to everyone. Our service worker reads the same format and shows it where the browser cannot.

- **It removes a trap on iPhones.** Apple demands a visible notification for every message. In WebKit's code, a site that shows none within [30 seconds][wk-30], [three times][wk-silent], loses its subscription. Declarative messages [are never counted][wk-decl].
- It still works when the service worker is old, broken or gone.
- It is in the [W3C draft of 21 November 2026][w3c]. The number on the icon (`app_badge`) is not. It works at Apple, and [the proposal is still open][w3c-badge].

## Sending from our own server

A Turn is stored by a mutation. That mutation schedules an action, and the action sends to the push address of each device.

I tested on a local Convex backend (`precompiled-2026-12-21-26984c6`, `convex` 1.52.0) and on Bun 1.4.5. I sent to Mozilla's real push service, then received and decrypted the messages with a script.

| Library                                        | Convex's own runtime                                | Convex Node action (Node 24.24.0) | Bun       |
| ---------------------------------------------- | --------------------------------------------------- | --------------------------------- | --------- |
| [`web-push`][lib-wp] 4.0.0                     | Not tried, it needs Node's own modules              | **Works**                         | Works     |
| [`web-push-neo`][lib-neo] 0.1.2                | **Works**                                           | Not tried                         | Works     |
| [`@block65/webcrypto-web-push`][lib-b65] 2.0.0 | Works                                               | Not tried                         | Works     |
| [`@pushforge/builder`][lib-pf] 2.0.5           | Accepted, but uses the outdated `aesgcm` encryption | Not tried                         | Not tried |

- **Take `web-push` in a Node action.** It is by far the most used, and still maintained. Its types come from the separate package `@types/web-push`. Convex's [server image already contains Node][cvx-docker].
- **`web-push-neo` is the lighter choice**, because it starts no Node. But it is young, little used and last changed in March 2026.
- **Avoid `@block65`.** It fills every message to 4096 bytes (tested). Mozilla passes messages for Android on through Google and [allows about 2744 bytes there][ap-size]. So Firefox on Android would probably get nothing (inferred).
- Convex's own runtime needs a server version **after 23 July 2026**, when it [learned HKDF][cvx-hkdf], a step of the encryption (inferred, older versions not tested). The online spec already asks for July 2026 or newer.
- Sending from the site on Bun also works. It only adds a second part that needs a secret to talk to Convex.

**No account and no payment.**

- Apple: [no developer membership needed][apple-push].
- Google: [no project needed][faq].
- We make one key pair ourselves (VAPID). Browsers tie each address to it, so [a new key makes all addresses useless][rfc8292]. Keep it with the Google credentials: it is not part of a Convex export.
- The key comes with a contact, which can be [a web address instead of an email][apple-push].

**Check the addresses that browsers hand in.** The server later sends a request to them. In my test, a made-up address made Convex call another program on the same computer. Only accept `https` and these hosts:

- `fcm.googleapis.com`
- `*.push.services.mozilla.com`
- [`*.push.apple.com`][apple-push]
- [`*.notify.windows.com`][ms-hosts] for Edge on Windows. I have not seen a real Edge address, so check one.

## What we store, and who sees what

Per device: the push address, two encryption keys, the player it belongs to, and when it was last confirmed.

**Is it personal data? Treat it as yes.** This is my reading, not legal advice.

- The GDPR counts [online identifiers][gdpr] as personal data when they lead to a person. It also counts data that needs extra information to do so.
- The address belongs to one device and is stored with a player.
- It contains no name or email. The promise of the online spec holds.
- `/privacy` should name it, say who receives it (Google, Apple, Mozilla, Microsoft) and for how long. These are things [Article 13][gdpr-13] asks for.
- Delete it when the player turns notifications off, signs out on that device, or deletes the account.

**What the push companies see:**

| They see                                                                     | They do not see                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| That our server sends something to this device                               | The text, title and link, which are [encrypted][rfc8291] |
| [When, how often and how large][w3c]                                         | The Nickname                                             |
| Our server's address, public key and contact                                 |                                                          |
| The optional [topic][rfc8030], so use a random code and never a Match number |                                                          |

- Apple can connect an address to an Apple Account. It [reports how often governments ask for that][apple-gov].
- On Android, Chrome may offer to send the text of a [suspicious notification][cr-help] to Google. That happens on the phone, after decryption.
- The text is readable on a locked screen, so keep it general.

## The service worker

I built the real game twice in a temporary folder: today's version, and one with push code added. Chromium 160 then got test messages through its developer tools.

| Situation                                           | Result                                             |
| --------------------------------------------------- | -------------------------------------------------- |
| Only the old version is there                       | Nothing is shown                                   |
| **New page open, new service worker still waiting** | **Nothing is shown.** The old one gets the message |
| All tabs closed, then opened again                  | Shown                                              |
| Second message with the same `tag`                  | Replaces the first one                             |

- This follows the standard: a message goes to the [active service worker][w3c]. So push works without `skipWaiting`.
- **The trap is the second row.** Our pages come from the server first. So a new page with a notification button can run while the old service worker is active.
- In real use, Chrome may then show [a general message of its own][cr-generic]. The test cannot show that.
- **The fix:** before asking, the page checks that the active service worker knows push, for example with a short message to it. If not, it offers the button at the next start.
- An address survives a new version, because it [belongs to the registration][w3c] and not to one version (inferred).
- `ssr = false` and `prerender` make no difference. Push only uses the service worker, and the test used our real build.
- In `bun run dev` there is no service worker, so test with `bun run preview`.

## Limits and failures

**How late?**

- We say how long a message stays valid (TTL). The most is [30 days at Apple][apple-push], [30 days at Mozilla][ap-ttl] and [4 weeks at Google][fcm-ttl].
- Use the time left in the Turn. Then no old reminder arrives after it ran out.
- Use the urgency `high`. Google advises it for messages people see, since normal ones [can wait while an Android phone sleeps][fcm-prio].
- A device that was off gets waiting messages later. With the same topic, a code of [up to 32 characters][rfc8030-topic], only the newest one arrives (tested at Mozilla). Apple keeps [only a limited number][apple-push].

**What the answers mean:**

| Answer            | Meaning                          | What to do                                         |
| ----------------- | -------------------------------- | -------------------------------------------------- |
| 201               | Accepted. It does not mean shown | Nothing                                            |
| 404 or 410        | The address is gone              | Delete it                                          |
| 413               | Too large                        | Keep messages short. A reminder is about 240 bytes |
| 429 or 500 and up | Too many, or a problem there     | Try again later                                    |

- Tested: Mozilla answered 410 after I unsubscribed. For made-up addresses, Google said 410, Mozilla 404, and Apple 400 with `BadWebPushToken`.
- Convex [never repeats a failed action by itself][cvx-sched]. Its [Workpool][cvx-work] can.
- Addresses expire. Mozilla forgets a device after [60 days without contact][ap-ttl]. Google forgets [Android registrations after 270 days][fcm-stale].
- Browsers can replace an address, but the [event for that is not supported everywhere][mdn-change]. So compare it each time the game opens.

**What if we send too many?**

- **Chrome removes the permission** for sites that [send a lot and are hardly visited][cr-revoke]. It never does this to an installed game. Its [code][cr-count] says 4 a day on Android or 6 on a computer, with no visits at all. Google can change these numbers.
- **Google slows down** disruptive sites to [1000 messages a minute][cr-rate]. We are far below that.
- **Firefox** has a limit for messages that [show nothing][ff-quota]. Ours always show something.
- **Muted players:** the game sees whether permission was given or taken away. It cannot see Focus or a hidden badge. Apple [hides that on purpose][wk-badge].

**Three things a message cannot do:**

- **Stay quiet on an iPhone.** Every message must show something, even while the Match is open. So the server must decide not to send. It can ask for [no sound][bcd].
- **Reliably remove a notification on another device.** The game can clear its own old ones when it opens there (tested in Chromium).
- **Replace an older one on an iPhone.** [MDN][bcd] says Safari ignores `tag`, and WebKit's [code][wk-tag] gives every notification a new number. Several reminders may pile up.

## The number on the app icon

| Device                                         | Support                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| iPhone and iPad, installed                     | Yes, from 16.4. [Only after the player allowed notifications][wk-badge]  |
| Mac, installed from Safari                     | [Yes, from Safari 17 on macOS 14][bcd]                                   |
| Windows and Mac, installed from Chrome or Edge | [Yes][bcd]                                                               |
| Android                                        | [No][cr-badge]. Android shows its own dot while a notification is unread |
| Firefox                                        | [No][bcd]                                                                |

**It is not a quieter choice.** On iPhones it needs the same permission. And a message that only changes the number [does not count as visible][wk-badge], so a notification has to come with it.

It is a cheap extra: set it to the number of Matches waiting for the player, and clear it when none is left.

## Later apps

- **Carries over:** who gets a reminder and when, the settings, the texts, and the table of devices. Give each device a kind from the start, such as `web`.
- **Does not carry over:** permission and addresses. Players must allow notifications again in an app. Someone with both the app and the website could hear twice (inferred).
- **Android:** an app that wraps the website can [pass on its notifications][twa] and keep the same sending. A fully native app uses Google's service, which is [free][fcm-price] but needs a Firebase project. The Play Store costs [25 USD once][play].
- **iPhone:** a website inside an app [cannot receive web push][bcd]. The app needs Apple's own system, with a [key from Apple][apple-key]. Apple's program costs [99 USD a year][apple-fee].

## Not verified

- **No real phone.** I read about iPhones, iPads, Android, Safari and Edge, but could not try them.
- **No complete run into a browser.** Firefox 162.0.1 and Brave did not register while running without a window, and I did not find out why. I tested both halves: server to Mozilla's push service, and message to service worker to notification.
- **Delivery through Google, Apple and Microsoft.** Google and Apple only answered requests for made-up addresses.
- Whether Google sign-in works in the installed game on an iPhone. The online spec already lists that as a manual test.
- I searched Apple's notes for Safari 18.4, 26 and 27 to 27.3 for push changes, not the ones in between.
- I found no public plan for declarative web push in Chrome.

## Recommendation

1. Use web push, sent by a Convex action with `web-push`.
2. Send the declarative format to everyone, and add a small push part to the service worker.
3. Ship that push part one release before the button, and still check for it before asking.
4. Send one reminder per Match and Turn, valid until the Turn ends, with one fixed random topic per Match.
5. Always show waiting Turns on the start page as well.
6. Before release, try it on a real iPhone, an Android phone, and Edge on Windows.

### What it means for [ticket 51](https://github.com/alijohnzy/sudokusu/issues/51)

| Its question          | What this research says                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Which moments         | All are possible. "Your Turn" matters most. Few messages keep the permission safe                            |
| When not              | The server must know that the Match is open, and then not send. Quiet hours need the player's time zone      |
| Asking                | Only after a tap, best when the player starts waiting for others. Explain it first, because "Block" is final |
| iPhones               | Show the steps only there. Say that they have to sign in again                                               |
| Without notifications | Needed for everyone: a number on the start page, and on the icon where that works                            |
| Several devices       | Each one rings. Stopping one afterwards is not reliable                                                      |
| Text                  | General on a locked screen, such as "It is your Turn". A tap can open the right Match                        |
| Turning it off        | For one Match in our own settings. For all, there or in the phone's settings                                 |

### New questions

- Do we store a time zone for quiet hours, or let the player's own Focus or Do Not Disturb handle the night?
- How does the server know that a Match is open on a device? This depends on [ticket 50](https://github.com/alijohnzy/sudokusu/issues/50).
- On an iPhone, does an invite link open the installed game or Safari? In Safari the player is not signed in and gets no notifications.

[ap-size]: https://github.com/mozilla-services/autopush-rs/blob/c04252087ecaf22684b558cf9a8f5e8fcb3df0f1/docs/src/http.md?plain=1#L112-L118
[ap-ttl]: https://github.com/mozilla-services/autopush-rs/blob/c04252087ecaf22684b558cf9a8f5e8fcb3df0f1/autopush-common/src/lib.rs#L47-L64
[apple-fee]: https://developer.apple.com/programs/enroll/
[apple-gov]: https://www.apple.com/legal/transparency/push-token.html
[apple-key]: https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns
[apple-push]: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
[bcd]: https://github.com/mdn/browser-compat-data/releases/tag/v8.1.14
[cr-badge]: https://developer.chrome.com/docs/capabilities/web-apis/badging-api
[cr-block]: https://github.com/chromium/chromium/blob/63d66c9829030c6f6a2c5a737f325251c8b72a2d/components/permissions/permission_decision_auto_blocker.cc#L33-L55
[cr-count]: https://github.com/chromium/chromium/blob/63d66c9829030c6f6a2c5a737f325251c8b72a2d/chrome/common/chrome_features.cc#L1629-L1673
[cr-generic]: https://github.com/chromium/chromium/blob/63d66c9829030c6f6a2c5a737f325251c8b72a2d/chrome/browser/push_messaging/push_messaging_notification_manager.cc
[cr-help]: https://support.google.com/chrome/answer/3220216?hl=en&co=GENIE.Platform%3DAndroid
[cr-prompt]: https://developer.chrome.com/blog/notification-prompts-android
[cr-rate]: https://developer.chrome.com/blog/web-push-rate-limits
[cr-revoke]: https://blog.google/chromium/automatic-notification-permission/
[cvx-docker]: https://github.com/get-convex/convex-backend/blob/0d9c81f39f7a694daddbd7cbdcac35b0dbe40395/self-hosted/docker-build/Dockerfile.backend#L124-L129
[cvx-hkdf]: https://github.com/get-convex/convex-backend/commit/bc0fc936a89fbe33ea6966d9f153efe205b44aab
[cvx-sched]: https://docs.convex.dev/scheduling/scheduled-functions
[cvx-work]: https://www.convex.dev/components/workpool
[faq]: https://web.dev/articles/push-notifications-faq
[fcm-price]: https://firebase.google.com/pricing
[fcm-prio]: https://firebase.google.com/docs/cloud-messaging/android-message-priority
[fcm-stale]: https://firebase.google.com/docs/cloud-messaging/manage-tokens
[fcm-ttl]: https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan
[ff-162]: https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/162
[ff-quota]: https://github.com/mozilla-firefox/firefox/blob/878c1c96d85577adc5109424749cafb2035bdb83/dom/push/PushService.sys.mjs#L942-L975
[gdpr]: https://eur-lex.europa.eu/eli/reg/2016/679/oj
[gdpr-13]: https://gdpr-info.eu/art-13-gdpr/
[ios-guide]: https://support.apple.com/guide/iphone/iphea86e5236/ios
[lib-b65]: https://github.com/block65/webcrypto-web-push
[lib-neo]: https://github.com/ryoppippi/web-push-neo
[lib-pf]: https://github.com/draphy/pushforge
[lib-wp]: https://github.com/web-push-libs/web-push
[mdn-change]: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event
[ms-hosts]: https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/firewall-allowlist-config
[play]: https://support.google.com/googleplay/android-developer/answer/6112435?hl=en
[rfc8030]: https://www.rfc-editor.org/rfc/rfc8030#section-8.1
[rfc8030-topic]: https://www.rfc-editor.org/rfc/rfc8030#section-5.4
[rfc8291]: https://www.rfc-editor.org/rfc/rfc8291
[rfc8292]: https://www.rfc-editor.org/rfc/rfc8292#section-4.2
[twa]: https://github.com/GoogleChromeLabs/bubblewrap/blob/168a29c2dc3e0a2f85f74e32d996ee75db07551d/packages/cli/README.md?plain=1#L363
[ux]: https://web.dev/articles/push-notifications-permissions-ux
[w3c]: https://www.w3.org/TR/2026/WD-push-api-20261121/
[w3c-badge]: https://github.com/w3c/push-api/pull/402
[wk-164]: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
[wk-26]: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
[wk-30]: https://github.com/WebKit/WebKit/blob/75809b98e4ca339fb5c552eac5847684d2fabaf1/Source/WebCore/Modules/notifications/NotificationData.h#L42
[wk-badge]: https://webkit.org/blog/14112/badging-for-home-screen-web-apps/
[wk-decl]: https://webkit.org/blog/16535/meet-declarative-web-push/
[wk-itp]: https://webkit.org/tracking-prevention/
[wk-meet]: https://webkit.org/blog/12945/meet-web-push/
[wk-silent]: https://github.com/WebKit/WebKit/blob/75809b98e4ca339fb5c552eac5847684d2fabaf1/Source/WebKit/Shared/WebPushDaemonConstants.h#L35-L36
[wk-tag]: https://github.com/WebKit/WebKit/blob/75809b98e4ca339fb5c552eac5847684d2fabaf1/Source/WebKit/webpushd/WebPushDaemon.mm#L1458
