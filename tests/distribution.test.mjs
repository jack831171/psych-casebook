import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {EVIDENCE} from '../evidence.mjs';

const html = readFileSync(new URL('../dist/psych-safety-chatbot.html', import.meta.url), 'utf8');

test('offline document pins executable script and style bytes and blocks network connections', () => {
  assert.match(html, /connect-src 'none'/u);
  assert.match(html, /form-action 'none'/u);
  for (const tag of ['script', 'style']) {
    const embedded = Array.from(html.matchAll(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'gu')));
    assert.equal(embedded.length, 1);
    const digest = createHash('sha256').update(embedded[0][1]).digest('base64');
    assert.ok(html.includes("'sha256-" + digest + "'"));
  }
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+rel="stylesheet"|\bimport\(\s*['"]/u);
});

test('every evidence card exposes an HTTPS source, study type, date and scope', () => {
  for (const [id, card] of Object.entries(EVIDENCE)) {
    assert.equal(new URL(card.url).protocol, 'https:', id);
    assert.ok(card.title && card.kind && card.year && card.scope.length > 15, id);
  }
});
