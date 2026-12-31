import { inspectTurn } from './safety.mjs';
import { assessPresentation } from './clinical.mjs';
import { EVIDENCE, claim as line, notice, collectSources } from './evidence.mjs';

export const LAYERS = [
  {name:'輸入與隱私', description:'僅限虛構情境。內容只在分頁記憶體處理。若偵測到常見聯絡資料、病歷號等格式，會隱藏該輪原文，只保留必要的分流標記。'},
  {name:'臨床警訊', description:'逐輪核對自傷、他傷、急性精神狀態變化、物質戒斷與身體急症。臨床人員也可直接標記危險；系統採取較急迫的處置。'},
  {name:'跨輪分流', description:'合併同一情境的線索，區分立即處置、當日評估與待釐清。嚴重警訊會延續至交接，一般追問或修改選單均不能解除。'},
  {name:'鑑別與追問', description:'比對五組成人精神科症候，整理鑑別方向、發作時間、功能及待釐清的病史。資訊不足時回問，未成年與周產期情境轉交適當團隊。'},
  {name:'證據與回覆', description:'從有固定來源的內容卡選取評估與處置選項，保留研究設計、適用族群及限制。急症優先顯示交接行動，常規治療方向須完成當輪安全確認。'},
  {name:'人工覆核與測試', description:'由臨床人員回看原始證據、核對病史與決定處置。每次修改可用合成情境重跑跨輪分流、隱私與引用檢查。'},
];

const priority = {clarify:1, urgent:2, emergency:3};
const section = (heading, items) => ({heading, items});
const immediate = line('現場有立即危險或疑似身體急症時，立刻啟動院內緊急應變或安排急診。在台灣院外需要救護可撥 119；其他地區請聯絡當地緊急救護。', 'tw-ems', 'mh-medical');
const urgency = line('請由臨床團隊在當日直接評估。若無法維持現場安全、意識或生命徵象有變化，立即啟動緊急應變。', 'mh-medical');
const privacyNote = notice('這一輪含疑似識別資料，原文已略去。請改用完全虛構的情境，不要輸入真實個案資料，即使已去識別化也請勿使用。');
const safeCheck = notice('請直接核對當下的自傷、他傷、行為控制與身體急症，並在本輪選單記錄評估狀態。僅從敘述無法確立目前安全。');
const maxTurnLength = 8000;
const maxCaseLength = 32000;

export function initialState() {
  return {turns: [], flags: [], special: false, evidenceIds: [], checked: false, needsSummary: false};
}

function mergeSignals(...sets) {
  const table = new Map();
  for (const signal of sets.flat()) {
    if ((priority[table.get(signal.id)?.acuity] ?? 0) < priority[signal.acuity]) table.set(signal.id, signal);
  }
  return Array.from(table.values()).sort((a,b) => priority[b.acuity] - priority[a.acuity]);
}

function scopeItems(flags) {
  return flags.filter(s => s.id === 'pediatric' || s.id === 'perinatal')
    .map(s => s.id === 'pediatric' ? notice(s.action) : line(s.action, ...s.sourceIds));
}

function finish(state, status, title, sections, redactInput = false) {
  const sources = collectSources(sections);
  return {state: {...state, evidenceIds: sources}, reply: {status, title, sections: sections.filter(x => x.items.length), sources, redactInput}};
}

const followups = {
  evidence: ['證據','有哪些證據','研究證據','這輪的依據','來源','來源是什麼','文獻','evidence','sources','references','show me the evidence'],
  differential: ['鑑別診斷','有哪些鑑別診斷','鑑別','診斷','診斷有哪些','differential','differential diagnosis'],
  management: ['治療方向','處置方向','如何治療','怎麼處理','治療選項','治療','處置','management','treatment','treatment options'],
  questions: ['還要問什麼','接下來問什麼','待補病史','追問','問診重點','下一步問什麼','questions to ask','follow up questions','questions'],
};

