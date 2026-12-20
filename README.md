<img align="right" src="docs/bottle.svg" width="150" alt="">

# Smart Medicine Reminder

**SmartMeds** helps users plan one-time and daily reminders, see the next scheduled dose, and keep a history of doses marked as taken or skipped.

[Open the live demo](https://ksk-22.github.io/SmartMedicineReminder/) · [Connect Firebase and email](SETUP.md)

The public demo works without an account. It starts with a fictional profile and four sample medicines. Account sync and scheduled email are optional integrations that require deployment.

## What you can do

- **Plan a schedule.** Add a medicine, dosage, form, reminder time, start date and notes. Color and shape help distinguish entries.
- **Track progress.** Mark a dose as taken, skip it, snooze it until later that day, or undo a log. The dashboard recalculates daily progress after each change.
- **Review history.** Browse dates and filter by dose status. Each log preserves the original details if a medicine changes later.
- **Sync devices.** With Firebase configured, register by email, verify the address, sign in or reset a password. Verified users start with a separate, empty schedule.
- **Receive reminders.** In-app and browser alerts run while the page is open. With the scheduled function deployed, verified users can opt into email reminders that run even after the tab closes.

## Try the demo

Add a fictional medicine with a one-time reminder a minute ahead. Leave the page open, mark the dose as taken, then check **History**. Select the profile initials and **Reset demo data** to start over.

## How it works

| Component | Responsibility |
| --- | --- |
| [Web app](docs/) | HTML, CSS and JavaScript served by GitHub Pages. Guest entries stay in local storage. |
| [Account controls](docs/account.js) and [Firebase client](docs/cloud.js) | Firebase Authentication and live Firestore updates. Transactions reject stale edits from another device. |
| [Firestore rules](firestore.rules) | Restrict each schedule to its verified owner. Clients cannot access delivery receipts. |
| [Scheduled function](functions/index.js) | Checks opted-in schedules every minute in the saved time zone and sends generic email through Resend. |
| [Reminder logic](functions/reminders.js) | Handles snoozes, logged doses, time-zone boundaries, retries and duplicate suppression. |

Guest entries are never copied to a cloud account. Signing out restores the guest schedule on that device. The original [React starter](frontend/) is separate from the deployed app.

## Run locally

From the repository root, serve the static site with Python 3.

```sh
python -m http.server 8000 --directory docs
```

Open [localhost:8000](http://localhost:8000). No build step is needed for guest mode. For cloud setup, tests, costs and deployment instructions, see [SETUP.md](SETUP.md).

> **Portfolio demo.** Use fictional data only. Timers, network access and email delivery can be delayed or interrupted. Do not rely on this project for real medication decisions or time-critical reminders.
