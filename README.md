# Smart Medicine Reminder

**SmartMeds** is a browser-based portfolio demo. It starts with a fictional profile, four sample medicines, and two days of dose history. All interface code, fonts and artwork are included in [docs](docs/).

## Deploy with GitHub Pages

1. Open [Settings → Pages](https://github.com/ksk-22/SmartMedicineReminder/settings/pages).
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose **main** and **/docs**, then click **Save**.
4. When the deployment finishes, use **Visit site**. The default project address is [https://ksk-22.github.io/SmartMedicineReminder/](https://ksk-22.github.io/SmartMedicineReminder/).

The site uses relative asset paths and hash navigation. No build step, API keys or environment variables are required. For another static host, choose `docs` as the publish directory or upload its contents with `index.html` at the root.

## Run locally

From the repository root, run the following command with Python 3.

```sh
python -m http.server 8000 --directory docs
```

Open [localhost on port 8000](http://localhost:8000/). On Windows, use `py` if the Python launcher is installed instead of the `python` command.

## Try the demo

- Select **Add medicine** to schedule a daily or one-time reminder. Set a time a minute ahead to see an in-app alert.
- Use **Mark as taken** or open a dose’s menu and select **Skip dose**. Watch the counts and progress ring change.
- Select **Snooze** to delay a reminder within the same day. Use the calendar and filters to explore your schedule.
- In **My medicines**, edit a reminder or delete it. Existing logs stay in **History**, where you can undo an entry.
- Open the bell to test alerts or request optional browser notifications. Select the profile initials and **Reset demo data** to restore the samples.

## Scope and limitations

Use fictional data only. This demo is unsuitable for real medication decisions or time-critical reminders. It uses the device’s local clock and saves data in browser local storage. Clearing site data removes your changes. Each browser and site origin has its own schedule.

Keep the page open for reminders. Inactive tabs may delay timers. System notifications depend on browser support, permission and HTTPS or localhost. There is no background delivery service, email, account sync or Zoho Catalyst connection.

## Project layout

| Path | Purpose |
| --- | --- |
| [docs/index.html](docs/index.html) | Page structure and entry point |
| [docs/app.js](docs/app.js) | Scheduling, history, local storage and notifications |
| [docs/style.css](docs/style.css) | Responsive layout and medicine icons |
| [docs/bottle.svg](docs/bottle.svg) and [docs/mark.svg](docs/mark.svg) | Dashboard artwork and logo |
| [docs/OFL.txt](docs/OFL.txt) | License for the bundled DM Sans fonts |
| [frontend](frontend/) | Original React and Vite scaffold, separate from the working demo |

[GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
