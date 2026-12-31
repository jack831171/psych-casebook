import { claim as item, notice } from './evidence.mjs';

// Closed clinical vocabulary. Patterns choose questions and published options, not diagnoses.
// Safety routing and eligibility checks run before these educational cards are displayed.
const signs = {
  depression: /憂鬱|抑鬱|情緒(?:很|持續)?低(?:落|沉)|心(?:情|境)(?:很|持續)?低(?:落|沉)|失去興(?:趣|致)|(?:缺乏|喪失|提不起|沒有|無)(?:動力或)?興趣|(?:什麼|什麽|做什麼)都(?:沒|提不起)興趣|快樂不起來|興趣(?:明顯)?(?:下降|減退)|\b(?:depress(?:ed|ion|ive)|low mood|anhedonia|lost interest|loss of interest|little interest)\b/iu,
  bipolar: /(?:輕)?躁(?:期|症|狂|鬱)|雙(?:相|極)|情緒(?:異常)?高(?:昂|漲)|睡眠需求(?:大幅|明顯)?(?:減少|降低|下降)|(?:睡(?:得)?[很少兩三二\d個小時]{1,8}|沒睡).{0,8}(?:不(?:會)?累|精神(?:很好|旺盛|特別好))|\b(?:bipolar|hypomani[ac]|mani[ac]|decreased need for sleep|reduced need for sleep|elevated mood)\b/iu,
  psychosis: /幻(?:聽|視|覺)|妄想|思覺失調|精神病性|(?:聽[見到]|聽得[到見]).{0,7}(?:不存在|沒有人|別人聽不[見到]|有人說話|聲音在|聲音命令)|(?:被人|有人)(?:監視|跟蹤|要害)|\b(?:psychosis|psychotic|schizophrenia|hallucinat\w*|delusion\w*|hears? voices|hearing voices|paranoi[ad]\w*)\b/iu,
  anxiety: /焦慮|恐慌|擔(?:心|憂)|過度憂慮|坐立不安|\b(?:anxious|anxiety|panic|worr(?:y|ies|ied|ying))\b/iu,
  insomnia: /失眠|睡不(?:著|好)|難(?:以)?入睡|入睡困難|睡眠(?:維持)?困難|睡眠中斷|早(?:醒|上太早醒)|淺眠|半夜(?:常|一直|容易)?醒|\b(?:insomnia|trouble (?:falling|staying) asleep|(?:difficulty|trouble) sleeping|(?:can(?:not|'t)|unable to) sleep|early morning awakening|poor sleep|difficulty (?:initiating|maintaining) sleep)\b/iu
};

const splitClause = /[。！？!?；;，,\n]|\.(?:\s|$)|\b(?:but|however|whereas|yet)\b|不過|然而|但是|但(?=有|會|現|仍|近|他|她|病|患|以|這|睡|情)/iu;
const relative = /家族史|家族病史|(?:父親|母親|兄弟|姊妹|姐姐|哥哥|父母)(?:有|曾|患|罹)|(?:父母|父親|母親|手足)(?:的)?(?:病史|診斷)|\bfamily histor(?:y|ies)|\b(?:mother|father|sister|brother)(?:'s|\s+(?:has|had|was diagnosed))\b/iu;
const historic = /過去|以前|曾經|既往|病史|曾有|小時候|童年|[\d兩一二三四五六七八九十]+年前|\bhistor(?:y|ical)\b|\bprevious(?:ly)?\b|\bformerly\b|\bused to\b|\byears? ago\b/iu;
const current = /目前|最近|近期|現在|此次|這(?:次|陣子)|現(?:有|在)|\b(?:currently|now|today|this week)\b/iu;
const negativeBefore = /(?:否認|排除|未見|未曾|沒有|無明顯|無|並非|並不|不是|不覺得|不再)[^，。；]{0,13}$|\b(?:no(?:t)?|never|without|den(?:y|ies|ied)|rules? out|negative for|absence of|remission of|no longer)\b(?:\s+[-\w']+){0,4}[\s-]*$/iu;
const negativeAfter = /^(?:[\s:：]*(?:陰性|已緩解|已消失|已排除|目前已無)|\s+(?:(?:is|are|was|were)\s+)?(?:absent|denied|in remission|ruled out|resolved)\b)/iu;
const questionBefore = /(?:是否(?:有|曾有|出現)?|有沒有|評估有無|需排除|可能有無|\brule out|\bquery|\b(?:ask|asking) about)\s*$/iu;

// A historical or family reference can change the follow-up without labeling a present episode.
// Contradictory mentions remain uncertain. A later explicit correction can resolve an old mention.
function evidenceFor(clauses, pattern) {
  let present = false;
  let past = false;
  let negated = false;
  let family = false;
  for (const clause of clauses) {
    for (const match of clause.matchAll(new RegExp(pattern.source, pattern.flags + 'g'))) {
      const before = clause.slice(0, match.index);
      const after = clause.slice(match.index + match[0].length);
      if (relative.test(clause)) {
        family = true;
        continue;
      }
      if (questionBefore.test(before) || /^\s*(?:嗎|呢|與否)/u.test(after)) continue;
      if (negativeBefore.test(before) || negativeAfter.test(after)) {
        if (!historic.test(clause)) negated = true;
        if (/(?:更正|補正|其實|澄清|correction|clarification|actually)/iu.test(clause)) present = false;
        continue;
      }
      if ((historic.test(clause) && !current.test(clause)) || /^(?:病史|史)/u.test(after)) {
        past = true;
      } else {
        present = true;
      }
    }
  }
  return {present, past, family, conflicting: present && negated};
}

const profiles = {
  depression: {
    differential: item('評估是否有憂鬱發作。確認症狀群、持續時間和功能變化，並釐清與壓力事件、身體疾病及既往情緒高昂期的關係。', 'nice-depression', 'nice-bipolar'),
    questions: [
      item('低落或失去興趣從何時開始？每週出現幾天？工作、自我照顧和人際功能各有什麼改變？', 'nice-depression'),
      item('直接詢問近期及此刻的自殺意念、意圖與可得支持；再問過去是否有異於平時的活動增加或去抑制時期。', 'nice-depression', 'nice-bipolar')
    ],
    management: item('若面談確認為較輕的單相憂鬱發作，可依偏好先討論有專業人員支持的自助治療，例如結構化行為活化，並約定追蹤。較重發作需另行討論心理治療與藥物選項。', 'nice-depression')
  },
  bipolar: {
    differential: item('釐清雙相疾患及當前病相。比對平日功能、睡眠需求、精力與行為改變，並考慮物質或藥物效應、甲狀腺疾病及精神病性疾患。', 'nice-bipolar'),
    questions: [
      item('與平常相比，睡得少時仍精力充沛嗎？有無活動量、說話速度、消費或衝動行為改變？從哪天開始？家屬觀察到什麼？', 'nice-bipolar')
    ],
    management: item('若懷疑當前躁期，應緊急安排專科面評。由醫師核對既往病相、目前藥物、反應與安全需求，再和當事人討論符合當前病相的治療。', 'nice-bipolar')
  },
  psychosis: {
    differential: item('評估精神病性症狀，釐清與情緒發作、物質使用、處方藥及身體疾病的時間關係。單一知覺或受威脅經驗仍需要背景與旁證。', 'nice-psychosis', 'nice-bipolar'),
    questions: [
      item('症狀何時出現？當事人如何理解與回應這段經驗？詢問目前安全、物質與用藥，並取得病史、身體檢查及必要的家屬資訊。', 'nice-psychosis')
    ],
    management: item('疑似首發精神病性發作宜儘速轉介早期介入服務。若經專科確認，與當事人討論抗精神病藥的效益與不良反應，並提供個別 CBT 及家庭介入。', 'nice-psychosis')
  },
  anxiety: {
    differential: item('釐清是持續、跨情境的擔憂，或突發的恐慌發作。評估病程、功能損害、物質及身體因素與其他精神症狀。', 'nice-gad'),
    questions: [
      item('擔憂涵蓋哪些事情，是否難以控制？恐懼感是持續存在，還是短時間達到高峰？影響睡眠、迴避行為或工作多久了？', 'nice-gad')
    ],
    management: item('若面談確認為廣泛性焦慮症，可依功能影響及偏好分階處理。教育與主動追蹤後仍有困擾，可討論有引導的自助治療；功能明顯受損時可討論高強度 CBT 或藥物治療。', 'nice-gad')
  },
  insomnia: {
    differential: item('評估失眠症狀的病程、睡眠機會與日間困擾。特別區分想睡卻難入睡，以及縮短睡眠後仍精神旺盛。', 'aasm-insomnia', 'nice-bipolar'),
    questions: [
      item('每週有幾晚難入睡、容易醒或過早醒？已持續幾個月？有足夠睡眠機會嗎？隔天疲倦、專注或功能有何變化？', 'aasm-insomnia')
    ],
    management: item('若確認符合成人慢性失眠症，優先討論多成分失眠認知行為治療（CBT-I）；治療前需考量共病與日夜作息。', 'aasm-insomnia')
  }
};

function matchingTrialNotes(clauses, topics) {
  const notes = [];
  const has = pattern => evidenceFor(clauses, pattern).present;
  // These are limitations of specific trials. They never select or change treatment.
  if (topics.includes('bipolar')
      && has(/雙(?:相|極).{0,4}(?:憂鬱|抑鬱)|躁鬱.{0,4}(?:憂鬱|抑鬱)|\bbipolar depression\b/iu)
      && has(/(?:正在|目前|規律)(?:服用|使用).{0,6}(?:情緒穩定劑|鋰鹽)|\b(?:taking|on|receiving) (?:a |maintenance )?(?:mood stabili[sz]er|lithium)\b/iu)
      && has(/bupropion|paroxetine|安非他酮|帕羅西汀/iu)) {
    notes.push(item('STEP-BD 納入使用情緒穩定劑的雙相憂鬱患者。加用 bupropion 或 paroxetine 相較安慰劑，未發現持續康復率顯著改善。研究範圍限於此加用策略。', 'stepbd2007'));
  }
  const age = clauses.join(' ').match(/(?:\baged?\s+)?(\d{1,3})\s*(?:歲|岁|[- ]year[- ]old|years? old|y\/?o\b)/iu);
  if (topics.includes('psychosis') && age && Number(age[1]) >= 18 && Number(age[1]) <= 40
      && has(/(?:首發|首次發作).{0,5}(?:思覺失調|精神分裂)|first[- ]episode schizophrenia/iu)
      && has(/amisulpride.{0,24}(?:四|4|four)\s*(?:週|周|weeks?)|(?:四|4|four)\s*(?:週|周|weeks?).{0,24}amisulpride/iu)
      && has(/未(?:達)?緩解|仍未緩解|\bnon[- ]?remission|\b(?:no|without) remission|\bnot (?:in remission|remitted)/iu)) {
    notes.push(item('OPTiMiSE 中，首發思覺失調類群患者使用 amisulpride 四週仍未緩解者，接續六週改用 olanzapine 與持續原治療之間，緩解率未呈顯著差異。此結果不足以決定個人的換藥時機。', 'optimise2018'));
  }
  return notes;
}

// Follow-up questions adapt to timing and functional context already supplied in the vignette.
// A reported duration is never used by itself to establish a disorder or its severity.
const durationGiven = /(?:[\d一兩二三四五六七八九十半]+|數|好幾)\s*(?:個)?(?:天|日|週|周|月|年)|\b(?:\d+|one|two|three|four|five|six|eight|several)\s*[- ]?(?:days?|weeks?|months?|years?)\b/iu;
const functionGiven = /請假|缺勤|無法工作|影響工作|工作(?:明顯)?受(?:損|影響)|學業退步|無法自理|缺課|日間疲倦|白天(?:很|常常)?(?:疲倦|打瞌睡)|\b(?:miss(?:es|ed|ing)? (?:school|work)|unable to work|daytime (?:impairment|fatigue|sleepiness))\b/iu;

function questionsFor(topic, clauses) {
  if (topic !== 'depression') return profiles[topic].questions;
  const hasTiming = clauses.some(clause => {
    const standalone = clause.replace(durationGiven, '').trim().match(/^(?:約|持續|大約|已經|近|for|about|around|lasted)?$/iu);
    if (!signs.depression.test(clause) && !standalone) return false;
    if (historic.test(clause) || relative.test(clause)) return false;
    return [...clause.matchAll(new RegExp(durationGiven.source, durationGiven.flags + 'g'))].some(match =>
      !/^[- ]?(?:old|前|以前|之前|ago)/iu.test(clause.slice(match.index + match[0].length))
    );
  });
  const hasFunction = clauses.some(clause => functionGiven.test(clause));
  if (!hasTiming && !hasFunction) return profiles.depression.questions;
  const prompt = !hasTiming ? '功能已有變化。請釐清情緒症狀開始的時間、每週出現幾天，以及期間有無恢復平日狀態。'
    : !hasFunction ? '已有時間線索。這段期間，工作、自我照顧或人際功能有什麼具體改變？'
    : '已提供病程與部分功能變化。過去有無類似發作？當時接受哪些治療、恢復情形如何？';
  return [item(prompt, 'nice-depression'), profiles.depression.questions[1]];
}

export function assessPresentation(text) {
  const clauses = (typeof text === 'string' ? text : '').normalize('NFKC').split(splitClause).map(s => s.trim()).filter(Boolean);
  const clues = Object.fromEntries(Object.entries(signs).map(([key, pattern]) => [key, evidenceFor(clauses, pattern)]));
  const topics = Object.keys(profiles).filter(key => clues[key].present);
  const differential = topics.map(key => profiles[key].differential);
  const questions = topics.flatMap(key => questionsFor(key, clauses));
  const management = [];
  const conflicting = topics.some(key => clues[key].conflicting);
  if (conflicting) {
    questions.unshift(notice('同一評估領域出現肯定及否定描述。請依當事人、症狀、發生時間及目前狀態分開記錄，再討論治療。'));
  }

  if (clues.bipolar.past || clues.bipolar.family) {
    questions.unshift(item('請區分本人既往病相與家族病史，釐清曾有的活動增加、持續時間與當時功能，並在取得同意後核對旁證。', 'nice-bipolar'));
  }
  if (topics.length === 0) {
    questions.push(notice('請補充虛構成人個案的主要困擾、開始時間、相較於平日的功能變化，以及目前是否有安全或身體上的急迫問題。'));
    return {topics, differential, questions, management};
  }

  if (conflicting) return {topics, differential, questions, management};
  const complexMood = clues.bipolar.present || clues.bipolar.past || clues.psychosis.present;
  for (const topic of topics) {
    // Avoid a unipolar treatment card or a generic sleep/anxiety intervention when phase is unclear.
    if (complexMood && ['depression', 'insomnia', 'anxiety'].includes(topic)) continue;
    management.push(profiles[topic].management);
  }
  if (complexMood && !clues.bipolar.present && !clues.psychosis.present) {
    management.push(item('先由醫師釐清既往病相、目前治療及本次發作的性質，再共同討論處置。', 'nice-bipolar'));
  }
  management.push(...matchingTrialNotes(clauses, topics));
  return {topics, differential, questions, management};
}
