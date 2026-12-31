// 只有操作與適用範圍提示可以不附來源。逐項檢查，避免同一輪的其他引用掩蓋遺漏。
export const claim = (text, ...sourceIds) => ({kind: 'claim', text, sourceIds});
export const notice = text => ({kind: 'notice', text, sourceIds: []});

export function collectSources(sections) {
  const used = new Set();
  for (const group of sections) for (const {kind, sourceIds} of group.items) {
    if (!Array.isArray(sourceIds)) throw new Error('Missing source list');
    if (kind === 'notice' && sourceIds.length === 0) continue;
    if (kind !== 'claim' || !sourceIds.length) throw new Error('Invalid item type or missing evidence');
    for (const id of sourceIds) {
      if (typeof id !== 'string' || !Object.hasOwn(EVIDENCE, id)) throw new Error('Unknown evidence ID');
      used.add(id);
    }
  }
  return [...used];
}

// NICE 年份為指引初版；顯示用網址指向現行建議。無標示年份的網頁另註查核年。
export const EVIDENCE = Object.freeze({
  "nice-self-harm": {
    title: "NICE NG225｜自傷評估與復發預防",
    url: "https://www.nice.org.uk/guidance/ng225/chapter/Recommendations",
    kind: "臨床指引", year: 2022,
    scope: "適用於自傷後的照護。應同時處理身體傷害與心理社會需求，合作擬定安全計畫。避免用風險分數或高、中、低分級預測自殺、決定出院。"
  },
  "nice-violence": {
    title: "NICE NG10｜短期暴力與攻擊行為處置",
    url: "https://www.nice.org.uk/guidance/ng10/chapter/Recommendations",
    kind: "臨床指引", year: 2015,
    scope: "適用於醫療與社區服務的短期暴力處置。重視保持距離、降低刺激、言語降階與工作人員支持；現場處置依人員訓練與環境決定。"
  },
  "nice-psychosis": {
    title: "NICE CG178｜成人精神病與思覺失調症",
    url: "https://www.nice.org.uk/Guidance/CG178/chapter/recommendations",
    kind: "臨床指引", year: 2014,
    scope: "成人首發精神病應儘速接受早期介入與完整評估，包括物質、身體因素與安全。確認適應症後，可討論抗精神病藥、個別認知行為治療及家屬介入。"
  },
  "nice-pediatric-psychosis": {
    title: "NICE CG155｜兒童與青少年疑似精神病",
    url: "https://www.nice.org.uk/guidance/cg155/chapter/recommendations",
    kind: "臨床指引", year: 2013,
    scope: "兒少若有疑似精神病的經驗，應儘速轉介適齡專科評估。指引另列首次出現且持續四週以上之精神病症狀的緊急轉介建議。"
  },
  "nice-bipolar": {
    title: "NICE CG185｜雙相情緒障礙評估與處置",
    url: "https://www.nice.org.uk/guidance/cg185/chapter/Recommendations",
    kind: "臨床指引", year: 2014,
    scope: "重建躁期、輕躁期與鬱期病程，納入家屬觀察、物質、身體疾病與風險。疑似躁期、嚴重憂鬱或有危險時需緊急由專業團隊評估。"
  },
  "nice-delirium": {
    title: "NICE CG103｜醫院及長照機構的譫妄",
    url: "https://www.nice.org.uk/guidance/cg103/chapter/Recommendations",
    kind: "臨床指引", year: 2010,
    scope: "適用於醫院或長照機構的成人。新近發生或波動的注意力、認知、行為改變應啟動評估，找出並處理病因。低活動型譫妄也需辨識。"
  },
  "nice-perinatal": {
    title: "NICE CG192｜周產期心理健康",
    url: "https://www.nice.org.uk/guidance/cg192/chapter/Recommendations",
    kind: "臨床指引", year: 2014,
    scope: "第 1.5.12 節建議，產後突然出現疑似精神病症狀時立即轉介，英國指引目標為轉介後四小時內完成評估。台灣實際救護由在地團隊安排。"
  },
  "nice-depression": {
    title: "NICE NG222｜成人憂鬱症治療",
    url: "https://www.nice.org.uk/guidance/ng222",
    kind: "臨床指引", year: 2022,
    scope: "成人憂鬱評估應確認病程、功能、過往情緒高昂與自殺意念。依嚴重度、過去反應與偏好討論心理治療、引導式自助或抗憂鬱藥，並安排追蹤。"
  },
  "nice-gad": {
    title: "NICE CG113｜成人廣泛性焦慮症與恐慌症",
    url: "https://www.nice.org.uk/guidance/cg113",
    kind: "臨床指引", year: 2011,
    scope: "成人廣泛性焦慮症採階梯式照護。依功能受損程度、先前介入與偏好，討論自助、認知行為治療、應用放鬆或藥物；急性身體症狀須另行評估。"
  },
  "aasm-insomnia": {
    title: "AASM｜成人慢性失眠的心理與行為治療",
    url: "https://pubmed.ncbi.nlm.nih.gov/33164742/",
    kind: "臨床指引", year: 2021,
    scope: "對已評估的成人慢性失眠障礙，強烈建議多成分失眠認知行為治療（CBT-I）。躁期的睡眠需求下降與短暫失眠須另行鑑別。"
  },
  "asam-withdrawal": {
    title: "ASAM｜酒精戒斷處置",
    url: "https://www.asam.org/quality-care/clinical-guidelines/alcohol-withdrawal-management-guideline",
    kind: "臨床指引", year: 2020,
    scope: "酒精戒斷合併癲癇、譫妄或嚴重症狀需具監測與急救能力的醫療單位。也應評估其他引起意識改變的病因。"
  },
  "asam-bzd": {
    title: "ASAM 等學會｜苯二氮平類藥物減量",
    url: "https://www.asam.org/quality-care/clinical-guidelines/benzodiazepine-tapering",
    kind: "跨學會指引", year: 2025,
    scope: "成人長期使用後突然中斷可能引起嚴重戒斷。嚴重或複雜戒斷，包括癲癇或譫妄，應在具醫療監測能力的單位處置。"
  },
  "tw-ems": {
    title: "內政部消防署｜台灣緊急救援報案",
    url: "https://www.nfa.gov.tw/cht/index.php?code=list&ids=66",
    kind: "官方服務資訊", year: "2026 查核",
    scope: "台灣緊急救護可撥 119；其他地區使用當地緊急醫療服務。此連結提供報案途徑。"
  },
  "mh-medical": {
    title: "MedlinePlus｜辨認醫療急症",
    url: "https://www.medlineplus.gov/ency/article/001927.htm",
    kind: "急症衛教", year: 2025,
    scope: "呼吸困難、胸痛、意識改變、喚醒困難等是需立即評估的身體警訊。臨床人員應依所在現場啟動急救或送醫。"
  },
  "rcpsych-nms": {
    title: "英國皇家精神科與內科醫學院｜抗精神病藥物惡性症候群",
    url: "https://www.rcpsych.ac.uk/docs/default-source/improving-care/better-mh-policy/position-statements/ps03_2014.pdf",
    kind: "學會立場聲明", year: 2014,
    scope: "疑似抗精神病藥物惡性症候群（NMS）屬醫療急症，需由急性醫院處置。此聲明支持急症轉介，不提供診斷準確度估計。"
  },
  "medline-serotonin": {
    title: "MedlinePlus｜血清素症候群",
    url: "https://medlineplus.gov/ency/article/007272.htm",
    kind: "臨床衛教", year: 2026,
    scope: "血清素相關藥物新增、調整或併用後，若出現躁動、高體溫、反射亢進或陣攣，須考慮血清素毒性並迅速接受醫療評估。"
  },
  "cdc-maternal": {
    title: "美國 CDC｜孕期及產後身體急症警訊",
    url: "https://www.cdc.gov/hearher/maternal-warning-signs/index.html",
    kind: "公共衛生警訊", year: 2024,
    scope: "孕期至生產後一年內，突然或持續嚴重頭痛、視力改變、胸痛、呼吸困難或大量出血等，需立即就醫評估。"
  },
  stanley2018: {
    title: "Stanley 等｜急診出院後的安全計畫與主動追蹤",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6142908/",
    kind: "JAMA Psychiatry｜非隨機比較世代研究", year: 2018,
    scope: "美國退伍軍人醫院 1,640 名經評估可自急診出院者，多為男性。合作式安全計畫加電話追蹤與六個月內較少自殺行為相關。研究無法決定個案能否出院。"
  },
  optimise2018: {
    title: "Kahn 等｜OPTiMiSE 首發思覺失調症譜系研究",
    url: "https://pubmed.ncbi.nlm.nih.gov/30115598/",
    kind: "The Lancet Psychiatry｜三階段介入研究", year: 2018,
    scope: "18–40 歲患者使用 amisulpride 四週仍未緩解後，隨機比較階段中，改用 olanzapine 未顯示較高緩解率。後續 clozapine 為小型開放試驗，無法據此制定通用換藥順序。"
  },
  stepbd2007: {
    title: "Sachs 等｜STEP-BD 雙相憂鬱輔助抗憂鬱藥試驗",
    url: "https://pubmed.ncbi.nlm.nih.gov/17392295/",
    kind: "NEJM｜雙盲隨機對照試驗", year: 2007,
    scope: "366 名已接受情緒穩定劑的雙相憂鬱患者，加用研究所選抗憂鬱藥，相較安慰劑，最長 26 週內的持續康復率未顯著提高。試驗未評估抗憂鬱藥單方治療。"
  },
  mindusa2018: {
    title: "Girard 等｜MIND-USA 加護病房譫妄試驗",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6364999/",
    kind: "NEJM｜雙盲隨機對照試驗", year: 2018,
    scope: "566 名呼吸衰竭或休克且發生譫妄的加護病房患者，多為低活動型。haloperidol 或 ziprasidone 均未顯著增加存活且無譫妄或昏迷的天數。此終點無法回答危險躁動的即時處置。"
  }
});
