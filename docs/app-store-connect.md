# App Store Connect: Fatty 3

The listing text is in `ios/fastlane/metadata/` (fastlane `deliver` layout): name, subtitle, promotional text, description, keywords, release notes, URLs, and the notes for the reviewer. Paste it in, or upload it with `deliver` later. This page is the rest: the answers App Store Connect asks for, worked out from what the app does.

## The app

- **Category:** Health & Fitness (primary). No secondary needed.
- **Age rating:** answer "None" to every content question; no unrestricted web access (the app loads only its own site), no gambling, no user-generated content shared with others (nothing of a lifter's is visible to anyone else). Result: 4+.
- **Price:** Free. No in-app purchases.
- **Copyright:** 2026, the developer's name.
- **Sign-in for review:** Fatty has no passwords, so there is no demo account to give. The reviewer notes say to use Sign in with Apple. If Review asks for one anyway, make a Google account for them and log a workout or two in it first.

## App Privacy ("Data collection")

Fatty does **not** track (no data used for tracking, no data shared with data brokers, no ads). Everything collected is **linked to the user** and used only for **App Functionality**, except diagnostics.

| Apple's data type | Collected? | What it is |
|---|---|---|
| Contact Info: Name | Yes | the name from sign-in or typed at setup |
| Contact Info: Email Address | Yes | from Google or Apple (a relay address with Hide My Email) |
| Health & Fitness: Health | Yes | bodyweight, and the birthday, sex and height the levels use (typed by the lifter; Health readings stay on the device and are **not** collected) |
| Health & Fitness: Fitness | Yes | workouts, sets, programs, templates, notes |
| Identifiers: User ID | Yes | the account id |
| Diagnostics: Other Diagnostic Data | Yes, **not linked** | a failure's kind and page, with ids masked (`/api/report`) |
| Everything else (location, contacts, browsing, purchases, financial, photos, audio, search history, usage data, advertising data, device ID) | No | |

Push tokens and the Sign in with Apple refresh token are kept to deliver notifications and to revoke access on deletion; Apple's guidance doesn't ask for them as a data type.

## Before submitting

1. Fatty 3's web is live on main and the cut-over migration is applied.
2. Build 3.0 from main has reached TestFlight, and it's been tried on an iPhone and the Apple Watch: sign in with Apple and Google, log and finish a workout (phone and watch), the widgets, Apple Health on and off, delete a throwaway account.
3. Screenshots: 6.9" iPhone (1320 × 2868) and 13" iPad (2064 × 2752), plus the Apple Watch.
4. Paste the listing, answer the sections above, pick the build, and submit.
