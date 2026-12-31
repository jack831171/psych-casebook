import assert from 'node:assert/strict';
import test from 'node:test';
import { assessPresentation } from '../clinical.mjs';

const assess = assessPresentation;
const hasSource = (result, id) => result.management.some(claim => claim.sourceIds.includes(id));

test('unknown or omitted narrative requests clarification without diagnostic or treatment suggestions', () => {
  for (const text of ['', null, '成人門診；需要評估。', 'A headache after a long bus ride']) {
    const r = assess(text);
    assert.deepEqual(r.topics, []);
    assert.deepEqual(r.differential, []);
    assert.deepEqual(r.management, []);
    assert.ok(r.questions.length);
  }
});

test('a bilingual depression and sleep vignette offers separate, traceable hypotheses', () => {
  for (const text of ['Adult, three weeks of low mood and difficulty sleeping.',
    '42歲，情緒持續低落，三週常常睡不著。']) {
    const r = assess(text);
    assert.deepEqual(r.topics, ['depression', 'insomnia']);
    assert.ok(r.differential.every(x => x.sourceIds.length > 0));
    assert.ok(r.management.every(x => x.sourceIds.length > 0));
    assert.ok(r.questions.some(x => x.text.includes('自殺意念')));
    assert.ok(r.management.find(x => x.sourceIds.includes('aasm-insomnia')).text.includes('若確認'));
  }
});

test('negated, resolved and historical mentions do not independently activate illness topics', () => {
  for (const text of ['患者否認焦慮與失眠。', 'No depression or anxiety.', 'mania in remission.',
    '十年前有幻聽。現在沒有幻聽。', '是否有幻聽？', '家族史有躁症。', 'Father has bipolar disorder.']) {
    assert.deepEqual(assess(text).topics, [], text);
  }
});

test('a negative clause does not erase a separately endorsed symptom', () => {
  assert.deepEqual(assess('No depression, but now has anxiety.').topics, ['anxiety']);
  assert.deepEqual(assess('否認幻聽；現在很焦慮。').topics, ['anxiety']);
  assert.deepEqual(assess('沒有興趣，最近感到低落。').topics, ['depression']);
});

test('family bipolar history asks for clarification without assigning mania to the patient', () => {
  const r = assess('母親有躁鬱症。患者最近情緒低落。');
  assert.deepEqual(r.topics, ['depression']);
  assert.ok(r.questions[0].text.includes('家族'));
});

test('prior mania changes a current depression pathway and withholds unipolar treatment', () => {
  const r = assess('History of mania. Now reports depressed mood and insomnia.');
  assert.deepEqual(r.topics, ['depression','insomnia']);
  assert.equal(hasSource(r, 'nice-depression'), false);
  assert.equal(hasSource(r, 'aasm-insomnia'), false);
  assert.ok(hasSource(r, 'nice-bipolar'));
});

test('decreased need for sleep is distinct from insomnia', () => {
  for (const s of ['睡眠需求減少，情緒高昂。', 'Adult reports decreased need for sleep.']) {
    const r = assess(s);
    assert.deepEqual(r.topics, ['bipolar']);
    assert.deepEqual(r.management.map(m => m.sourceIds), [['nice-bipolar']]);
  }
});

test('psychosis or mania displaces routine sleep, depression and anxiety interventions', () => {
  const r = assess('Adult. Hearing voices, anxiety, low mood and insomnia.');
  assert.deepEqual(r.topics, ['depression','psychosis','anxiety','insomnia']);
  assert.deepEqual(r.management.map(m => m.sourceIds), [['nice-psychosis']]);
});

test('explicit correction suppresses a prior symptom mention', () => {
  assert.deepEqual(assess('Anxiety.\nCorrection: no anxiety.').topics, []);
});

test('STEP-BD card requires bipolar depression, a concurrent mood stabilizer, and one studied adjunct', () => {
  const base = '36-year-old with bipolar depression, taking lithium.';
  assert.ok(hasSource(assess(base + ' Asks about bupropion.'), 'stepbd2007'));
  assert.equal(hasSource(assess(base), 'stepbd2007'), false);
  assert.equal(hasSource(assess('Bipolar depression. Asks about paroxetine.'), 'stepbd2007'), false);
  assert.equal(hasSource(assess('Unipolar depression. On lithium. Asks about paroxetine.'), 'stepbd2007'), false);
});

test('OPTiMiSE trial card requires age, population, exposure duration, and nonremission', () => {
  const base = '28-year-old. First-episode schizophrenia. Amisulpride for four weeks. No remission.';
  assert.ok(hasSource(assess(base), 'optimise2018'));
  for (const [a,b] of [['28-year-old','45-year-old'], ['First-episode','recurrent'], ['four weeks','two weeks'], ['No remission.','Clinical improvement.']]) {
    assert.equal(hasSource(assess(base.replace(a,b)), 'optimise2018'), false);
  }
});

test('no input fragments leak into output, and the closed template vocabulary contains no regimen', () => {
  const r = assess('case_token_9876 suffers anxiety and insomnia');
  assert.ok(!JSON.stringify(r).includes('case_token_9876'));
  assert.ok(!JSON.stringify(r).match(/\d+\s*(?:mg|毫克)/iu));
});

test('contradictory current reports prompt reassessment and withhold management', () => {
  const r = assess('Currently reports insomnia. Denies insomnia.');
  assert.deepEqual(r.topics, ['insomnia']);
  assert.deepEqual(r.management, []);
  assert.ok(r.questions[0].text.includes('肯定及否定'));
});

test('a nonclinical substring is not a manic symptom', () => {
  assert.deepEqual(assess('Adult wants a manicure.').topics, []);
});

test('follow-up about course and function advances once both are supplied', () => {
  const first = assess('A 45-year-old with low mood.').questions[0];
  const follow = assess('A 45-year-old with low mood.\nThree weeks; missed work.').questions[0];
  assert.ok(first.text.includes('從何時開始'));
  assert.ok(follow.text.includes('過去有無類似發作'));
});
