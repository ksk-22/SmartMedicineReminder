<img align="right" src="docs/bottle.svg" width="160" alt="">

# Smart Medicine Reminder

**SmartMeds** is a responsive web app for scheduling medicine reminders and tracking daily doses. The dashboard shows what’s due next, which doses you’ve taken, and what’s left for the day.

The demo opens with a fictional profile, four sample medicines, and two days of history. You can explore the full workflow without creating an account.

## Features

- **Daily dashboard** — See the next dose and its scheduled time. A progress ring shows how many doses you’ve marked as taken.
- **Medicine schedules** — Create one-time or daily reminders with a dosage, start date, time, and optional notes. Choose a color and medicine form to help distinguish entries.
- **Reminder alerts** — Receive in-app alerts, enable optional browser notifications, or snooze a reminder until later that day.
- **Dose history** — Mark a dose as taken or skipped, filter the schedule by status, and undo an entry if you make a mistake.

## Try it in a minute

Select **Add medicine**, enter a fictional medicine, and set a one-time reminder for a minute from now. Keep the page open. When the alert appears, select **Mark as taken** and watch the progress ring update. Open **History** to see the new entry.

To start over, select the profile initials and choose **Reset demo data**.

## How it works

SmartMeds builds each day’s schedule from the medicine list and checks the device’s local clock every five seconds while the page is running. Snoozing changes only that day’s reminder. Each logged dose keeps a copy of the medicine details, so editing or deleting a medicine preserves earlier records.

| Component | Implementation |
| --- | --- |
| Interface | [HTML](docs/index.html), [responsive CSS](docs/style.css), and SVG artwork |
| Scheduling and history | [Vanilla JavaScript](docs/app.js) |
| Storage | Browser `localStorage` for medicines, logs, and preferences |
| Alerts | In-app messages and the browser Notifications API |

> **Demo only.** Use fictional data. Reminders stop when the page closes and may be delayed in inactive tabs. Data stays in the current browser and is lost if you clear site data. Do not rely on this demo for medication decisions or time-critical alerts.

## Run locally

The working app is in [`docs/`](docs/). It needs no build step, backend, or API keys. From the repository root, run the following command with Python 3.

```sh
python -m http.server 8000 --directory docs
```

Open [http://localhost:8000](http://localhost:8000). To publish with GitHub Pages, select the `main` branch and `/docs` folder as the publishing source.

The [`frontend/`](frontend/) directory contains the original React and Vite starter. The standalone demo runs entirely from [`docs/`](docs/).
