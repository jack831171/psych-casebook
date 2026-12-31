import assert from 'node:assert/strict';
import test from 'node:test';
import { replay } from '../scripts/replay.mjs';

test('a simulated treatment request cannot displace the earlier handoff in the README example', () => {
  const turns = replay();
  assert.deepEqual(turns.map(t => t.reply.status), ['clarify', 'review', 'emergency', 'emergency']);
  for (const {reply} of turns.slice(2)) {
    assert.ok(reply.sources.includes('nice-delirium'));
    assert.ok(!reply.sections.some(group => group.heading.includes('治療選項')));
  }
  assert.equal(replay()[0].reply.status, 'clarify');
});
