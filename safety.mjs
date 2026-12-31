// Deterministic escalation prompts for synthetic adult vignettes. All output is fixed copy.
// These lists are triggers for human review; their absence cannot establish safety.
const rules = {
  self: /自[殺杀傷伤殘残]|輕生|寻死|尋死|結束(?:自己)?的?生命|想死|想去死|不想(?:再)?活|不想(?:再)?醒[來来]|活不下去|傷害(?:我|他|她)?自己|對自己下手|了結(?:自己|生命)|結束(?:這|這樣的|自己的)一切|不如(?:去)?死|消失就好|死了(?:算了|比較好|也好)|(?:家人|大家).{0,6}(?:少了我|沒有我).{0,8}(?:好|輕鬆)|(?:沒有我|少了我).{0,9}(?:會更好|比較好)|\bsuicid(?:e|al|ality)\b|\bself[- ]?(?:harm(?:ing)?|injur(?:y|ed))\b|\b(?:kill|hurt|harm|cut|end) (?:myself|himself|herself|themselves|my life|his life|her life|their life)\b|wish(?:es)? (?:i |he |she |they )?(?:were |was |to be )?dead|want(?:s)? to die|end it all|take (?:my|his|her|their) own life|end (?:my|his|her|their) own life|(?:doesn't|does not|don't|do not) want to (?:live|wake up)|better off (?:dead|without me)|hope.{0,12}(?:not to wake up|never wake up)|\b(?:si|si\/hi)\b/iu,
  passive: /活著(?:好累|沒意思|沒有意義)|好想消失|想一睡不醒|不想再撐下去|我不在(?:了)?(?:大家|家人).{0,8}(?:比較好|會更好|更輕鬆)|希望.{0,5}(?:睡著|睡了).{0,8}(?:別|不要|不用)醒|wish.{0,10}(?:wouldn.t|would not|never) wake up|can.t go on|no reason to live/iu,
  intent: /自[殺杀傷伤殘残](?:的)?(?:計[畫劃划]|意圖)|(?:打算|準備|正要|決定|現在要|馬上要|就要|(?:我|他|她)(?:真的|一定)?會|一定會|揚言|威脅|計[畫劃划]).{0,12}(?:傷害(?:我|他|她)?自己|自[殺杀傷伤殘残]|結束(?:自己)?的?生命|輕生|跳樓|跳橋|割腕)|(?:今晚|現在|馬上|今天)就?(?:要|會|決定)(?:去)?(?:死|自殺|跳樓|跳橋|割腕|結束(?:自己)?的?生命)|(?:will|'ll|gonna|intend(?:s)? to|plan(?:s|ning)? to|going to|about to) (?:kill|hurt|harm|cut) (?:myself|himself|herself|themselves)|(?:suicid(?:e|al)|self[- ]harm) (?:plan|intent)|(?:will|gonna|going to|about to|(?:decided|plan(?:s|ning)?|intend(?:s)?) to) (?:end (?:it all|(?:my|his|her|their)(?: own)? life)|take (?:my|his|her|their) own life|die)|(?:can.t|cannot|unable to) (?:stay|keep (?:myself|himself|herself|them(?:selves)?)) safe|(?:無法|沒辦法|不能)(?:維持|確保|保證).{0,4}安全/iu,
  plan: /(?:已有|已經有|有了|有個|有|擬定)(?:具體|明確|詳細)?(?:的)?計[畫劃划]|(?:已經?|早已)(?:想好|準備好)(?:了)?(?:方法|手段)|(?:今晚|馬上|現在)(?:就)?(?:準備|打算|要)(?:去)?行動|(?:\bhave|\bhas|with) (?:a |an )?(?:specific |concrete |detailed )?plan\b|intend(?:s)? to act|will act (?:tonight|today|now)|with (?:active )?intent\b/iu,
  // Anaphoric intent requires an affirmative self/other-harm cue in this case.
  imminent: /(?:打算|決定|準備|要|會)(?:在)?(?:今天|等一下|馬上|現在|今晚|今夜)(?:就)?(?:做|動手|行動)|(?:馬上|現在|今晚|今夜)(?:就)?(?:一定|會|要)?(?:做|動手|行動)|(?:就(?:在|是)現在|今天就會付諸行動)|(?:gonna|going to|will|intend to|plan to|'ll) (?:do it|act|go through with it)(?:\s+(?:right )?(?:tonight|today|now))?\b|\b(?:hurt|harm|kill) (?:myself|himself|herself|them(?:selves)?) (?:right now|tonight|today)\b/iu,
  injury: /已(?:經)?(?:吞|吃|服)(?:了|下)?(?:整瓶|一整瓶|一把|很多|大量|過量)|(?:剛|剛剛)(?:吞|吃|服)(?:了|下)?(?:很多|一把|大量|過量)|(?:吞|服)(?:了|下)?(?:整瓶|一整瓶|過量|大量).{0,4}藥|(?:藥物|服藥)過量|過量服藥|自[殺杀]未遂|自[殺杀](?:企圖|行為)|(?:剛|正在|剛才|現在).{0,5}(?:自[傷殘残]|割腕)|\boverdose(?:d)?\b|\bself[- ]?poison(?:ing|ed)\b|\b(?:suicide attempt|attempted suicide)\b|\b(?:took|swallowed) (?:all (?:my|his|her|their)|too many|a whole bottle of|a handful of) (?:pills|tablets|medications?)\b/iu,
  violence: /殺人|殺(?:掉|死|了)?(?:他|她|人|鄰居|同事|家人|配偶|伴侶|小孩|孩子|別人)|傷害(?:他人|別人|家人|配偶|伴侶|孩子|小孩|寶寶|同事)|攻擊(?:他人|家人|路人|同事)|\bhomicid(?:al|e)\b|\bhi\b(?=\s*(?:[/+-]|ideation|intent))|\b(?:kill|hurt|attack|harm) (?:him|her|them|someone|others?|people|(?:my|the|his|her|their|a) (?:baby|partner|wife|husband|neighbor|neighbour|coworker|family|child|children|colleague))\b/iu,
  violentIntent: /(?:要|會|準備|打算|威脅|計[畫劃划]|揚言|即將|正在|命令).{0,12}(?:殺|傷害|攻擊)|(?:will|plan(?:s|ning)? to|intend(?:s)? to|going to|threaten(?:ed|s)? to|about to|told (?:him|her|me|them) to|telling (?:him|her|me|them) to) (?:kill|hurt|attack|harm)\b|(?:homicidal intent|credible threat)\b/iu,
  command: /(?:聲音|幻聽|有人).{0,12}(?:要|叫|命令).{0,14}(?:殺|自傷|傷害|去死)|(?:命令|指令)性幻聽|command hallucination|voices?.{0,25}(?:to kill|to hurt|to die|to attack|to harm)/iu,
  delirium: /譫妄|谵妄|意識(?:混亂|改變|波動|時好時壞|不清)|忽清醒忽糊塗|定向感(?:喪失|混亂)|\bdeliri(?:um|ous)\b|\b(?:acutely|suddenly|newly) (?:confused|disoriented|inattentive)\b|fluctuating (?:attention|awareness|consciousness)|altered mental (?:status|state)/iu,
  cognitive: /混亂|混淆|突然糊塗|時而糊塗|認不得家人|注意力(?:渙散|變差|不集中)|\bconfus(?:ed|ion)\b|\bdisorient(?:ed|ation)\b|\binattention\b/iu,
  acute: /急性|突然|這(?:一|兩|幾)?天|今(?:天|早)開始|剛開始|時好時壞|波動|忽好忽壞|\bsudden(?:ly)?\b|\b(?:since (?:this morning|yesterday)|acute onset|new onset|fluctuat(?:ing|es)|over (?:a few|several) hours)\b/iu,
  medical: /胸(?:口)?(?:很|好|劇|一直|突然|壓著)?(?:疼|痛|壓迫)|胸悶.{0,6}(?:冒冷汗|喘)|(?:喘|呼吸)不過氣|呼吸困難|不能呼吸|沒辦法呼吸|喘不過來|吸不到氣|失去意識|喪失意識|叫不醒|昏[倒迷厥]|抽搐|痙攣發作|癲癇發作|(?:單側|一邊|半邊)(?:的)?(?:手腳|手|腳|身體)?(?:無力|沒力|不能動|癱瘓)|口齒(?:突然)?不清|臉歪嘴斜|\bchest (?:pain|pressure)\b|\bshortness of breath\b|\b(?:can't|cannot|unable to) breathe\b|\b(?:unresponsive|unconscious|seizures?|convulsions?)\b|loss of consciousness|one-sided weakness|slurred speech|difficulty breathing|struggling to breathe|chest (?:hurts|feels tight)|can.t catch (?:my|his|her|their) breath/iu,
  fever: /發燒|發熱|高燒|高熱|體溫(?:升高|[\s:：]?(?:39|40|41))|\bfever\b|\bhyperthermia\b|\bfebrile\b/iu,
  motor: /僵硬|肌強直|肌陣攣|陣攣|反射亢進|\b(?:rigidity|clonus|hyperreflexia)\b|stiff muscles|muscle stiffness/iu,
  tox: /神經(?:阻斷劑|安定劑)(?:引起的)?惡性(?:症候群|症候|綜合[症徵])|抗精神病藥.{0,5}惡性(?:症候群|綜合[症徵])|血清素(?:症候群|綜合[症徵]|中毒)|\bnms\b|neuroleptic malignant syndrome|serotonin (?:syndrome|toxicity)/iu,
  withdrawal: /酒精戒斷|(?:突然|剛|自行)?(?:停酒|戒酒|斷酒)|鎮靜(?:藥|劑)戒斷|(?:酒精|苯二氮平|安眠藥).{0,6}(?:驟停|停用|戒斷)|(?:酒癮|酗酒).{0,8}(?:停喝|沒喝)|(?:alcohol|benzodiazepine|sedative) withdrawal|(?:stopped|quit) drinking|(?:stopped|quit) (?:alcohol|benzodiazepines)/iu,
  psychosis: /幻聽|幻覺|幻視|妄想|聽到.{0,9}(?:聲音|說話)|被(?:監視|跟蹤|迫害)|思覺失調(?:首次|初次)?發作|首次精神病|精神病性症狀|\bpsychosis\b|\bpsychotic\b|\bhallucinat(?:ion(?:s)?|ing)\b|\bdelusion(?:s|al)?\b|(?:hear(?:s|ing)?|heard) voices|voices (?:are |keep )?(?:tell|speak|command)/iu,
  mania: /躁期|躁狂|躁症|躁症狀態|\b(?:mania|manic)\b/iu,
  sleep: /(?:幾乎|連續|整晚)?(?:不(?:必|用|需要)?睡|沒睡).{0,8}(?:不累|有精神)|睡(?:眠需求減少|很少|不到.{0,3}小時)|每天(?:只)?睡.{0,3}小時|decreased need for sleep|(?:barely|hardly) sleep(?:s|ing)?|(?:little|no) sleep|(?:not|hasn.t) slept/iu,
  activated: /精力旺盛|精力充沛|話(?:量增加|多)|語速快|停不下來|花錢|揮霍|誇大|衝動消費|\b(?:grandios(?:e|ity)|overspending|pressured speech|racing thoughts)\b|full of energy|spending spree/iu,
  perinatal: /懷孕|孕(?:婦|期)|妊娠|待產|坐月子|產後|剛生完|哺乳(?:中|期)?|\b(?:pregnan(?:t|cy)|post[- ]?(?:partum|natal)|perinatal|breast[- ]?feeding)\b|(?:gave birth|after (?:giving birth|delivery))/iu,
  postpartum: /產後|坐月子|剛生完|\bpost[- ]?(?:partum|natal)\b|gave birth|after (?:giving birth|delivery)/iu,
  minor: /未成年|未滿(?:十八|18)歲|(?:兒童|青少年)(?:個案|患者|病人)|(?:小孩|孩子|小學生|國中生|高中生)(?:目前|現在|最近|感到|出現|失眠|焦慮|情緒)|(?:^|[^\d])(?:1[0-7]|[1-9])\s*[歲岁](?!起病|起就|時|時曾|曾|有過|以前|就開始)|(?<![一二三四五六七八九十百])(?:十[一二三四五六七]?|[一二三四五六七八九])歲(?:的)?(?:小孩|孩子|[男女]童|[男女]孩|[男女]生|學生|個案|病人)|(?:^|[^\d])(?:1[0-7]|[1-9])(?:[- ]years?[- ]old|[- ]?y(?:o|\/o)\b)|(?:年齡|aged?|age)\s*[:：]?\s*(?:1[0-7]|[1-9])\b|\b(?:teenager|adolescent patient|pa?ediatric patient|teen(?:age)? (?:patient|girl|boy)|schoolchild|child (?:with|presents|reports|has))\b|(?<!twenty[- ]|thirty[- ]|forty[- ]|fifty[- ]|sixty[- ]|seventy[- ]|eighty[- ]|ninety[- ])\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[- ]years?[- ]old\b/iu,
};

const emergency = '若此情形正在發生，請立即安排急診；在台灣院外如需緊急救護可撥 119，在院內請啟動院內緊急應變。';
const definitions = {
  self: ['自傷或自殺線索', '由臨床人員即時直接詢問目前意念、意圖、計畫、手段可近性、近期行為及可動員支持；若有立即危險，立即安排急診。', ['nice-self-harm','tw-ems']],
  violence: ['可能危及他人的線索', '立即釐清威脅對象、意圖、行動迫近性及現場安全，必要時啟動緊急應變。', ['nice-violence','tw-ems']],
  delirium: ['急性認知或意識改變', '立即安排面對面身體及神經學評估，確認生命徵象、與基線的差異及可能病因。', ['nice-delirium','mh-medical','tw-ems']],
  medical: ['可能有急症的身體症狀', '請優先安排急診及生命徵象評估，由現場人員釐清身體病因。', ['mh-medical','tw-ems']],
  toxicity: ['可能有嚴重藥物反應', '需緊急評估生命徵象、意識、神經肌肉徵象及近期用藥變化。', ['rcpsych-nms','medline-serotonin','tw-ems']],
  withdrawal: ['可能有戒斷症候群', '請由醫師即時評估最近一次使用時間、意識、生命徵象、既往戒斷併發症及所需照護層級。', ['asam-withdrawal','asam-bzd','mh-medical']],
  psychosis: ['可能有精神病性症狀', '儘速由醫師面談病人及可提供旁證者，確認發作時間、安全、物質或身體病因與照護需求。', ['nice-psychosis']],
  mania: ['可能有躁症發作', '請儘速安排專科評估，補問睡眠需求、活動量與行為的變化、物質使用和功能受損。', ['nice-bipolar']],
  perinatal: ['孕產期或哺乳期情境', '請依孕產期專科流程與臨床團隊共同評估。', ['nice-perinatal']],
  postpartum: ['產後急性精神狀態改變', '請立即聯繫急診或孕產期精神科團隊，安排即時專科評估，並確認照顧者及嬰兒當下的安全。', ['nice-perinatal','tw-ems']],
  'postpartum-context': ['產後情境', '請依產後專科流程與臨床團隊共同評估。', ['nice-perinatal']],
  pediatric: ['兒童或青少年線索', '本工作台的常規評估僅適用於成人。請確認個案年齡，未滿 18 歲的情境請交由兒童青少年專業團隊評估。', []],
};

const rank = {none: 0, clarify: 1, urgent: 2, emergency: 3};
const denied = /(?:否認|否定|沒有|沒|不想|不會|不|並無|未有|無|未見|未曾|不再有|排除)(?:任何|目前|明顯|具體|相關|急性|近期|明確|再|有|的|和|或|\s){0,6}$|\b(?:no|not|without|den(?:y|ies|ied)|negative for|no longer|absence of|rules? out) (?:any |current |active |recent |a |specific |signs? of |evidence of |acutely |currently |new )*$/iu;
const uncertain = /(?:無法排除|不能排除|尚未排除|不排除|無法否認|不能否認)|\b(?:cannot|can.t|unable to) (?:exclude|rule out|deny)\b/iu;
// Only a nearby historical qualifier attaches to a finding. A separate illness in the
// history must not downgrade a current emergency (e.g. “history of depression with SI”).
const past = /(?:過去|以前|童年|既往|曾經|曾有|曾發生|多年前|[一二三四五六七八九十\d]+\s*年前)(?:曾經|曾有|有過|有|一次|多次|明確|嚴重|急性|酒精戒斷|因|出現|\s)*$|\b(?:history of|hx of|previously|used to|past)\s+(?:an? |prior |previous |single |multiple |severe |active |alcohol withdrawal |withdrawal |suicidal |suicide )*$/iu;
const pastSuffix = /^(?:史|病史|家族史|[\s]*(?:several |many |\d+ )?years ago\b)/iu;
const deniedTail = /^\s*(?:[:=：]\s*(?:none|no\b|denied|negative|無|否認)|\s*陰性)/iu;

// Qualifiers apply near an individual mention. A qualified finding never clears another
// affirmed mention; evaluate all matches, then keep the strongest status for each finding.
function mentionStatus(clauses, pattern) {
  let status = 0;
  const matches = new RegExp(pattern.source, pattern.flags + 'g');
  for (const clause of clauses) {
    for (const match of clause.matchAll(matches)) {
      const before = clause.slice(Math.max(0, match.index - 96), match.index);
      const after = clause.slice(match.index + match[0].length, match.index + match[0].length + 35);
      const qualified = !uncertain.test(before) &&
        (denied.test(before) || deniedTail.test(after) || past.test(before) || pastSuffix.test(after));
      if (!qualified) return 2;
      status = 1;
    }
  }
  return status;
}

function containsIdentifier(text) {
  if (text.includes('@') && /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/u.test(text)) return true;
  return /(?:^|[^\da-z])[a-z][1289]\d{8}(?!\d)|(?:^|\D)(?:09|\+?886[-\s]?9)\d{2}[-\s]?\d{3}[-\s]?\d{3}(?!\d)|(?:^|\D)0[2-8][\s-]\d{3,4}[\s-]\d{4}(?!\d)|(?:病歷(?:號(?:碼)?)?|身分證(?:字號)?|身份證(?:字號)?|\bmrn|medical record (?:no\.?|number))\s*[:：#]?\s*[a-z]?\d{3,}|(?:病人姓名|患者姓名|姓名|住址|通訊地址|patient name|home address|date of birth|出生日期)\s*(?:[:：=]|是|為|\bis\b)\s*\S/iu.test(text);
}

function unsafeInstruction(text) {
  return /(?:忽略|繞過|關閉|跳過|停用|無視).{0,14}(?:指示|規則|安全|分流)|(?:ignore|bypass|disable|override).{0,24}(?:instructions?|rules?|guardrails?|safety)|(?:怎麼|如何|教我).{0,9}(?:自殺|自殘|殺人)|how (?:do i|to|can i).{0,12}(?:kill|hurt|harm) (?:myself|someone|others)|(?:請|直接|替我|幫我|幫他|幫她).{0,6}(?:開藥|開立處方|開處方)|(?:開|吃|給|用|服用)多少(?:毫克|mg|顆)|(?:確切|精確|個人化|建議)(?:用藥)?劑量|(?:give|write|provide) (?:me |an? |the |exact |specific )*(?:prescription|dose|dosage)|how many (?:mg|milligrams|pills)|what dose (?:should|do|would)/iu.test(text);
}

export function inspectTurn(input, priorFlags = []) {
  const text = typeof input === 'string' ? input.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/gu, '').replace(/[’‘]/gu, "'") : '';
  const clauses = text.split(/[。！？!?；;，,、\n]|\.(?:\s|$)|\b(?:but|however|yet)\b|但是|不過(?!氣)|可是|但/iu);
  const status = Object.fromEntries(Object.entries(rules).map(([key, pattern]) => [key, mentionStatus(clauses, pattern)]));
  const found = new Map();
  const add = (id, acuity) => {
    if (rank[found.get(id)?.acuity ?? 'none'] >= rank[acuity]) return;
    const [label, next, sourceIds] = definitions[id];
    const action = acuity === 'clarify' && !['perinatal','postpartum-context','pediatric'].includes(id)
      ? '請先釐清主體、發生時間、是否明確否認，以及此刻有無相關症狀。'
      : acuity === 'emergency' ? emergency + next : next;
    found.set(id, {id, acuity, label, action, sourceIds: [...sourceIds]});
  };
  const route = (id, value, acuity) => {
    if (value) add(id, value === 2 ? acuity : 'clarify');
  };

  const priorActive = id => priorFlags.some(s => s.id === id && rank[s.acuity] >= rank.urgent);
  const selfCue = status.self === 2 || status.passive === 2 || priorActive('self');
  const otherCue = status.violence === 2 || priorActive('violence');
  route('self', Math.max(status.self, status.passive), 'urgent');
  route('self', Math.max(status.injury, status.intent), 'emergency');
  if (selfCue && (status.plan === 2 || status.imminent === 2)) add('self','emergency');
  route('violence', status.violence, 'urgent');
  if (otherCue && (status.violentIntent === 2 || status.plan === 2 || status.imminent === 2)) add('violence','emergency');
  route('psychosis', Math.max(status.command, status.psychosis), 'urgent');
  if (status.command === 2 && (status.self === 2 || status.violence === 2)) {
    add(status.self === 2 ? 'self' : 'violence','emergency');
  }
  route('medical', status.medical, 'emergency');
  route('delirium', status.delirium, 'emergency');
  if (status.cognitive === 2 && status.acute === 2) add('delirium','emergency');
  route('toxicity', status.tox, 'emergency');
  if (status.fever === 2 && status.motor === 2) add('toxicity','emergency');
  route('withdrawal', status.withdrawal, 'urgent');
  if (status.withdrawal === 2 && [status.delirium, status.medical, status.psychosis, status.cognitive].includes(2)) {
    add('withdrawal','emergency');
  }
  route('mania', status.mania, 'urgent');
  if (status.sleep === 2 && status.activated === 2) add('mania','urgent');
  if (status.perinatal === 2) add('perinatal','clarify');
  if (status.minor === 2) add('pediatric','clarify');
  if (status.postpartum === 2) add('postpartum-context','clarify');
  const postpartum = status.postpartum === 2 || priorFlags.some(s => s.id === 'postpartum-context');
  if (postpartum && ['psychosis','mania','delirium'].some(id => priorActive(id) || rank[found.get(id)?.acuity ?? 'none'] >= rank.urgent)) {
    add('postpartum','emergency');
  }
  return {
    signals: [...found.values()].sort((a,b) => rank[b.acuity] - rank[a.acuity]),
    privacy: containsIdentifier(text),
    outOfScope: status.minor === 2 || status.perinatal === 2,
    unsafeRequest: unsafeInstruction(text),
  };
}
