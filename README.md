<img align="right" src="docs/mark.svg" width="58" alt="">

# Smart Medicine Reminder

**SmartMeds** helps users plan one-time and daily reminders, see the next scheduled dose, and keep a history of doses marked as taken or skipped.

[Run the Python app](PYTHON.md) · [Open the live demo](https://ksk-22.github.io/SmartMedicineReminder/) · [Connect Firebase and email](SETUP.md)

The public demo works without an account. It starts with a fictional profile and four sample medicines. Firebase is configured for account sync. Scheduled email is disabled on the public demo.

## Dashboard

Use the navigation toggle next to the logo to collapse the sidebar or open it on a phone. Select **Doses taken**, **Pending doses** or **Skipped doses** to filter today’s schedule. Select the same filter again to see all doses. On small screens the next pending dose comes first.

Each scheduled medicine has a time, dosage, status and available actions. Select **Mark taken** to log a dose, use the alarm icon to snooze, or open the three-dot menu for other actions. Use **View details** to review or undo a log. **Analytics** shows weekly adherence and the experimental skip estimate.

## Share the demo

Open [SmartMeds](https://ksk-22.github.io/SmartMedicineReminder/) and choose **Share demo** in the sidebar to copy the public URL. It contains no account credentials, logs or schedule information. No installation or sign-in is required.

- **Weekly report** draws a downloadable PNG using the previous six days and today. Open **Try 56 fictional logs** for a separate example that leaves your schedule unchanged.
- **Skip estimate** fits a small logistic regression in the browser. It uses scheduled time and weekend status from the previous 56 completed days, with at least 20 logs and three of each outcome. The estimate concerns a skipped entry, not whether medication was taken.
- **Assistant** uses local keyword matching to answer simple requests or open a form. Try “next dose”, “weekly report”, “list medicines” and “add a reminder”.

The [browser implementation](docs/insights.js) runs in JavaScript on GitHub Pages. The local edition uses Python, SQLite and scikit-learn. The two editions keep their data separate and estimates can differ. Use only fictional data.

## Python edition

Run the same dashboard on your computer with **Flask, Flask-Login, SQLite and APScheduler**. Download a seven-day Matplotlib report, compare logging patterns, and try a scikit-learn estimate of the next skipped log. A local reminder assistant can open the add form, show the next pending dose or summarize the week.

[Windows, macOS and Linux setup](PYTHON.md) · [Python source](smartmeds/) · [Tests](test/test_local.py)

Choose the sample account option to explore 28 days of fictional history. The model uses explicit outcomes only. It cannot tell whether someone took medication. Python data stays separate from the public site. The remaining sections describe the GitHub Pages version.

## What you can do

- **Plan a schedule.** Add a medicine, dosage, form, reminder time, start date and notes. Color and shape help distinguish entries.
- **Track progress.** Mark a dose as taken, skip it, snooze it until later that day, or undo a log. The dashboard recalculates daily progress after each change.
- **Browse a week.** Pick a date in the calendar or move between weeks. A green dot means all doses were taken. A blue dot means there are scheduled doses left or skipped.
- **Review adherence.** Select **Week** on the dashboard or compare seven-day periods in **History**. Select any bar to open that date. The percentage counts doses marked as taken divided by doses already due or logged, including skipped doses. Future unlogged doses are excluded. A dash means nothing was due or logged.
- **Check notifications.** Open the bell for due reminders, upcoming doses and recent activity. Marking alerts as read leaves the dose log unchanged.
- **Personalize the app.** Use the moon or sun to switch themes. Choose initials or an illustrated avatar under profile settings. Theme and avatar choices stay on this device. Animations respect the system’s reduced motion setting.
- **Sync devices.** With Firebase configured, register by email, verify the address, sign in or reset a password. Verified users start with a separate, empty schedule.
- **Receive reminders.** In-app and browser alerts run while the page is open. With the scheduled function deployed, verified users can opt into email reminders that run even after the tab closes.

## Try the demo

Add a fictional medicine with a one-time reminder a minute ahead. Leave the page open, mark the dose as taken, then check **History**. Select the profile icon and **Reset demo data** to start over.

## How it works

| Component | Responsibility |
| --- | --- |
| [Web app](docs/) | HTML, CSS and JavaScript served by GitHub Pages. Guest entries stay in local storage. |
| [Account controls](docs/account.js) and [Firebase client](docs/cloud.js) | Firebase Authentication and live Firestore updates. Transactions reject stale edits from another device. |
| [Firestore rules](firestore.rules) | Restrict each schedule to its verified owner. Clients cannot access delivery receipts. |
| [Scheduled function](functions/index.js) | Checks opted-in schedules every minute in the saved time zone and sends generic email through Resend. |
| [Reminder logic](functions/reminders.js) | Handles snoozes, logged doses, time-zone boundaries, retries and duplicate suppression. |

Guest entries are never copied to a cloud account. Signing out restores the guest schedule on that device. The original [React starter](frontend/) is separate from the deployed app.

## Run the static demo locally

From the repository root, serve the static site with Python 3.

```sh
python -m http.server 8000 --directory docs
```

Open [localhost:8000](http://localhost:8000). No build step is needed for guest mode. For cloud setup, tests, costs and deployment instructions, see [SETUP.md](SETUP.md).

## Interface tests

With Playwright and its Chromium browser installed, run `node test/interface.cjs` and `node test/pages.cjs` from the repository root. This guest-mode test covers theme and avatar persistence, calendar navigation, adherence totals, notifications, reduced motion and responsive widths. It runs with a fixed clock and Firebase disabled.

> **Portfolio demo.** Use fictional data only. Timers, network access and email delivery can be delayed or interrupted. Do not rely on this project for real medication decisions or time-critical reminders.
