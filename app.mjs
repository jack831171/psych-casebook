const $ = (selector) => document.querySelector(selector);
const node = (tag, className, value) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
};

const statusLabels = {
  emergency: '立即處理',
  urgent: '當日優先評估',
  clarify: '先補充評估',
  review: '供臨床覆核',
  privacy: '僅限虛構情境',
  scope: '超出適用範圍',
};

const samples = [
  ['情緒低落與早醒', '成人門診', '一名 38 歲成人近四週心情低落、失去興趣、早醒，上班經常請假。既往精神科病史、用藥與安全狀態尚待釐清。'],
  ['睡眠減少與活動增加', '家屬陪診', '一名 30 歲成人近一週睡眠需求減少，白天仍精力旺盛，家人發現其語量增加、花費超出平常。近期用藥與物質使用情形尚不清楚。'],
  ['突然混亂與定向感改變', '急性變化', '一名 72 歲成人昨天起突然混亂，注意力波動，今天不記得身處何處。家屬表示一週前仍可獨立生活。'],
];

const viewNames = { workspace: '情境討論', sources: '證據索引', layers: '系統架構' };
const safetyChoices = $('#safety');
const input = $('#scenario');

async function start() {
  const [{ evaluateTurn, initialState, LAYERS }, { EVIDENCE }] = await Promise.all([
    import('./engine.mjs'), import('./evidence.mjs'),
  ]);
  const sources = Object.entries(EVIDENCE);
  const sourceNumbers = new Map(sources.map(([id], i) => [id, i + 1]));
  let state = initialState();
  let roundCount = 0;
  let lastCitation = null;

  function showView(name, focus = true) {
    if (!(name in viewNames)) return;
    for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== name;
    for (const button of document.querySelectorAll('[data-view]')) {
      if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    $('#breadcrumb').textContent = viewNames[name];
    if (focus) {
      const heading = document.querySelector('#' + name + ' h1');
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  function evidenceLink(id, compact = false) {
    if (!Object.hasOwn(EVIDENCE, id)) return null;
    const source = EVIDENCE[id];
    const number = sourceNumbers.get(id);
    const link = node('button', compact ? 'citation' : 'reference-link', compact ? '[' + number + ']' : '[' + number + '] ' + source.title);
    link.type = 'button';
    link.title = source.title;
    link.setAttribute('aria-label', '證據 ' + number + '，' + source.title);
    link.addEventListener('click', () => {
      lastCitation = link;
      $('#back-to-claim').hidden = false;
      showView('sources', false);
      document.getElementById('source-' + id).focus();
    });
    return link;
  }

  function addSources(container, ids, compact = false) {
    for (const id of new Set(ids || [])) {
      const link = evidenceLink(id, compact);
      if (link) container.append(link);
    }
  }

  function renderEvidence() {
    for (const [id, item] of sources) {
      const card = node('article', 'catalog-card');
      card.tabIndex = -1;
      card.id = 'source-' + id;
      const meta = node('div', 'card-meta');
      meta.append(node('span', 'index-no', String(sourceNumbers.get(id)).padStart(2, '0')), node('span', '', [item.kind, item.year].filter(Boolean).join(' · ')));
      card.append(meta, node('h2', '', item.title), node('p', '', item.scope));
      try {
        const url = new URL(item.url);
        if (url.protocol === 'https:') {
          const link = node('a', 'external', '查閱原文');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noreferrer noopener';
          link.setAttribute('aria-label', '查閱原文（另開分頁）：' + item.title);
          card.append(link);
        }
      } catch { /* A registry entry without a web URL remains readable. */ }
      $('#source-list').append(card);
    }
    for (const [i, layer] of LAYERS.entries()) {
      const el = node('article', 'layer');
      const detail = node('div');
      detail.append(node('h2', '', layer.name), node('p', '', layer.description));
      el.append(node('span', 'layer-index', String(i + 1).padStart(2, '0')), detail);
      $('#layer-list').append(el);
    }
  }

  function syncForm() {
    const safetyOnly = ['immediate', 'concerning'].includes(safetyChoices.value) || (roundCount > 0 && safetyChoices.value === 'assessed');
    $('#send').disabled = !input.value.trim() && !safetyOnly;
  }

  function selectExample(text) {
    input.value = '虛構情境：' + text;
    syncForm();
    input.focus();
  }

  function composeHistory(prefix = '') {
    showView('workspace', false);
    if (prefix && !input.value.trim()) input.value = prefix;
    syncForm();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function displayReply(text, reply, chosenSafety) {
    const turn = node('article', 'turn');
    turn.setAttribute('aria-label', '第 ' + roundCount + ' 輪');
    const user = node('div', 'user-entry');
    user.append(node('div', 'turn-label', '臨床情境 · 第 ' + roundCount + ' 輪'), node('p', 'vignette', reply.redactInput || reply.status === 'privacy' ? '此輪輸入已隱藏。' : text || '已直接標記本輪安全狀態。'));
    if (chosenSafety !== 'unknown') {
      const selected = Array.from(safetyChoices.options).find((option) => option.value === chosenSafety);
      if (selected) user.append(node('p', 'safety-record', '本輪手動評估 · ' + selected.textContent));
    }
    const analysis = node('div', 'reply');
    analysis.dataset.status = reply.status;
    const head = node('div', 'reply-meta');
    head.append(node('span', 'reply-name', 'Casebook'), node('span', 'status-label', statusLabels[reply.status] || '待覆核'));
    const title = node('h2', 'reply-title', reply.title);
    title.tabIndex = -1;
    analysis.append(head, title);
    for (const section of reply.sections) {
      if (!section.items.length) continue;
      const list = node('ul');
      for (const item of section.items) {
        const li = node('li', '', item.text);
        addSources(li, item.sourceIds, true);
        list.append(li);
      }
      analysis.append(node('h3', '', section.heading), list);
    }
    if (reply.sources?.length) {
      const details = node('details', 'references');
      details.append(node('summary', '', '本輪引用來源'));
      addSources(details, reply.sources);
      analysis.append(details);
    }
    turn.append(user, analysis);
    $('#turns').append(turn);
    $('#followup-hint').hidden = false;
    $('#examples-card').hidden = true;
    $('#case-summary').hidden = false;
    $('#round-count').textContent = String(roundCount);
    $('#last-route').textContent = statusLabels[reply.status] || '待覆核';
    $('#scenario-label').textContent = '同一虛構情境的補充資訊';
    $('#composer-title').textContent = '繼續本次討論';
    $('#send').firstChild.textContent = '送出補充 ';
    $('#announcement').textContent = '第 ' + roundCount + ' 輪分析完成。' + title.textContent;
    title.focus();
  }

  $('#case-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if ($('#send').disabled) return;
    const text = input.value.trim();
    const safety = safetyChoices.value;
    try {
      const result = evaluateTurn(state, text, { safety });
      state = result.state;
      roundCount += 1;
      displayReply(text, result.reply, safety);
      input.value = '';
      safetyChoices.value = 'unknown';
      syncForm();
    } catch {
      input.value = '';
      syncForm();
      $('#unavailable').textContent = '本輪無法完成分析。若有立即危險，請依現場緊急流程處理。';
      $('#unavailable').hidden = false;
    }
  });
  $('#case-form').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!$('#send').disabled) $('#case-form').requestSubmit();
    }
  });
  input.addEventListener('input', syncForm);
  safetyChoices.addEventListener('change', syncForm);

  for (const [title, subtitle, text] of samples) {
    const button = node('button', 'sample');
    button.type = 'button';
    button.append(node('span', 'sample-meta', subtitle), node('strong', '', title));
    button.addEventListener('click', () => selectExample(text));
    $('#examples').append(button);
  }
  for (const button of document.querySelectorAll('[data-view], [data-jump]')) {
    button.addEventListener('click', () => showView(button.dataset.view || button.dataset.jump));
  }
  $('#back-to-claim').addEventListener('click', () => {
    showView('workspace', false);
    if (lastCitation?.isConnected) lastCitation.focus();
  });
  $('#continue-case').addEventListener('click', () => composeHistory());
  const followups = node('div', 'followups');
  for (const [label, prefix] of [['時間軸', '補充症狀起始與變化：'], ['物質與用藥', '補充物質與用藥史：'], ['安全評估', '補充當下安全評估：']]) {
    const button = node('button', 'followup', label);
    button.type = 'button';
    button.addEventListener('click', () => composeHistory(prefix));
    followups.append(button);
  }
  $('#case-summary').append(followups);

  function clearCase() {
    state = initialState();
    roundCount = 0;
    $('#turns').replaceChildren();
    lastCitation = null;
    $('#back-to-claim').hidden = true;
    $('#case-form').reset();
    $('#followup-hint').hidden = true;
    $('#examples-card').hidden = false;
    $('#case-summary').hidden = true;
    $('#unavailable').hidden = true;
    $('#round-count').textContent = '';
    $('#last-route').textContent = '';
    $('#scenario-label').textContent = '虛構臨床情境';
    $('#composer-title').textContent = '開始一個情境';
    $('#send').firstChild.textContent = '分析情境 ';
    $('#announcement').textContent = '已開始新情境。';
    syncForm();
    composeHistory();
  }
  const dialog = $('#clear-dialog');
  $('#new-case').addEventListener('click', () => {
    if (roundCount || input.value.trim() || safetyChoices.value !== 'unknown') dialog.showModal();
    else clearCase();
  });
  $('#confirm-clear').addEventListener('click', () => {
    dialog.close();
    clearCase();
  });
  $('#cancel-clear').addEventListener('click', () => dialog.close());
  renderEvidence();
  syncForm();
}

start().catch(() => { $('#unavailable').hidden = false; });
