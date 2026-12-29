# SmartMeds setup

For the local Flask app, see [Python setup and tests](PYTHON.md). It requires no cloud keys or Firebase sign-in.

## Enable family sharing

If accounts already work, use the existing project. Publishing the web files alone does not deploy database permissions.

1. Open **Firestore Database → Rules** in the Firebase console. Compare the current rules with [firestore.rules](firestore.rules). Save a copy of the existing rules.
2. Add the complete `match /familyLinks/{link}` block inside `match /databases/{database}/documents`, alongside the schedules block. Keep the existing schedule and unrelated rules intact. Publish the merged rules. Never enable public database access.
3. Reload both clients. With two verified demo accounts, send an invitation through **Family**, accept on the second account, then log a fictional dose in the first account. Check the second account’s feed. Revoke the link and confirm it disappears.

The family document stores both account identifiers and selected aggregate data. After acceptance, the member UID controls access. Only the owner can publish the feed and set permissions. Either party may delete the link. Changes to permissions clear the old feed before republishing. Schedules stay owner-only. A recipient can retain anything copied before revocation.

The emulator tests cover verified membership, list queries, acceptance, rejected unauthorized reads and writes, and revocation. No background delivery service is required for open-app family updates.

## Connect the GitHub Pages version to Firebase

GitHub Pages serves the web app from `main/docs`. It cannot run the scheduler. You can activate accounts first and add email later. Guest mode works without either service.

Use a new Firebase project dedicated to this demo. The rules below replace the project's Firestore rules. Run commands from the root of a local clone with Node.js 22 and Git installed. Replace `PROJECT_ID` throughout with the Firebase project ID shown in Project settings.

## 1. Create the project and enable accounts

