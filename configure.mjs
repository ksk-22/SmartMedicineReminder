// Run from the repository root after firebase login and Web app registration.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const [projectId, flag, ...extra] = process.argv.slice(2);
if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') ||
    (flag && flag !== '--email') || extra.length) {
  console.error('Usage: node configure.mjs PROJECT_ID [--email]');
  process.exit(1);
}
const raw = execFileSync('firebase', [
  'apps:sdkconfig', 'WEB', '--project', projectId, '--json', '--non-interactive'
], {encoding:'utf8',shell:process.platform==='win32',stdio:['ignore','pipe','inherit']});
const web = JSON.parse(raw).result?.sdkConfig;
if (web?.projectId !== projectId || !web.apiKey || !web.appId || !web.authDomain) {
  throw new Error('Expected a registered Firebase Web app in the selected project.');
}
// Allow only public web fields. Never embed admin credentials or email secrets.
const {apiKey, authDomain, appId} = web;
const config = {firebase:{projectId,apiKey,authDomain,appId}, emailService:flag==='--email'};
writeFileSync(new URL('./docs/firebase-config.js',import.meta.url),
  '// Generated public Firebase Web configuration.\nwindow.SMARTMEDS_CONFIG = '+JSON.stringify(config,null,2)+';\n');
console.log('Updated docs/firebase-config.js for '+projectId+'. Email controls: '+config.emailService);
