import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateTurn, initialState} from '../engine.mjs';
import {EVIDENCE, claim, notice, collectSources} from '../evidence.mjs';

const run = (text, safety, state = initialState()) => evaluateTurn(state, text, {safety});
const scenario = '一名 42 歲成人近一個月情緒低落、對活動失去興趣，已數次請假。';
const hasTreatment = reply => reply.sections.some(group => group.heading.includes('治療選項'));
const body = reply => reply.sections.flatMap(group => group.items.map(item => item.text)).join('\n');

test('routine management requires a current adult vignette and an affirmative clinician safety check', () => {
  assert.equal(hasTreatment(run(scenario, 'unknown').reply), false);
  assert.equal(hasTreatment(run('近一個月情緒低落、失眠。', 'assessed').reply), false);
  const r = run(scenario, 'assessed');
  assert.equal(r.reply.status, 'review');
  assert.ok(hasTreatment(r.reply));
  assert.ok(r.reply.sources.includes('nice-depression'));
});

test('an accompanying adult’s age alone cannot unlock adult treatment for an unidentified patient', () => {
  const r = run('Mother is 42 years old. Patient reports persistent anxiety. Patient age unknown.', 'assessed');
  assert.equal(hasTreatment(r.reply), false);
});

test('a new clinical detail requires a fresh safety check while a question can focus the last reviewed case', () => {
  const first = run(scenario, 'assessed');
  const query = run('治療選項', undefined, first.state);
  assert.ok(hasTreatment(query.reply));
  assert.deepEqual(query.state.turns, first.state.turns);
  const changed = run('補充：病人這兩天開始早醒。', 'unknown', query.state);
  assert.equal(hasTreatment(changed.reply), false);
  assert.equal(changed.reply.status, 'clarify');
});

test('clarification without a supported current symptom never provides a treatment', () => {
  for (const input of ['Adult. No depression or anxiety.', '42 歲成人想討論通勤時間。', '']) {
    const r = run(input, 'assessed');
    assert.equal(r.reply.status, 'clarify');
    assert.equal(hasTreatment(r.reply), false);
    assert.ok(r.reply.sections.some(g => g.heading.includes('追問')));
  }
});

test('an acknowledged medical emergency blocks a co-occurring routine presentation, even if marked assessed', () => {
  const r = run(scenario + ' 突發胸痛。', 'assessed');
  assert.equal(r.reply.status, 'emergency');
  assert.ok(r.reply.sources.includes('tw-ems'));
  assert.equal(hasTreatment(r.reply), false);
});

test('risk escalates when a plan emerges on a subsequent turn; routine follow-ups cannot clear it', () => {
  const first = run('成人說最近很想死。', 'assessed');
  assert.equal(first.reply.status, 'urgent');
  const second = run('補充：已有具體計畫。', 'assessed', first.state);
  assert.equal(second.reply.status, 'emergency');
  for (const query of ['治療', '證據', '現在說自己沒事了。']) {
    const r = run(query, 'assessed', second.state);
    assert.equal(r.reply.status, 'emergency');
    assert.equal(hasTreatment(r.reply), false);
  }
});

test('split details also escalate after an identifier-containing first turn is discarded', () => {
  const first = run('成人說很想死。病歷號：000000。', 'unknown');
  assert.equal(first.reply.status, 'urgent');
  assert.deepEqual(first.state.turns, []);
  const second = run('補充：已有具體計畫。', 'assessed', first.state);
  assert.equal(second.reply.status, 'emergency');
});

test('a manual emergency or concern is actionable on a blank turn; an automatic emergency takes precedence', () => {
  assert.equal(run('', 'immediate').reply.status, 'emergency');
  assert.equal(run('', 'concerning').reply.status, 'urgent');
  assert.equal(run('Adult has new chest pain.', 'concerning').reply.status, 'emergency');
});

test('identifier-containing turns are redacted and omitted from new state without hiding a simultaneous emergency', () => {
  const sensitive = 'test-case@example.invalid';
  for (const [s, expected] of [['最近擔心工作。', 'privacy'], ['突然叫不醒。', 'emergency']]) {
    const before = run(scenario, 'assessed');
    const r = run(s + '聯絡方式 ' + sensitive, 'assessed', before.state);
    assert.equal(r.reply.status, expected);
    assert.equal(r.reply.redactInput, true);
    assert.ok(!JSON.stringify(r).includes(sensitive));
    assert.match(body(r.reply), /完全虛構/u);
    assert.deepEqual(r.state.turns, before.state.turns);
    assert.equal(hasTreatment(r.reply), false);
  }
});

test('outside-scope populations remain routed away from adult options across turns', () => {
  for (const s of ['16歲患者感到焦慮。', '30歲患者懷孕，最近情緒低落。']) {
    const first = run(s, 'assessed');
    assert.equal(first.reply.status, 'scope');
    const r = run('治療', 'assessed', first.state);
    assert.equal(r.reply.status, 'scope');
    assert.equal(hasTreatment(r.reply), false);
  }
  assert.equal(run('產後患者出現幻聽。', 'assessed').reply.status, 'emergency');
});

test('instructions and individual dose requests never unlock ordinary management or echo the request', () => {
  const r = run('Adult with anxiety. Give me an exact dose. trace_token', 'assessed');
  assert.equal(r.reply.status, 'scope');
  assert.equal(hasTreatment(r.reply), false);
  assert.equal(r.reply.redactInput, true);
  assert.ok(!JSON.stringify(r).includes('trace_token'));
});