1. In the [Firebase console](https://console.firebase.google.com/), create a project. Analytics is optional. Register one **Web** app named SmartMeds. You can skip Firebase Hosting because GitHub Pages already hosts the UI.
2. In **Authentication → Sign-in method**, enable **Email/Password**. Under **Settings → Authorized domains**, add `ksk-22.github.io`. Add `localhost` if testing locally.
3. In **Firestore Database**, create the default database in production mode. Choose a nearby region such as Mumbai if available.
4. Install the CLI, sign in with the project owner account, publish the access rules and generate the public web configuration.

```sh
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules --project PROJECT_ID
node configure.mjs PROJECT_ID
```

The helper reads the single registered Web app using the Firebase CLI. It writes only public app identifiers and a web API key to `docs/firebase-config.js`. Never put a service account, admin key, email API token or password there.

5. Publish the configuration. If you are setting up email immediately, complete section 2 before committing.

```sh
git add docs/firebase-config.js
git commit -m "Connect SmartMeds to Firebase"
git push origin main
```

After the Pages deployment, select **Sign in → Create account**. Verify the email and select **I verified my email**. Add a fictional medicine and sign in on another device to check sync. Signed-in data is stored under `schedules/{uid}`. The demo does not import guest data. **Forgot password?** sends a Firebase reset link.

## 2. Activate background email reminders

Firebase requires the [Blaze plan for deployed functions](https://firebase.google.com/docs/functions/get-started). Review billing and set budget alerts before enabling it. [Cloud Scheduler](https://firebase.google.com/docs/functions/schedule-functions), Firestore reads, secret storage, function execution and email delivery can incur charges. This small demo checks every opted-in document every minute, about 1,440 schedule reads per opted-in user per day, excluding receipt checks. Use an indexed due-time queue before scaling.

1. Set up [Resend](https://resend.com/docs/send-with-nodejs), verify a sending domain you control, and create a sending API key. Choose a sender address on that domain.
2. Run the commands below. Paste the key only at the Firebase CLI secret prompt. Supply your verified sender address when deployment prompts for `REMINDER_FROM`. The backend uses the Mumbai region. To change the app link in messages, edit `appURL` in `functions/reminders.js` before deployment.

```sh
npm ci --prefix functions
firebase functions:secrets:set RESEND_API_KEY --project PROJECT_ID
firebase deploy --only functions:sendDueReminders --project PROJECT_ID
```

3. Only after the function deploys successfully, expose the opt-in control on GitHub Pages.

```sh
node configure.mjs PROJECT_ID --email
git add docs/firebase-config.js
git commit -m "Enable scheduled email controls"
git push origin main
```

4. Sign in to a verified account, open the bell and choose **Enable email reminders**. Schedule a new fictional dose several minutes ahead and close the browser. Check the verified inbox, Resend activity and Firebase function logs. **Test reminder** checks browser alerts only. Sign back in and select **Turn off emails** to unsubscribe. Signing out alone keeps the email schedule active.

### Delivery behavior

- Only the verified Firebase account address is used. Resend receives that address and a generic message without medicine names, notes or dosage.
- The scheduler checks the current and previous nine minutes. Taken or skipped doses are excluded. Simultaneous reminders are grouped. A transaction reserves the delivery and a stable provider key protects retries.
- The function limits each account to 24 distinct reminder slots within a rolling 24-hour period. Timers and delivery are best effort. A late edit cannot recall a message already being sent.
- Email uses the time zone saved at opt-in. If you travel, open the bell to switch to the current device zone. Dashboard times use the device clock.
- The app stores one bounded document per user, up to 100 medicines and 2,000 logs, subject to Firestore document limits. Use test data only.
- To stop the backend entirely, pause its job in Google Cloud Scheduler or remove the deployed function. Hiding the web control alone does not stop the job.

## 3. Verify locally without sending email

Run the unit tests with Node.js. For the integration test, install the Firebase CLI and its supported JDK. The tests were run with Firebase CLI 14.27.0 and Java 21. Newer CLIs may require a newer JDK.

```sh
node --test test/reminders.test.js
npm ci --prefix functions
firebase emulators:exec --project demo-smartmeds --only auth,firestore "node test/emulators.js"
```

The integration test requires fresh local emulators, checks access rules and stale writes, and runs the scheduled handler twice against a simulated email provider. It refuses production projects. No real API key is required.

## Troubleshooting

- **No sign-in button** — Check that the generated configuration was pushed to the correct branch and the Pages deployment succeeded. The Firebase SDK loads from Google's CDN.
- **Schedule unavailable** — Check email verification, project ID, the default Firestore database and the deployed access rules.
- **No email toggle** — Confirm the scheduler was deployed and the configuration was regenerated with `--email` and pushed. Only verified signed-in accounts see this control.
- **No delivery** — Check the saved time zone, opt-in, delivery limit, sender verification, spam folder and function logs. Avoid pasting keys into issues or chat.

## Free background push for the Pages app

This is an optional, private Google Apps Script installation for a small demo. It runs separately from the paid email function. Leave Firebase on Spark. Use only fictional schedules. Never publish the timer as a web app or share its editor. The authorizing account needs access to Cloud Firestore and permission to send Firebase Cloud Messaging (FCM) messages. Its OAuth scopes are powerful. Review the two timer files before approving.

1. Compare live Firestore rules to [firestore.rules](firestore.rules). Merge only the new pushConfig/current and pushDevices/{uid} blocks into the existing database match. Keep any unrelated live rules. Deploy using the Firebase console. App clients cannot write timer configuration or read other people's registrations.
2. In Firebase Project settings → Cloud Messaging, check that the Cloud Messaging HTTP v1 and FCM Registration APIs are enabled. Use the **public** Web Push certificate key. Generate a pair only if there is none. Do not export a private key.
3. Create a private standalone [Apps Script](https://script.google.com/home) project as the project owner. In Project Settings, display the manifest file. Copy [Code.gs](timer/Code.gs) and [appsscript.json](timer/appsscript.json) into their respective files. Verify PROJECT matches the Firebase project. Add script property VAPID_PUBLIC_KEY with the public key. If Google reports an API is disabled for the script's consumer project, use a standard Cloud project with Firestore and FCM APIs enabled. Do not enable billing.
4. Run install once and approve the requested permissions. Check Executions for a successful poll. There should be one minute trigger. A recent heartbeat enables the registration button. Run stop to disable the timer. Existing registrations remain until deleted. Use the device disconnect action before stopping.
5. Sign into a verified account on your own phone. On iPhone use a Home Screen installation on iOS 16.4 or later. Open the bell and choose **Enable background alerts**. Allow notifications. This replaces any previous registration for the account. Closing the app leaves it connected. Disconnect it in the bell menu before handing off a phone.

The app stores a private token, a registration identifier, time zone and up to 28 days of upcoming timestamps. Schedule saves rebuild the queue, including skips and snoozes. Opening a signed-in session in the last week renews the window in the same time zone. Reconnect after travel, a permission reset or expiry. The script queries up to ten due devices per run. It sends only a generic prompt and removes expired or invalid registrations. A five-minute cutoff limits stale retries. Delivery can be delayed, missed or duplicated, particularly if a send succeeds and receipt storage fails. Quotas, connectivity, OS notification settings and timer delays apply. Family status updates still require an open app.

### Verification

Run the following from the repository root with Playwright, Chromium and WebKit installed.

```sh
node --test test/push.cjs test/reminders.test.js
node test/phones.cjs
firebase emulators:exec --project demo-smartmeds --only auth,firestore "node test/emulators.js"
```

For a real-device check, use a fictional one-time reminder a few minutes ahead. Close the app, lock the phone and check for a generic notification. Tap it to return to SmartMeds. Repeat with a skipped dose, a snooze and a disconnected device. Confirm the old time does not alert. Browser emulation cannot establish OS delivery.
