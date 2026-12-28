# SmartMeds with Python

This edition runs on your computer. It reuses the dashboard in [docs](docs/) and replaces the cloud account and reminder services with Flask, SQLite and APScheduler. The [GitHub Pages demo](https://ksk-22.github.io/SmartMedicineReminder/) stays independent. Local accounts do not import or sync Firebase or guest data.

**Use made-up data only.** The app is a portfolio project. It is unsuitable for real health information, medication decisions or reliable alerts.

## Windows quick start

Install Python 3.12 with the Windows Python launcher. [Download the project](https://github.com/ksk-22/SmartMedicineReminder/archive/refs/heads/main.zip), extract it and open PowerShell in the folder containing requirements.txt. Run:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m smartmeds
```

On later starts, run just the last command. Stop with Ctrl+C.

## macOS or Linux

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m smartmeds
```

## Try the full workflow

1. Open [127.0.0.1:5000](http://127.0.0.1:5000) in the browser. Enter a username and a unique demo password. Check **Start a new account with 28 days of sample logs** and select **Create local account**. Leave the box clear for an empty account.
2. Open **Weekly report**. Download the PNG chart, compare morning and later logs, then inspect the estimate for the next scheduled reminder. The sample contains 56 invented outcomes, so the estimate can be demonstrated immediately.
3. Open **Assistant** and try “next dose”, “weekly report”, “list medicines” or “add a reminder”. The last command opens a form for your review. Set a fictional reminder one or two minutes ahead, leave the tab open, and wait for the in-app notice.
4. Log, skip or snooze a reminder. Check **History** and reopen the report. Sign out from your profile. Accounts persist across restarts, but sessions expire when the Python process stops.

## Implementation and limits

- [Flask and Flask-Login](smartmeds/__init__.py) use hashed passwords, per-session CSRF tokens and account-specific queries. SQLite stores one versioned schedule per account. Stale writes are rejected and the tab reloads. The account limit is 100 medicines and requests are capped at 2 MB. The database in `instance/` is unencrypted. Keep the development server on loopback. Do not expose it to the internet.
- [APScheduler](smartmeds/__main__.py) refreshes a due queue every 15 seconds in the account's browser time zone. The dashboard polls every 10 seconds. The queue includes pending doses due within the past hour, respects same-day snoozes and excludes logged doses. Background tabs may be throttled. Browser permission is optional. There is no email delivery in this edition.
- [Matplotlib](smartmeds/analysis.py) renders the last seven calendar days on demand. The percentage is taken divided by all due or already logged doses. Unlogged counts are reconstructed from the current schedule. Changing or deleting a medicine can change past unlogged counts. Logged snapshots are retained.
- **Experimental skip estimate.** A scikit-learn logistic regression fits that account's preceding 56 complete days on demand. Inputs are sine and cosine of the scheduled time and a weekend flag. The target is an explicit Skipped versus Taken entry. Missing logs are excluded. At least 20 entries and three of each class are required. If there is a pending future dose today or tomorrow, its score is shown. The score is uncalibrated and has no clinical validation. A skipped log is only a proxy for a missed dose.
- **Assistant.** The shared assistant handles add, edit and remove commands with a confirmation step. Python uses character TF-IDF for schedule questions. Camera and upload recognition run in the browser after downloading English OCR assets from jsDelivr. Browser speech tools may use online services. You can type instead.
- **Family.** Create two usernames on the same Flask server and open them in separate browser profiles. Invite the other username from Family. Accept on the second account and log a fictional dose on the first. The feed checks every ten seconds while open. Use the permission controls to allow weekly summaries or revoke access.
- **Sharing.** Select Share weekly analysis in Analytics for a summary or PNG. Preview it before sharing. The standalone install and offline shell are available on the GitHub Pages edition.
- The browser keeps theme, avatar, notification preference and alert timestamps locally. Keep all project files together. The Flask app loads assets from the sibling docs folder.

## Tests

Using the same virtual environment, install pytest and run `python -m pytest -q test/test_local.py`. On Windows replace `python` with `.\.venv\Scripts\python.exe` if the environment is inactive. The tests use temporary databases.

For browser tests, install Node.js and run `npm install --no-save --no-package-lock playwright` or install Playwright in a separate Node environment. Run `npx playwright install chromium`. With a disposable local server running, run `node test/local.cjs` (creates a fictional test account). Run `node test/interface.cjs` for the standalone guest demo. Both support a custom Chromium executable through CHROMIUM_PATH.
