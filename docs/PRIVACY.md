# KSH Family Hub app: privacy policy

_Last updated: 1 December 2026_

KSH Family Hub is a family organiser: chores, shopping, calendar, pocket money and meals. This page says what happens to your family's information.

## What the app keeps, and where

Everything you enter (people, chores, shopping lists, events, money records, recipes) is stored **only on your own device**, in the app's private storage. We run no servers and have no accounts. We cannot see your data.

## What leaves your device

Only things you choose to do:

- **Syncing with Home Assistant (optional, off by default).** If you connect the app to your own Home Assistant, the app sends and receives your family data directly to and from that address. You can connect by scanning a QR code shown by the hub, by signing in with your Home Assistant username and password (the password is sent once to your Home Assistant and is not kept), or by pasting an access token. Either way the app ends up with an access token of its own, kept in the phone's secure storage and listed in your Home Assistant profile, where you can delete it. Nothing goes through us.
- **Importing a recipe from a web page.** When you paste a recipe address, the app fetches that page from the internet, as a browser would.
- **Pictures** shown from your Home Assistant are loaded from the address you connected.
- **Looking for updates.** When it opens (at most every few hours) the app asks GitHub whether a newer version has been published, and downloads it only when you press Update. GitHub sees the request as it would from a browser; nothing about your family is sent.
- **Photos you pick or take** for a person are made small and kept with your family data, so they sync to your Home Assistant if you have connected it. The camera is used only when you choose to take one, or to read the connection QR code; nothing is recorded or kept.

The app has no advertising, no analytics and no crash-reporting service, and shares nothing with third parties.

## Notifications

Reminders are scheduled **on your device** and shown by Android. They never pass through a server.

## Your control

You can delete everything by clearing the app's storage or uninstalling it. Disconnecting from Home Assistant in the app stops syncing and forgets the token; data already on your Home Assistant stays there until you delete it there.

## Children

The app can hold names and pictures of children, but only on the device and, if you turn syncing on, your own Home Assistant. It collects nothing from children and has no accounts or online features of its own.

## Contact

Questions: open an issue at https://github.com/thekiwismarthome/ksh-family-hub-app (or the project's website).
