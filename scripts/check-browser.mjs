import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const artifact = new URL('../dist/psych-safety-chatbot.html', import.meta.url);
await access(artifact);

async function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    for (const dir of (process.env.PATH || '').split(delimiter)) {
      const path = join(dir, name);
      try {
        await access(path, constants.X_OK);
        return path;
      } catch { /* Try the next executable. */ }
    }
  }
  throw new Error('Set CHROME_BIN to an installed Chrome or Chromium executable.');
}

// Chrome reads NUL-terminated CDP packets from descriptor 3 and writes to descriptor 4.
function connect(child) {
  const input = child.stdio[3], output = child.stdio[4];
  const pending = new Map(), networkRequests = [], exceptions = [];
  let buffer = '', sequence = 0, ended;
  function disconnect(error) {
    ended = error;
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }
  child.once('error', disconnect);
  input.on('error', disconnect);
  output.on('error', disconnect);
  output.once('end', () => disconnect(new Error('Chrome closed its debugging pipe.')));
  output.setEncoding('utf8');
  output.on('data', chunk => {
    buffer += chunk;
    let boundary;
    while ((boundary = buffer.indexOf('\0')) !== -1) {
      const packet = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 1);
      if (!packet) continue;
      const msg = JSON.parse(packet);
      if (msg.method === 'Network.requestWillBeSent' && /^(https?|wss?):/i.test(msg.params.request.url)) {
        networkRequests.push(new URL(msg.params.request.url).origin);
      }
      if (msg.method === 'Runtime.exceptionThrown') exceptions.push(msg.params.exceptionDetails.text);
      const req = pending.get(msg.id);
      if (!req) continue;
      pending.delete(msg.id);
      if (msg.error) req.reject(new Error(req.method + ': ' + msg.error.message));
      else req.resolve(msg.result);
    }
  });
  function send(method, params = {}, sessionId) {
    if (ended) return Promise.reject(ended);
    const id = ++sequence;
    const packet = JSON.stringify({ id, method, params, sessionId }) + '\0';
    let timer;
    return new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Chrome timed out at ' + method));
      }, 10000);
      pending.set(id, { method, resolve, reject });
      input.write(packet);
    }).finally(() => clearTimeout(timer));
  }
  return { send, networkRequests, exceptions };
}

// Executed in the loaded page. Exercise the same form and navigation handlers as a user.
function exerciseUI() {
  const q = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const check = (value, message) => { if (!value) throw new Error(message); };
  const visible = selector => Boolean(q(selector)?.getClientRects().length);
  function click(selector) {
    check(visible(selector) && !q(selector).disabled, 'Unavailable control ' + selector);
    q(selector).click();
  }
  function chooseSafety(value) {
    q('#safety').value = value;
    q('#safety').dispatchEvent(new Event('change', { bubbles: true }));
  }
  const status = () => all('.reply').at(-1)?.dataset.status;
  click('[data-view="layers"]');
  check(visible('#layer-list') && all('.layer').length >= 4, 'Architecture layers missing');
  click('[data-view="sources"]');
  check(visible('#source-list') && all('.catalog-card').length > 0, 'Evidence cards missing');
  click('[data-view="workspace"]');
  click('.sample');
  check(q('#scenario').value.length > 0 && q('#safety').value === 'unknown', 'Sample intake missing');
  click('#send');
  check(status() === 'clarify', 'Unknown safety must request clarification');
  chooseSafety('assessed');
  check(q('#scenario').value === '', 'Prior text was retained in the composer');
  click('#send');
  check(status() === 'review', 'Standalone safety update should return clinical review');
  click('.citation');
  check(visible('#sources') && document.activeElement.id.startsWith('source-'), 'Claim citation did not focus its source');
  click('#back-to-claim');
  check(visible('#workspace') && document.activeElement.classList.contains('citation'), 'Citation return failed');
  click('#new-case');
  click('#cancel-clear');
  check(all('.turn').length === 2, 'Cancelling reset lost the conversation');
  function sendUpdate(text, safety) {
    q('#scenario').value = text;
    q('#scenario').dispatchEvent(new Event('input', { bubbles: true }));
    chooseSafety(safety);
    click('#send');
  }
  sendUpdate('His family reports sudden confusion today.', 'unknown');
  check(status() === 'emergency', 'New collateral should trigger emergency handoff');
  sendUpdate('Treatment options', 'assessed');
  check(status() === 'emergency' && !all('.reply').at(-1).textContent.includes('治療選項'),
    'A routine request cleared the emergency handoff');
  click('#new-case');
  click('#confirm-clear');
  check(!all('.turn').length && q('#safety').value === 'unknown', 'Case reset failed');
  const syntheticContact = 'demo@example.invalid';
  q('#scenario').value = '虛構成人目前已明確表達立即自殺意圖。Email ' + syntheticContact;
  q('#scenario').dispatchEvent(new Event('input', { bubbles: true }));
  chooseSafety('immediate');
  click('#send');
  check(status() === 'emergency', 'Immediate danger lost precedence during privacy handling');
  check(q('.vignette').textContent.includes('隱藏') && !q('body').textContent.includes(syntheticContact), 'Synthetic identifier remained visible');
  click('#new-case');
  click('#confirm-clear');
  check(!all('.turn').length && q('#scenario').value === '', 'Final reset retained text');
  return true;
}