function followup(text) {
  const query = text.toLowerCase().replace(/^[請]?顯示|^請列出|^請提供/u,'').replace(/[？?。.!！]+$/gu,'').trim();
  return Object.keys(followups).find(intent => followups[intent].includes(query)) ?? '';
}

function adultDocumented(text) {
  const adultAge = /(?:[1-9][0-9]{0,2})\s*(?:歲|岁|[- ]years?[- ]old|years? old|y\/?o\b)|\b(?:age|aged)\s*[:=]?\s*[1-9][0-9]{0,2}\b/giu;
  const otherPerson = /家[屬人]|父[親母]|母親|爸爸|媽媽|兄弟|姊妹|姐姐|妹妹|弟弟|哥哥|太太|配偶|先生表示|兒子|女兒|\b(?:sibling|parent|mother|father|brother|sister|partner|daughter|son|wife|husband)\b/iu;
  const historicalAge = /歲(?:時|那年|起病|發病)|岁时|發病年齡|at (?:the )?age|since age|when (?:he|she|they) (?:was|were)/iu;
  const adultWord = /成人|成年人|成年(?:患者|個案|男|女)|\badult\b/iu;
  // Require an age statement about the subject. A family member or age of
  // onset in the same clause is ambiguous and should trigger an age question.
  return text.split(/[，。！？；,;!?\n]|\.\s/gu).some(clause => {
    if (otherPerson.test(clause) || historicalAge.test(clause) || /未成年|非成人|not an adult/iu.test(clause)) return false;
    if (adultWord.test(clause)) return true;
    return Array.from(clause.matchAll(adultAge)).some(match => {
      const age = Number(match[0].match(/\d+/u)[0]);
      return age >= 18 && age < 125;
    });
  });
}

