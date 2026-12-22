# Stage 3 design note: optional sync

Status: **design only. Nothing here is built.** The only code is a switch that is off
(`accountSync` in `feature-flags.js`) and an empty section behind it on Your profile.

## Goal

A student who wants to can keep one plan on two devices. Everyone else keeps using
Altiora as it is now: no account, everything on the device, no new requests.

## Rules

1. Sync is off until the student turns it on. No feature may depend on it.
2. The server never has anything it can read: no plan, no key.
3. Turning it off deletes the server copy and leaves the device copy.
4. Requirements and official dates never sync. They are the same public files for everyone.

## What would sync, and what stays local

| Data | Sync? | Why |
| --- | --- | --- |
| Year, curriculum, subjects, grades, test plans | Yes | Needed for the same results on both devices |
| Targets, order, labels, own deadlines, plan steps | Yes | The plan itself |
| Interests, fields kept, checklist and practice ticks | Yes | Small, and annoying to redo |
| Notes, story bank, statement drafts | Only if ticked separately | The most personal writing, and UCAS advises against sharing drafts |
| Visit times, a save that can't be read | No | Only about this device |
| Shared copies and suggestions under review | No | They exist only while the page is open |
| Gap analysis, phase, milestones and priorities | No | Worked out again on each device |

## Encryption

- **On the device, before upload.** One random 256-bit key encrypts the plan with AES-GCM
  through the browser's Web Crypto, with a new nonce for every upload. The format version
  and a revision number are authenticated, so an old copy can't be passed off as new.
- **Moving the key.** The first device shows a pairing code, as a QR code and as words. The
  second device reads it. The code never goes to the server.
- **Recovery.** The student saves a recovery code. Without it or a paired device, the server
  copy can't be opened by anyone. The device copy and plan files still work.
- **What the server sees:** a random id, the size of the encrypted data, a revision number,
  times and IP addresses. Pad the size, and keep logs short.
- **Weak point:** the site serves the code that does the encrypting, so a compromised site
  could take the key. Keep the strict Content Security Policy and add no third-party
  scripts to the page. Say this plainly; don't claim more than it gives.

## Identity

Prefer no account: the pairing code is the identity, and no email is collected. A passkey
is an option later. Email and password would add a personal identifier, resets and breach
risk.

## Consent

- A separate choice for sync, with what is sent, where it is kept and for how long, before
  anything is uploaded. Not bundled with the terms, and not pre-ticked.
- Notes, story and drafts have their own box.
- A page that shows what is stored, with "Turn off and delete" in one step.
- Ask again if what is synced changes.
- Students are 14 to 18. In some countries the younger ones may need a parent's consent.
  **Get legal advice on this, and on where the data is hosted, before building.**

## Two devices changing the same plan

Each upload names the revision it started from, and the server refuses a stale one. The
device then downloads the newer copy and shows the differences in the same review screen
that suggestions use (`proposals.js`). Nothing is overwritten silently.

## What would have to change

- `CSP` in `scripts/lib/site-pages.mjs`: one new `connect-src` host.
- The test that the site's code makes no requests (`tests/info-pages.test.mjs`): allow one
  file, and only behind the switch.
- The privacy page, in the same change. "Altiora never sends them" would no longer be true
  for students who turn sync on, so every such sentence needs both cases.
- A server, its cost, backups, deletion and someone to run it. Altiora has none today.

## Open questions

- Is there enough demand? Plan files already move a plan between devices.
- Who runs the server, and where?
- How long is an unused copy kept? Suggested: delete after 12 months, and say so.
- Should it be reviewed by an outside security specialist before launch? Suggested: yes.