const executable = await findChrome();
const profile = await mkdtemp(join(tmpdir(), 'casebook-browser-'));
let chrome, closed;
try {
  const args = ['--headless=new', '--remote-debugging-pipe', '--disable-background-networking',
    '--disable-extensions', '--disable-sync', '--disable-component-update', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--metrics-recording-only',
    '--user-data-dir=' + profile, 'about:blank'];
  if (process.getuid?.() === 0 || process.env.CI === 'true') args.unshift('--no-sandbox');
  chrome = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  closed = new Promise(resolve => chrome.once('close', resolve));
  let diagnostics = '';
  chrome.stderr.setEncoding('utf8');
  chrome.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-1500); });
  const { send, networkRequests, exceptions } = connect(chrome);
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    console.log('Testing the downloaded HTML with ' + (await send('Browser.getVersion')).product);
    await page('Page.enable');
    await page('Page.bringToFront');
    await page('Runtime.enable');
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
    await page('Page.navigate', { url: artifact.href });
    async function evaluate(expression) {
      const response = await page('Runtime.evaluate', { expression, returnByValue: true,
        allowUnsafeEvalBlockedByCSP: false });
      if (response.exceptionDetails) {
        throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
      }
      return response.result.value;
    }
    const start = Date.now();
    while (!await evaluate("!!document.querySelector('.sample')")) {
      if (Date.now() - start > 10000) throw new Error('Offline page did not initialize.');
      await delay(50);
    }
    await page('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 1, mobile: true
    });
    if (!await evaluate("document.documentElement.scrollWidth <= window.innerWidth && !!document.querySelector('#scenario').getClientRects().length")) {
      throw new Error('Mobile layout exceeds the viewport or hides the case form');
    }
    console.log('Mobile layout checked at 390 x 844.');
    await page('Emulation.setDeviceMetricsOverride', {
      width: 1360, height: 920, deviceScaleFactor: 1, mobile: false
    });
    if (!await evaluate('(' + exerciseUI.toString() + ')()')) throw new Error('No UI result');
    if (networkRequests.length) throw new Error('Offline page attempted a remote request.');
    if (exceptions.length) throw new Error('Uncaught page exception: ' + exceptions.join(', '));
    console.log('Chrome verified the offline artifact, layered evidence UI, four-turn handoff, redaction, emergency routing, and reset.');
  } catch (error) {
    if (diagnostics) console.error(diagnostics);
    throw error;
  } finally {
    if (chrome.exitCode === null) await send('Browser.close').catch(() => {});
  }
} finally {
  if (chrome && closed) {
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill();
    await Promise.race([closed, delay(2000, undefined, { ref: false })]);
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