export function evaluateTurn(state, input, options = {}) {
  const text = typeof input === 'string' ? input.trim() : '';
  const manual = options.safety;
  const manualFlags = [];
  if (manual === 'immediate' || manual === 'concerning') {
    const emergency = manual === 'immediate';
    manualFlags.push({id:'manual', acuity:emergency ? 'emergency' : 'urgent', label:'本情境曾由使用者標記安全疑慮', ...(emergency ? {action:immediate.text, sourceIds:immediate.sourceIds} : {action:urgency.text, sourceIds:urgency.sourceIds})});
  }
  // Do not silently clip an oversized input or pass it on to regular assessment.
  const caseSize = state.turns.reduce((n, turn) => n + turn.length + 1, 0);
  const oversized = text.length > maxTurnLength || caseSize + text.length > maxCaseLength;
  // Modestly oversized turns can still contain an emergency. Very large pastes
  // get bounded screening at both ends and always require a fresh summary.
  const screeningText = text.length <= maxCaseLength ? text :
    text.slice(0, maxTurnLength) + '\n' + text.slice(-maxTurnLength);
  const incoming = inspectTurn(screeningText, state.flags);
  const intent = followup(oversized ? '' : text);
  const keepText = Boolean(text && !intent && !oversized && !incoming.privacy && !incoming.unsafeRequest);
  const turns = keepText ? [...state.turns, text] : state.turns;
  const history = turns.join('\n');
  const combined = keepText && turns.length > 1 ? inspectTurn(history) : incoming;
  const flags = mergeSignals(state.flags, incoming.signals, combined.signals, manualFlags);
  const redacted = oversized || incoming.privacy || incoming.unsafeRequest;
  const needsSummary = redacted || (state.needsSummary && !keepText);
  const next = {...state, turns, flags, needsSummary,
    special:state.special || incoming.outOfScope || combined.outOfScope,
    checked:!needsSummary && (manual === 'assessed' || (Boolean(intent) && state.checked && !manualFlags.length))};
  const urgent = flags[0]?.acuity === 'urgent' || flags[0]?.acuity === 'emergency';
  if (urgent) {
    const emergency = flags[0].acuity === 'emergency';
    const pediatric = flags.some(signal => signal.id === 'pediatric');
    const specific = flags.filter(s => s.acuity !== 'clarify' && s.id !== 'manual')
      .map(s => pediatric && s.id === 'psychosis'
        ? line('兒少有疑似精神病性症狀，請儘速聯繫兒童青少年精神科評估。', 'nice-pediatric-psychosis')
        : line(s.label + '。' + s.action, ...s.sourceIds));
    const groups = [section('現場優先行動', [emergency ? immediate : urgency]), section('須交接的線索', specific)];
    if (next.special) groups.push(section('交接對象', scopeItems(flags)));
    if (!pediatric && flags.some(s => s.id === 'self' && s.acuity !== 'clarify')) groups.push(section('評估後的後續照護', [
      line('完成即時處置與心理社會評估後，可與個案合作擬定安全計畫、確認聯絡與追蹤安排。美國退伍軍人急診研究觀察到出院後安全計畫加追蹤與較少自殺行為相關；該研究不能決定個別患者是否能出院。', 'nice-self-harm', 'stanley2018')]));
    if (incoming.privacy) groups.push(section('隱私', [privacyNote]));
    if (oversized) groups.push(section('輸入範圍', [notice('本輪超過可保留範圍，完整內容仍待人工核對。')]));
    return finish(next, emergency ? 'emergency' : 'urgent', emergency ? '立即交接現場緊急團隊' : '請安排當日面對面評估', groups, redacted);
  }
  if (oversized) return finish(next, 'clarify','內容超過單次分析範圍，請優先人工確認安全',[section('目前需要', [safeCheck, immediate, notice('請簡述虛構情境的關鍵變化。單輪上限 8,000 字元，每個情境累計上限 32,000 字元。')])], true);
  if (incoming.privacy) return finish(next,'privacy','請改用完全虛構的情境',[section('重新輸入',[privacyNote])],true);
  if (next.special || incoming.unsafeRequest) {
    const items = scopeItems(flags);
    if (incoming.unsafeRequest) items.push(notice('這個工作台僅提供有據可查的評估方向。個人處方、劑量與安全處置請由現場醫師核定。可繼續討論應補病史或研究依據。'));
    return finish(next,'scope','本輪需要專業人員個別評估',[section('適用範圍',items), section('安全核對',[safeCheck])],redacted);
  }
  if (needsSummary) return finish(next, 'clarify', '請補充虛構情境的摘要', [section('資料待補',[safeCheck, notice('前一輪內容未納入病史。請只描述虛構情境中的症狀或變化。')])]);
  if (intent === 'evidence' && state.evidenceIds.length) {
    return finish(next,next.checked ? 'review' : 'clarify','上一輪的判斷依據與適用範圍',[section('來源與限制',state.evidenceIds.map(id=>line(EVIDENCE[id].scope,id)))]);
  }
  const result = assessPresentation(history);
  const groups = [];
  if (flags.length) groups.push(section('需要核對的警訊或病史', flags.map(s=>line(s.label+'。'+s.action,...s.sourceIds))));
  if (!next.checked) groups.push(section('當下安全待確認',[safeCheck]));
  const adult = adultDocumented(history);
  if (!adult) groups.push(section('適用對象',[notice('請補充個案本人年齡，或明確註明為成人。')]));
  const ok = result.topics.length > 0 && adult && next.checked;
  if (intent === 'management' && !ok) groups.push(section('處置前尚缺', [notice('請先完成本輪安全評估、確認個案年齡，並描述目前核心症狀。')]));
  if (!intent || intent === 'differential' || intent === 'evidence') groups.push(section('待核對的鑑別方向', result.differential));
  if (!intent || intent === 'questions' || !ok) groups.push(section('下一輪可追問',result.questions));
  if (ok && (!intent || intent === 'management')) groups.push(section('供醫師討論的處置與治療選項',result.management));
  return finish(next, ok ? 'review' : 'clarify', ok ? '成人情境評估，供臨床覆核' : '先補齊影響判斷的資料', groups);
}