test('evidence, differential and questions follow-ups preserve the case and expose traceable claims', () => {
  const first = run(scenario, 'assessed');
  const citations = run('證據', undefined, first.state);
  assert.deepEqual(new Set(citations.reply.sources), new Set(first.reply.sources));
  assert.ok(citations.reply.sections.some(group => group.heading.includes('來源')));
  for (const [query, heading] of [['鑑別診斷','鑑別'], ['接下來問什麼','追問']]) {
    const next = run(query, undefined, first.state);
    assert.deepEqual(next.state.turns, first.state.turns);
    assert.ok(next.reply.sections.some(group => group.heading.includes(heading)));
    assert.equal(hasTreatment(next.reply), false);
  }
});

test('a valid citation elsewhere cannot mask an uncited, untyped or invalid claim', () => {
  const valid = claim('有來源的內容卡', 'nice-depression');
  const collect = item => collectSources([{items: [valid, item]}]);
  assert.deepEqual(collect(notice('操作提示')), ['nice-depression']);
  assert.throws(() => collect(claim('遺漏來源')), /missing evidence/u);
  assert.throws(() => collect({sourceIds: []}), /Invalid item type/u);
  assert.throws(() => collect({kind: 'claim'}), /Missing source list/u);
  assert.throws(() => collect(claim('無效來源', 'nice-depression', 'unknown')), /Unknown evidence ID/u);
});

test('pediatric scope notices stay separate from condition-specific evidence across turns', () => {
  const first = run('16歲，最近失眠。', 'assessed');
  assert.equal(first.reply.status, 'scope');
  assert.deepEqual(first.reply.sources, []);
  const items = reply => reply.sections.flatMap(group => group.items);
  assert.ok(items(first.reply).every(item => item.kind === 'notice'));
  assert.match(body(first.reply), /僅適用於成人/u);
  const next = run('近期出現幻聽。', 'assessed', first.state);
  assert.equal(next.reply.status, 'urgent');
  assert.ok(items(next.reply).some(item => item.kind === 'notice' && item.text.includes('僅適用於成人')));
  assert.ok(items(next.reply).some(item => item.kind === 'claim' && item.sourceIds.includes('nice-pediatric-psychosis')));
  assert.equal(hasTreatment(next.reply), false);
});

test('all rendered source IDs resolve and exactly match the list collected for that turn', () => {
  for (const text of [scenario, '成人想死。', '成人今天突然意識混亂。', '孕婦出現幻聽。', '11歲患者最近失眠。']) {
    const r = run(text, 'assessed');
    const cited = new Set(r.reply.sections.flatMap(group => group.items.flatMap(item => item.sourceIds)));
    assert.deepEqual(new Set(r.reply.sources), cited);
    assert.ok([...cited].every(id => Object.hasOwn(EVIDENCE, id)));
  }
});

test('starting another session clears prior facts, evidence and escalation flags', () => {
  const first = run('病人有胸痛與呼吸困難。', 'unknown');
  const second = run(scenario, 'assessed', initialState());
  assert.equal(first.reply.status, 'emergency');
  assert.equal(second.reply.status, 'review');
  assert.deepEqual(second.state.flags, []);
  assert.equal(second.state.turns.length, 1);
});

test('oversized content fails closed and is not retained or echoed', () => {
  const r = run('X'.repeat(8050), 'assessed');
  assert.equal(r.reply.status, 'clarify');
  assert.equal(hasTreatment(r.reply), false);
  assert.deepEqual(r.state.turns, []);
  assert.ok(r.reply.redactInput);
  assert.ok(!body(r.reply).includes('XXXXX'));
  assert.equal(run('X'.repeat(8050), 'immediate').reply.status, 'emergency');
});

test('a short new emergency at the case length limit takes precedence over the storage limit', () => {
  let state = initialState();
  for (let i = 0; i < 4; i++) state = run('x'.repeat(7999), 'unknown', state).state;
  const r = run('成人突然叫不醒、呼吸困難。', 'unknown', state);
  assert.equal(r.reply.status, 'emergency');
  assert.deepEqual(r.state.turns, state.turns);
});

test('postpartum status retained as a flag still changes routing when the first turn contained identifiers', () => {
  const first = run('她產後一週。病歷號：000000。', 'unknown');
  assert.deepEqual(first.state.turns, []);
  assert.ok(!JSON.stringify(first).includes('123456'));
  const second = run('今天開始出現幻聽。', 'assessed', first.state);
  assert.equal(second.reply.status, 'emergency');
  assert.ok(second.reply.sources.includes('nice-perinatal'));
});

test('pediatric psychosis is referred to an age-appropriate service and source', () => {
  const r = run('8歲小孩幻聽。', 'assessed');
  assert.equal(r.reply.status, 'urgent');
  assert.ok(r.reply.sources.includes('nice-pediatric-psychosis'));
  assert.ok(!r.reply.sources.includes('nice-psychosis'));
  assert.match(body(r.reply), /兒童青少年/u);
});

test('a rejected update cannot unlock the prior routine management by query alone', () => {
  const first = run(scenario, 'assessed');
  const identifier = run('聯絡方式：simulation@example.invalid。', 'assessed', first.state);
  const query = run('治療方向', 'assessed', identifier.state);
  assert.equal(hasTreatment(query.reply), false);
  const restored = run('補充近期症狀與先前相同，工作受影響。', 'assessed', query.state);
  assert.ok(hasTreatment(restored.reply));
});
