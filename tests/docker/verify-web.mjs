// Verify that a freshly booted DSH Web host serves the plugin's client module.
import { readFileSync } from 'node:fs';

const [outFile, errFile] = process.argv.slice(2);
if (!outFile || !errFile) {
  console.error('usage: verify-web.mjs <stdout.log> <stderr.log>');
  process.exit(2);
}

const out = readFileSync(outFile, 'utf8');
const match = out.match(/dsh web: (http:\/\/\S+)/);
if (!match) {
  console.error('verify: DSH web did not print an owner login URL');
  process.exit(1);
}
const loginUrl = match[1];

const response = await fetch(loginUrl, { redirect: 'manual' });
let html = '';
if (response.status === 200) {
  html = await response.text();
} else if ([301, 302, 303, 307, 308].includes(response.status)) {
  const setCookie = response.headers.getSetCookie?.()
    ?? [response.headers.get('set-cookie')].filter(Boolean);
  const cookie = setCookie.map((value) => value.split(';')[0]).join('; ');
  const location = new URL(response.headers.get('location') || '/', loginUrl);
  const page = await fetch(location, { headers: cookie ? { cookie } : {} });
  if (page.status !== 200) {
    console.error(`verify: authenticated page request failed with HTTP ${page.status}`);
    process.exit(1);
  }
  html = await page.text();
} else {
  console.error(`verify: owner login URL returned HTTP ${response.status}`);
  process.exit(1);
}

if (!html.includes('__ModuleLoader__')) {
  console.error('verify: Web boot payload is missing __ModuleLoader__');
  process.exit(1);
}
if (!html.includes('dsh-submodel/client.js')) {
  console.error('verify: Web boot payload does not include dsh-submodel/client.js');
  process.exit(1);
}
const err = readFileSync(errFile, 'utf8');
const pluginErrors = err.split(/\r?\n/).filter((line) =>
  /dsh-submodel/i.test(line) && /error|failed|cannot|exception/i.test(line));
if (pluginErrors.length > 0) {
  console.error('verify: dsh-submodel errors were logged during boot');
  console.error(pluginErrors.join('\n'));
  process.exit(1);
}
console.log('verify: Web boot succeeded and includes dsh-submodel/client.js');
