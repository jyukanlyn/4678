import {
  BASE_SKILL_KEYS,
  BASE_SKILL_POOL,
  BASE_SKILL_MIN,
  BASE_SKILL_MAX,
  SKILL_LABELS,
  WOUNDS,
  WOUND_LABELS,
  MBD_OPTIONS,
  COMMON_SPECIALTIES,
  SERVICE_GROUPS,
  SERVICE_GROUP_LABELS,
  SERVICE_GROUP_DESCS,
  SERVICE_GROUP_SPECIALTIES,
  SECRET_SOCIETY_LABELS,
  SECRET_SKILL_CAT_LABELS,
  SECRET_SKILLS_BY_SOCIETY,
  EQUIPMENT_TABLE_LABELS,
  labelSpecialty,
  labelSecretSociety,
  labelSecretSkill,
  rollD20,
  rollBaseSkillsRandom,
  rollServiceGroup,
  rollMutantPower,
  rollSecretSociety,
  rollSecretDegree,
  rollRandomEquipment,
  generateRandomTroubleshooter
} from './rules-data.js';

const params = new URLSearchParams(location.search);
const ROOM_ID = (params.get('room') || '').trim().toUpperCase();
const ROOM_TOKEN = (params.get('token') || '').trim();
const SYSTEM = 'paranoia';
const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;

const ROLE_LABELS = {
  pl1: '玩家 1',
  pl2: '玩家 2',
  gm: '主持'
};

const STANDARD_GEAR_NOTE = [
  '制式配發（公物，損毀／遺失須賠償）：無槍管雷射槍身（須至生產後勤處領取槍管）、紅色反光連身服、額外職責裝備、PDC（1300型個人數位夥伴通訊機，可通話、拍照錄影與填檢舉表單）。',
  '個人必備：ME 身分卡（同時是身分證明、生物辨識與信用帳戶，弄丟等於身分被冒用）、一個月即食口糧與核准幸福藥物。',
  '本房間開局信用點：100 點（固定開局，不用自己填）。',
  '開局固定狀態：安全權限為紅、叛國點 1/20（換複製人重設為 1）、反叛點 25、備用複製人 5 具（本尊為第 1 具）。'
];

const SKILL_DESCS = {
  Management: '說話交涉、拍馬屁、恐嚇、審問、察言觀色',
  Stealth: '躲藏、跟蹤、搜查、監視，以及察覺異常',
  Violence: '打鬥、武器、爆破，以及跑跳、開鎖等身體操作',
  Hardware: '機械、電子、車輛、機器人與工程設備',
  Software: '程式、資料、通訊、駭客與電腦系統',
  Wetware: '醫療、藥物、生物、毒物、克隆與戶外生存'
};

const SECRET_SKILL_DEFS = {
  Uncommon: '阿爾法綜合體少見、但未必叛國，例如游泳、烹飪、駕駛非自動車輛',
  Unlikely: '興趣嗜好，通常派不上用場，例如編織、口哨、電玩',
  Unhealthy: '叛國或犯罪知識，例如宣傳、外語、偽造帳目、賭博'
};

// 名字-R-三碼大寫區碼-編號（R=紅權限、區碼=家鄉區、編號開局 1）
const NAME_RE = /^[^\s-][^-]*-R-[A-Z]{3}-\d+$/;

function safeJson(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeMbd(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const found = MBD_OPTIONS.find(
    (opt) =>
      text === opt.value ||
      text.startsWith(opt.value) ||
      text === opt.label ||
      text.startsWith(`${opt.label} `) ||
      text.startsWith(`${opt.label}(`) ||
      text.startsWith(`${opt.label}（`)
  );
  return found ? found.value : text;
}

function mbdLabel(value) {
  const norm = normalizeMbd(value);
  return MBD_OPTIONS.find((opt) => opt.value === norm)?.label || norm;
}

function labelSkill(key) {
  return SKILL_LABELS[key] || String(key);
}

function labelRole(role) {
  return ROLE_LABELS[role] || String(role || '未知');
}

function clampBaseSkill(v) {
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n)) return 6;
  return Math.max(BASE_SKILL_MIN, Math.min(BASE_SKILL_MAX, n));
}

function extractServiceGroupKey(str) {
  const text = String(str || '');
  return (
    SERVICE_GROUPS.find((g) => text.startsWith(g) || text.startsWith(SERVICE_GROUP_LABELS[g])) ||
    'Central Processing Unit'
  );
}

function extractSocietyKey(str) {
  const text = String(str || '').replace(/（臥底目標[^）]*）/, '');
  const matchSociety = (segment) =>
    Object.keys(SECRET_SKILLS_BY_SOCIETY).find(
      (k) => segment.includes(k) || segment.includes(SECRET_SOCIETY_LABELS[k])
    ) || '';

  const coverMatch = text.match(/掩護結社[：:]\s*([^）)]+)/);
  if (coverMatch) {
    const coverKey = matchSociety(coverMatch[1]);
    if (coverKey) return coverKey;
  }
  return matchSociety(text);
}

let myRole = '';
let state = { room: null, players: [], logs: [], accusations: [] };
let lastLogCount = 0;
let pollTimer = null;
const openSecrets = new Set();
let teamDirty = false;
let creationModeOverride = null; // null=依完整度自動；'creation'|'toolbox'=手動切換
let isCreationMode = false;

/* ---------- 創角完整度（進度清單／創角模式／開場按鈕共用） ---------- */
function completenessFromData(data, publicOnly = false) {
  const items = [];
  const add = (key, label, done, required = true, note = '') =>
    items.push({ key, label, done: !!done, required, note });

  add('name', '代號', NAME_RE.test(String(data.name || '').trim()));

  const raw = data.skillsRaw || {};
  const hasAllSkills = BASE_SKILL_KEYS.every((k) => raw[k] !== undefined && raw[k] !== null && raw[k] !== '');
  const skillVals = BASE_SKILL_KEYS.map((k) => Number(raw[k]));
  const inRange = hasAllSkills && skillVals.every((v) => Number.isFinite(v) && v >= BASE_SKILL_MIN && v <= BASE_SKILL_MAX);
  const sum = skillVals.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  const skillsDone = publicOnly
    ? inRange
    : inRange && (data.skillMode === 'random' || sum === BASE_SKILL_POOL);
  add('skills', '基礎技能', skillsDone, true, inRange && !skillsDone ? `自訂合計 ${sum}/${BASE_SKILL_POOL}` : '');

  add('service_group', '服務部門', String(data.service_group || '').trim());
  add('sg_spec', '部門專長', data.hasSgSpec && String(data.service_group || '').trim());
  add('mbd', '強制職責', normalizeMbd(data.mbd) && !data.mbdDuplicate, true, data.mbdDuplicate ? '與隊友同職責，請協調更換' : '');
  add('tics', '怪癖（選填）', String(data.tics || '').trim(), false);

  if (!publicOnly) {
    add('mutant', '變異能力', String(data.mutant_power || '').trim());
    add(
      'society',
      '秘密結社／階級',
      String(data.secret_society || '').trim() && Number(data.secret_degree) >= 1 && Number(data.secret_degree) <= 20
    );
    const ss = data.secretSkills || {};
    const ssDone = ['Uncommon', 'Unlikely', 'Unhealthy'].every((cat) => {
      const entry = ss[cat] || {};
      return String(entry.name || '').trim() && Number(entry.value) >= 1 && Number(entry.value) <= 20;
    });
    add('secret_skills', '三項秘密技能', ssDone);
  }

  const missing = items.filter((i) => i.required && !i.done);
  const requiredItems = items.filter((i) => i.required);
  return {
    items,
    complete: missing.length === 0,
    missingLabels: missing.map((i) => i.label),
    doneCount: requiredItems.filter((i) => i.done).length,
    requiredCount: requiredItems.length
  };
}

function savedPlayerData(p) {
  const specialties = safeJson(p.specialties_json, []);
  const list = Array.isArray(specialties) ? specialties : [];
  const skillsRaw = safeJson(p.skills_json, {});
  const energy = list.find((s) => s && s.name === 'Energy Weapons');
  const violence = Number(skillsRaw.Violence);
  const hasSgSpec =
    list.some((s) => s && s.type === 'service_group') ||
    (energy && Number.isFinite(violence) && Number(energy.value) >= violence + 8);
  const other = state.players.find((x) => x.role !== p.role && x.role !== 'gm');
  return {
    name: p.name || '',
    skillsRaw,
    skillMode: 'random',
    service_group: p.service_group || '',
    hasSgSpec,
    mbd: p.mbd || '',
    mbdDuplicate: !!(other && normalizeMbd(p.mbd) && normalizeMbd(p.mbd) === normalizeMbd(other.mbd)),
    tics: p.tics || '',
    mutant_power: p.mutant_power || '',
    secret_society: p.secret_society || '',
    secret_degree: p.secret_degree,
    secretSkills: safeJson(p.secret_skills_json, {})
  };
}

function savedCompleteness(p, publicOnly = false) {
  return completenessFromData(savedPlayerData(p), publicOnly);
}

const syncStateEl = document.getElementById('syncState');
document.getElementById('roomBadge').textContent = `房號：${ROOM_ID || '未指定'}`;
document.getElementById('roleBadge').textContent = '身分：驗證中...';

function authHeaders(isJson = false) {
  const headers = { 'X-Player-Token': ROOM_TOKEN };
  if (isJson) headers['Content-Type'] = 'application/json';
  return headers;
}

function setSync(text) {
  syncStateEl.textContent = text;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function isEditingTeam() {
  const box = document.getElementById('teamBox');
  const active = document.activeElement;
  if (!box || !active || !box.contains(active)) return false;
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName);
}

function shouldPauseTeamRender() {
  return teamDirty || isEditingTeam();
}

async function fetchState(forceTeamRender = false) {
  if (!ROOM_ID_RE.test(ROOM_ID) || !ROOM_TOKEN) {
    document.getElementById('roleBadge').textContent = '身分：未授權';
    setSync('缺少合法的房間代碼或驗證權杖，請回總入口取得專屬連結');
    stopPolling();
    return;
  }

  try {
    const url = `/api/state?system=${encodeURIComponent(SYSTEM)}&room=${encodeURIComponent(ROOM_ID)}`;
    const res = await fetch(url, { headers: authHeaders(false) });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        stopPolling();
      }
      throw new Error(data.error || `讀取失敗 (${res.status})`);
    }

    myRole = data.viewer_role || '';
    state = data;
    document.getElementById('roleBadge').textContent = `身分：${labelRole(myRole)}`;
    renderAll(forceTeamRender);

    const timeStr = new Date().toLocaleTimeString('zh-Hant', { hour12: false });
    setSync(
      shouldPauseTeamRender()
        ? `已同步 ${timeStr}｜角卡編輯中尚未儲存（暫停重繪，避免覆蓋你的輸入）`
        : `已同步 ${timeStr}`
    );
  } catch (e) {
    setSync(`錯誤：${e.message}`);
  }
}

function getCurrentSenderName() {
  if (myRole === 'gm') return '朋友電腦（主持）';
  const me = state.players.find((p) => p.role === myRole);
  return me?.name || labelRole(myRole);
}

function renderAll(forceTeamRender = false) {
  if (!state.room) return;
  document.getElementById('sceneTitle').textContent = state.room.scene_title || '簡報室 R-07';
  document.getElementById('happyVal').textContent = `${state.room.happiness ?? 80}%`;
  document.getElementById('broadcastBox').textContent = state.room.broadcast || '';

  const me = state.players.find((p) => p.role === myRole);
  if (me) {
    document.getElementById('myClone').textContent = me.clone_no ?? 1;
    document.getElementById('myTreason').textContent = `${me.treason ?? 1}/20`;
    document.getElementById('myPerv').textContent = me.perversity ?? 25;
  } else if (myRole === 'gm') {
    document.getElementById('myClone').textContent = '主持';
    document.getElementById('myTreason').textContent = `${state.room.tension ?? 0}/20`;
    document.getElementById('myPerv').textContent = '—';
  }

  updateModeUI();
  if (forceTeamRender || !shouldPauseTeamRender()) {
    teamDirty = false;
    renderTeam();
  }
  renderLogs();
  renderAccusations();
}

function updateModeUI() {
  const me = state.players.find((p) => p.role === myRole);
  const players = state.players.filter((p) => p.role === 'pl1' || p.role === 'pl2');
  const statusOf = (p) => savedCompleteness(p, p.role !== myRole);
  const incomplete = players.filter((p) => !statusOf(p).complete);

  const startBtn = document.getElementById('startGameBtn');
  const startHint = document.getElementById('startGuideHint');
  if (startBtn && !startBtn.dataset.busy) {
    startBtn.disabled = incomplete.length > 0;
    startBtn.textContent = incomplete.length > 0 ? '兩位玩家完成創角後才能開場' : '建卡完成，請朋友電腦開始任務簡報';
  }
  if (startHint) {
    startHint.textContent =
      incomplete.length > 0
        ? `尚未完成創角：${incomplete.map((p) => `${labelRole(p.role)}（缺：${statusOf(p).missingLabels.join('、')}）`).join('；')}。隊友以公開欄位判斷，機密欄位不外洩。`
        : '兩位玩家都已完成創角（隊友以公開欄位判斷），可以請朋友電腦開場。';
  }

  const bar = document.getElementById('modeBar');
  const title = document.getElementById('modeTitle');
  const hint = document.getElementById('modeHint');
  const toggle = document.getElementById('modeToggleBtn');
  if (!bar || !me) {
    isCreationMode = false;
    document.body.classList.remove('creation-mode');
    if (bar) bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const myStatus = statusOf(me);
  isCreationMode = creationModeOverride ? creationModeOverride === 'creation' : !myStatus.complete;
  document.body.classList.toggle('creation-mode', isCreationMode);

  if (isCreationMode) {
    title.textContent = '創角模式';
    hint.textContent = myStatus.complete
      ? '你正在編輯已完成的角卡；改完記得儲存。'
      : `先完成自己的角卡（還缺：${myStatus.missingLabels.join('、')}）。擲骰、指控與朋友電腦終端已暫時隱藏，避免誤觸。`;
    toggle.textContent = '檢視工具台';
  } else if (!myStatus.complete) {
    title.textContent = '工具台（創角未完成）';
    hint.textContent = `你的角卡還缺：${myStatus.missingLabels.join('、')}。完成並儲存前不能開場。`;
    toggle.textContent = '回到創角模式';
  } else if (incomplete.length > 0) {
    title.textContent = '等待開場';
    hint.textContent = `你的角卡已完成，等待 ${incomplete.map((p) => labelRole(p.role)).join('、')} 完成創角。開場前仍可編輯自己的角卡。`;
    toggle.textContent = '編輯創角';
  } else {
    title.textContent = '跑團工具台';
    hint.textContent = '兩位玩家都已完成創角，可以請朋友電腦開始任務簡報。';
    toggle.textContent = '編輯創角';
  }
}

function buildFieldInput(labelText, field, value, readonly, options = {}) {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = labelText;

  const input = document.createElement('input');
  input.type = options.type || 'text';
  input.dataset.field = field;
  input.value = String(value ?? '');
  if (readonly) input.readOnly = true;
  if (options.placeholder) input.placeholder = options.placeholder;
  if (options.min !== undefined) input.min = String(options.min);
  if (options.max !== undefined) input.max = String(options.max);

  wrap.appendChild(label);
  wrap.appendChild(input);
  return wrap;
}

function buildRollField(labelText, field, value, readonly, rollBtnLabel, onRoll, placeholder = '', options = {}) {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = labelText;

  const row = document.createElement('div');
  row.style.display = 'flex';
  row.style.gap = '6px';
  row.style.alignItems = 'center';

  const input = document.createElement('input');
  input.type = 'text';
  input.dataset.field = field;
  input.value = String(value ?? '');
  input.placeholder = placeholder;
  input.style.flex = '1';
  input.style.minWidth = '0';
  if (readonly || options.inputReadonly) input.readOnly = true;

  row.appendChild(input);

  if (!readonly) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small dark';
    btn.style.whiteSpace = 'nowrap';
    btn.style.minHeight = '38px';
    btn.textContent = rollBtnLabel;
    btn.addEventListener('click', () => {
      if (
        input.value.trim() &&
        options.confirmReroll &&
        !confirm(`「${labelText}」已有結果「${input.value.trim()}」，確定要重新抽籤覆蓋嗎？`)
      ) {
        return;
      }
      if (onRoll(input) === false) return;
      teamDirty = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    row.appendChild(btn);
  }

  wrap.appendChild(label);
  wrap.appendChild(row);
  if (options.hint) {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.style.marginTop = '4px';
    hint.textContent = options.hint;
    wrap.appendChild(hint);
  }
  return wrap;
}

function makeDetails(key, title, openDefault = false, dashedRed = false) {
  const details = document.createElement('details');
  details.className = 'secret-box';
  if (!dashedRed) {
    details.style.borderStyle = 'solid';
    details.style.borderColor = 'var(--soft)';
    details.style.background = 'var(--panel2)';
  }
  details.open = openSecrets.has(key) || openDefault;
  details.addEventListener('toggle', () => {
    if (details.open) openSecrets.add(key);
    else openSecrets.delete(key);
  });

  const summary = document.createElement('summary');
  summary.className = 'lock';
  if (!dashedRed) summary.style.color = 'var(--label)';
  summary.textContent = title;
  details.appendChild(summary);
  return details;
}

function collectLiveData(card) {
  const role = card.dataset.role;
  const skillsRaw = {};
  BASE_SKILL_KEYS.forEach((k) => {
    const inp = card.querySelector(`[data-skill="${k}"]`);
    skillsRaw[k] = inp && inp.value !== '' ? Number(inp.value) : undefined;
  });
  const secretSkills = {};
  ['Uncommon', 'Unlikely', 'Unhealthy'].forEach((cat) => {
    secretSkills[cat] = {
      name: card.querySelector(`[data-secret-skill-name="${cat}"]`)?.value.trim() || '',
      value: card.querySelector(`[data-secret-skill-val="${cat}"]`)?.value || ''
    };
  });
  const mbd = card.querySelector('[data-field="mbd"]')?.value || '';
  const other = state.players.find((x) => x.role !== role && x.role !== 'gm');
  return {
    name: card.querySelector('[data-field="name"]')?.value || '',
    skillsRaw,
    skillMode: card.dataset.skillMode || 'custom',
    service_group: card.querySelector('[data-field="service_group"]')?.value || '',
    hasSgSpec: !!card.querySelector('[data-field="sg_specialty"]')?.value,
    mbd,
    mbdDuplicate: !!(other && normalizeMbd(mbd) && normalizeMbd(mbd) === normalizeMbd(other.mbd)),
    tics: [0, 1].map((i) => card.querySelector(`[data-tic="${i}"]`)?.value.trim() || '').filter(Boolean).join('；'),
    mutant_power: card.querySelector('[data-field="mutant_power"]')?.value || '',
    secret_society: card.querySelector('[data-field="secret_society"]')?.value || '',
    secret_degree: card.querySelector('[data-field="secret_degree"]')?.value || '',
    secretSkills
  };
}

function updateCreationProgress(card) {
  const checklist = card?.querySelector('[data-checklist]');
  if (!checklist) return;
  const status = completenessFromData(collectLiveData(card), false);
  checklist.textContent = '';
  status.items.forEach((item) => {
    const div = document.createElement('div');
    div.className = item.done ? 'done' : item.required ? 'todo' : 'opt';
    div.textContent = `${item.done ? '✓' : '○'} ${item.label}${item.note ? `（${item.note}）` : ''}`;
    checklist.appendChild(div);
  });
  const fill = card.querySelector('[data-progress-fill]');
  if (fill) fill.style.width = `${Math.round((status.doneCount / status.requiredCount) * 100)}%`;
  const title = card.querySelector('.creation-progress h3');
  if (title) {
    title.textContent = status.complete
      ? '創角進度：必填項目已齊，儲存後進入等待開場'
      : `創角進度：必填 ${status.doneCount}/${status.requiredCount}，還缺 ${status.missingLabels.join('、')}`;
  }
}

function renderTeam() {
  const box = document.getElementById('teamBox');
  box.textContent = '';

  state.players.forEach((p) => {
    const isSelf = p.role === myRole;
    const canEdit = isSelf || myRole === 'gm';
    const canSeeSecret = canEdit && !p.secret_redacted;

    const rawSkills = safeJson(p.skills_json, {});
    const skills = {};
    BASE_SKILL_KEYS.forEach((k) => {
      skills[k] = clampBaseSkill(rawSkills[k]);
    });

    const specialties = safeJson(p.specialties_json, []);
    const secretSkills = safeJson(p.secret_skills_json, {});
    const energySpec = Array.isArray(specialties)
      ? specialties.find((s) => s && s.name === 'Energy Weapons')
      : null;
    const energyVal = energySpec ? Number(energySpec.value) : skills.Violence + 4;

    const sgSpecSaved =
      (Array.isArray(specialties) && specialties.find((s) => s && s.type === 'service_group')) ||
      (energySpec && Number(energySpec.value) >= skills.Violence + 8
        ? { name: 'Energy Weapons', parent: 'Violence' }
        : null);
    const commonSpecsSaved = Array.isArray(specialties)
      ? specialties.filter((s) => s && s.type === 'common')
      : [];
    if (Number.isInteger(sgSpecSaved?.commonSlot)) {
      commonSpecsSaved.splice(sgSpecSaved.commonSlot, 0, sgSpecSaved);
    }
    const weaknessesSaved = Array.isArray(specialties)
      ? specialties.filter((s) => s && s.type === 'weakness')
      : [];

    const card = document.createElement('div');
    card.className = `member ${isSelf ? 'self-card' : 'other-card'}`;
    card.dataset.role = p.role;

    const head = document.createElement('div');
    head.className = `member-head ${isSelf ? '' : 'other'}`;

    const roleChip = document.createElement('span');
    roleChip.className = 'role-chip';
    roleChip.textContent = `${labelRole(p.role)}${isSelf ? '（你）' : myRole === 'gm' ? '（主持檢視）' : '（隊友）'}`;

    const nameTitle = document.createElement('span');
    nameTitle.style.fontWeight = '900';
    nameTitle.style.fontSize = '15.5px';
    nameTitle.style.flex = '1';
    nameTitle.style.minWidth = '0';
    nameTitle.style.overflow = 'hidden';
    nameTitle.style.textOverflow = 'ellipsis';
    nameTitle.style.whiteSpace = 'nowrap';
    nameTitle.textContent = String(p.name || '未命名公民');

    const cloneChip = document.createElement('span');
    cloneChip.className = 'role-chip';
    cloneChip.textContent = `複製人第 ${p.clone_no ?? 1} 具`;

    head.appendChild(roleChip);
    head.appendChild(nameTitle);
    head.appendChild(cloneChip);

    const body = document.createElement('div');
    body.className = 'member-body';

    if (isSelf) {
      const progress = document.createElement('div');
      progress.className = 'creation-progress';
      progress.dataset.creationProgress = '1';
      const pTitle = document.createElement('h3');
      pTitle.textContent = '創角進度';
      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.dataset.progressFill = '1';
      track.appendChild(fill);
      const checklist = document.createElement('div');
      checklist.className = 'checklist';
      checklist.dataset.checklist = '1';
      const pHint = document.createElement('div');
      pHint.className = 'hint';
      pHint.textContent =
        '必填項目全部完成並儲存後，進入等待開場；選填不擋開場。固定開局：紅權限、複製人第 1 具、叛國點 1/20、反叛點 25、信用點 100。';
      progress.append(pTitle, track, checklist, pHint);
      body.appendChild(progress);
    }

    const nameWrap = buildFieldInput('角色名稱／代號（必填）', 'name', p.name || '', !canEdit, {
      placeholder: '例如：小明-R-GOX-1'
    });
    const nameHint = document.createElement('div');
    nameHint.className = 'hint';
    nameHint.style.marginTop = '4px';
    nameHint.textContent =
      '格式：名字-R-三碼大寫區碼-編號。R＝紅權限（開局固定）、區碼＝家鄉區（自選三個大寫英文字母）、編號開局為 1。';
    const nameError = document.createElement('div');
    nameError.className = 'field-error';
    nameError.dataset.nameError = '1';
    nameWrap.append(nameHint, nameError);
    body.appendChild(nameWrap);
    const nameInputEl = nameWrap.querySelector('[data-field="name"]');
    const validateName = () => {
      const v = nameInputEl.value.trim();
      nameError.textContent = !v
        ? '代號必填，請依「名字-R-三碼大寫區碼-編號」填寫。'
        : NAME_RE.test(v)
          ? ''
          : '格式不正確：應為「名字-R-三碼大寫區碼-編號」，例如 小明-R-GOX-1。';
    };
    nameInputEl.addEventListener('input', validateName);
    validateName();

    const row1 = document.createElement('div');
    row1.className = 'grid2';

    const sgWrap = buildRollField(
      '服務部門（必填，擲 1d20 抽籤決定）',
      'service_group',
      p.service_group || '',
      !canEdit,
      '擲 1d20',
      (input) => {
        const res = rollServiceGroup();
        input.value = res.display;
        updateSgSpecOptions();
        updateSgDesc();
      },
      '尚未抽籤，請按右側「擲 1d20」',
      {
        inputReadonly: myRole !== 'gm',
        confirmReroll: true,
        hint: '部門決定你的日常職能，也決定部門專長與秘密結社要查哪張表。玩家用抽籤決定，主持可手動修正。'
      }
    );

    const sgDesc = document.createElement('div');
    sgDesc.className = 'hint';
    sgDesc.style.marginTop = '4px';
    const sgInputEl = sgWrap.querySelector('[data-field="service_group"]');
    const updateSgDesc = () => {
      const text = String(sgInputEl?.value || '').trim();
      if (!text) {
        sgDesc.textContent = '尚未抽籤：按右側「擲 1d20」決定服務部門，之後才能選部門專長與抽秘密結社。';
        return;
      }
      const key = extractServiceGroupKey(text);
      const baseDesc = SERVICE_GROUP_DESCS[key] || '';
      if (text.includes('內務安全部臥底') || text.includes('實為 Internal Security 臥底')) {
        sgDesc.textContent = `掩護職能：${baseDesc}（實為內務安全部臥底，部門專長須從內務安全部挑選。）`;
      } else if (text.includes('間諜／破壞目標')) {
        sgDesc.textContent = `職能：${baseDesc}（另負有潛入或破壞其他部門的秘密任務。）`;
      } else {
        sgDesc.textContent = baseDesc ? `職能：${baseDesc}` : '請確認部門名稱是否符合 8 大服務部門。';
      }
    };
    sgInputEl?.addEventListener('input', () => {
      updateSgDesc();
      updateSgSpecOptions();
    });
    updateSgDesc();
    sgWrap.appendChild(sgDesc);
    row1.appendChild(sgWrap);

    const mbdWrap = document.createElement('div');
    const mbdLabelEl = document.createElement('label');
    mbdLabelEl.textContent = '強制額外職責（必填）';
    const mbdSelect = document.createElement('select');
    mbdSelect.dataset.field = 'mbd';
    if (!canEdit) mbdSelect.disabled = true;

    const currentMbd = normalizeMbd(p.mbd);
    const emptyMbdOpt = document.createElement('option');
    emptyMbdOpt.value = '';
    emptyMbdOpt.textContent = '未指派（請選擇）';
    if (!currentMbd) emptyMbdOpt.selected = true;
    mbdSelect.appendChild(emptyMbdOpt);
    MBD_OPTIONS.forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (currentMbd === opt.value) el.selected = true;
      mbdSelect.appendChild(el);
    });
    const mbdDesc = document.createElement('div');
    mbdDesc.className = 'hint';
    mbdDesc.style.marginTop = '4px';
    const mbdWarn = document.createElement('div');
    mbdWarn.className = 'field-error';
    mbdWarn.dataset.mbdWarn = '1';
    const updateMbdDesc = () => {
      const found = MBD_OPTIONS.find((opt) => opt.value === mbdSelect.value);
      mbdDesc.textContent =
        (found ? `職責：${found.desc}` : '尚未指派職責。') +
        ' 規則書中職責由朋友電腦／簡報官指派；本 2PL 房間規則：兩位玩家協調選擇，不要重複。';
      const other = state.players.find((x) => x.role !== p.role && x.role !== 'gm');
      mbdWarn.textContent =
        mbdSelect.value && other && normalizeMbd(other.mbd) === mbdSelect.value
          ? `警告：與${labelRole(other.role)}同為「${mbdLabel(mbdSelect.value)}」，請協調更換，否則不能儲存／開場。`
          : '';
    };
    mbdSelect.addEventListener('change', updateMbdDesc);
    updateMbdDesc();
    mbdWrap.appendChild(mbdLabelEl);
    mbdWrap.appendChild(mbdSelect);
    mbdWrap.appendChild(mbdDesc);
    mbdWrap.appendChild(mbdWarn);
    row1.appendChild(mbdWrap);
    body.appendChild(row1);

    const row2 = document.createElement('div');
    row2.className = 'grid2';

    const woundWrap = document.createElement('div');
    const woundLabel = document.createElement('label');
    woundLabel.textContent = '傷勢狀態（固定開局：完好無傷）';
    const woundSelect = document.createElement('select');
    woundSelect.dataset.field = 'wound';
    if (!canEdit || (isSelf && isCreationMode)) woundSelect.disabled = true;
    WOUNDS.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w;
      opt.textContent = WOUND_LABELS[w] || w;
      if (p.wound === w) opt.selected = true;
      woundSelect.appendChild(opt);
    });
    const woundHint = document.createElement('div');
    woundHint.className = 'hint';
    woundHint.style.marginTop = '4px';
    woundHint.textContent =
      isSelf && isCreationMode
        ? '創角時不用選，開局固定完好無傷；遊玩中受傷後才在工具台變更。'
        : '開局固定完好無傷，遊玩中受傷後才變更。';
    woundWrap.appendChild(woundLabel);
    woundWrap.appendChild(woundSelect);
    woundWrap.appendChild(woundHint);

    const statsWrap = document.createElement('div');
    const statsLabel = document.createElement('label');
    statsLabel.textContent = '叛國點 / 反叛點 / 信用點';
    const statsVal = document.createElement('div');
    statsVal.className = 'mono';
    statsVal.style.padding = '7px 2px';
    statsVal.style.fontWeight = '700';
    statsVal.textContent = `${p.treason ?? 1}/20 ｜ ${p.perversity ?? 25} ｜ ${p.credits ?? 100} 點`;
    statsVal.title = '叛國點開局 1、到 20 被宣告為叛徒；反叛點屬於玩家，可調整擲骰門檻；信用點本房間開局 100';
    statsWrap.appendChild(statsLabel);
    statsWrap.appendChild(statsVal);

    row2.appendChild(woundWrap);
    row2.appendChild(statsWrap);
    body.appendChild(row2);

    const skillWrap = document.createElement('div');
    const skillLabel = document.createElement('label');
    skillLabel.textContent = '基礎技能（點擊帶入擲骰器）';
    const chipsBox = document.createElement('div');
    chipsBox.className = 'skill-chips';

    const addSkillChip = (key, val) => {
      const displayName = labelSkill(key);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skill-chip';
      btn.dataset.skillChip = key;
      btn.append(`${displayName} `);
      const b = document.createElement('b');
      b.textContent = String(val);
      btn.appendChild(b);
      btn.addEventListener('click', () => {
        document.getElementById('diceLabel').value = displayName;
        document.getElementById('diceTarget').value = String(b.textContent);
      });
      chipsBox.appendChild(btn);
    };

    BASE_SKILL_KEYS.forEach((k) => addSkillChip(k, skills[k]));
    addSkillChip('Energy Weapons', energyVal);

    skillWrap.appendChild(skillLabel);
    skillWrap.appendChild(chipsBox);

    if (canEdit) {
      const rawHasAll = BASE_SKILL_KEYS.every((k) => rawSkills[k] !== undefined && rawSkills[k] !== null && rawSkills[k] !== '');
      const rawSum = BASE_SKILL_KEYS.reduce((a, k) => a + (Number(rawSkills[k]) || 0), 0);
      card.dataset.skillMode = rawHasAll && rawSum !== BASE_SKILL_POOL ? 'random' : 'custom';

      const editDetails = makeDetails(`${p.role}:skills`, '基礎技能（必填）：自訂 40 點或隨機擲', isSelf && isCreationMode);
      const skillIntro = document.createElement('div');
      skillIntro.className = 'hint';
      skillIntro.textContent =
        '判定方式：擲 1d20，小於等於技能值成功。技能 4 約 20% 成功、10 約 50%；專長 +4 等於成功率多 20 個百分點。能量武器是所有肅反隊員必備的關鍵專長（暴力 + 4），不佔六個常見專長名額、無補償弱點，也不能選作弱點。';
      editDetails.appendChild(skillIntro);
      const skillDescs = document.createElement('div');
      skillDescs.className = 'skill-descs';
      BASE_SKILL_KEYS.forEach((k) => {
        const item = document.createElement('div');
        const b = document.createElement('b');
        b.textContent = `${labelSkill(k)}：`;
        item.append(b, document.createTextNode(SKILL_DESCS[k]));
        skillDescs.appendChild(item);
      });
      editDetails.appendChild(skillDescs);

      const randSkillRow = document.createElement('div');
      randSkillRow.className = 'row';
      const modeToggle = document.createElement('div');
      modeToggle.className = 'mode-toggle';
      const customModeBtn = document.createElement('button');
      customModeBtn.type = 'button';
      customModeBtn.className = 'btn small';
      customModeBtn.textContent = '自訂配點（合計 40）';
      const randSkillBtn = document.createElement('button');
      randSkillBtn.type = 'button';
      randSkillBtn.className = 'btn small dark';
      randSkillBtn.textContent = '隨機擲六大基礎技能';
      modeToggle.append(customModeBtn, randSkillBtn);
      randSkillRow.appendChild(modeToggle);

      const poolHint = document.createElement('span');
      poolHint.className = 'hint mono grow';
      randSkillRow.appendChild(poolHint);
      editDetails.appendChild(randSkillRow);

      const skillGrid = document.createElement('div');
      skillGrid.style.display = 'grid';
      skillGrid.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
      skillGrid.style.gap = '8px';

      const updatePoolAndChips = () => {
        let sum = 0;
        let violenceVal = skills.Violence;
        const problems = [];
        BASE_SKILL_KEYS.forEach((k) => {
          const inp = skillGrid.querySelector(`[data-skill="${k}"]`);
          const raw = Math.trunc(Number(inp?.value) || 0);
          const val = Math.max(BASE_SKILL_MIN, Math.min(BASE_SKILL_MAX, raw));
          if (k === 'Violence') violenceVal = val;
          sum += raw;
          if (raw > BASE_SKILL_MAX) problems.push(`${labelSkill(k)}上限 ${BASE_SKILL_MAX}（目前 ${raw}）`);
          if (raw < BASE_SKILL_MIN) problems.push(`${labelSkill(k)}下限 ${BASE_SKILL_MIN}（目前 ${raw}）`);
          const chipBold = chipsBox.querySelector(`[data-skill-chip="${k}"] b`);
          if (chipBold) chipBold.textContent = String(raw || val);
        });
        const energyChipBold = chipsBox.querySelector('[data-skill-chip="Energy Weapons"] b');
        if (energyChipBold) energyChipBold.textContent = String(violenceVal + 4);

        const isRandom = card.dataset.skillMode === 'random';
        customModeBtn.setAttribute('aria-pressed', String(!isRandom));
        randSkillBtn.setAttribute('aria-pressed', String(isRandom));
        const remain = BASE_SKILL_POOL - sum;
        poolHint.textContent =
          (isRandom
            ? `隨機模式：合計 ${sum}（不要求 40，每項 ${BASE_SKILL_MIN}–${BASE_SKILL_MAX}）`
            : `自訂合計：${sum}/${BASE_SKILL_POOL}（${remain > 0 ? `還剩 ${remain} 點要分配` : remain < 0 ? `超 ${Math.abs(remain)} 點` : '剛好配滿'}）`) +
          `｜能量武器 = 暴力+4` +
          (problems.length ? `｜${problems.join('；')}` : '');
        poolHint.style.color = problems.length || (!isRandom && remain !== 0) ? 'var(--red-text)' : '';
        poolHint.style.fontWeight = problems.length || (!isRandom && remain !== 0) ? '700' : '';
      };

      BASE_SKILL_KEYS.forEach((k) => {
        const w = document.createElement('div');
        const l = document.createElement('label');
        l.textContent = labelSkill(k);
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = String(BASE_SKILL_MIN);
        inp.max = String(BASE_SKILL_MAX);
        inp.dataset.skill = k;
        inp.value = String(skills[k]);
        inp.addEventListener('input', updatePoolAndChips);
        w.appendChild(l);
        w.appendChild(inp);
        skillGrid.appendChild(w);
      });

      customModeBtn.addEventListener('click', () => {
        card.dataset.skillMode = 'custom';
        updatePoolAndChips();
        teamDirty = true;
        card.dispatchEvent(new Event('input', { bubbles: true }));
      });

      randSkillBtn.addEventListener('click', () => {
        const rolled = rollBaseSkillsRandom();
        card.dataset.skillMode = 'random';
        BASE_SKILL_KEYS.forEach((k) => {
          const inp = skillGrid.querySelector(`[data-skill="${k}"]`);
          if (inp) inp.value = String(rolled[k]);
        });
        updatePoolAndChips();
        teamDirty = true;
        card.dispatchEvent(new Event('input', { bubbles: true }));
      });

      editDetails.appendChild(skillGrid);
      updatePoolAndChips();
      skillWrap.appendChild(editDetails);
    }

    body.appendChild(skillWrap);

    const sgSpecSelect = document.createElement('select');
    sgSpecSelect.dataset.field = 'sg_specialty';
    if (!canEdit) sgSpecSelect.disabled = true;

    function updateSgSpecOptions() {
      const sgInput = card.querySelector('[data-field="service_group"]');
      const sgText = (sgInput ? sgInput.value : p.service_group || '').trim();
      const prevVal = sgSpecSelect.value || (sgSpecSaved ? `${sgSpecSaved.parent}|${sgSpecSaved.name}` : '');
      sgSpecSelect.textContent = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      if (!sgText) {
        placeholder.textContent = '先擲服務部門，才能選部門專長';
        placeholder.selected = true;
        sgSpecSelect.appendChild(placeholder);
        sgSpecSelect.disabled = true;
        return;
      }
      sgSpecSelect.disabled = !canEdit;
      placeholder.textContent = '請選擇部門授權專長（必填）';
      sgSpecSelect.appendChild(placeholder);
      const key =
        sgText.includes('內務安全部臥底') || sgText.includes('實為 Internal Security 臥底')
          ? 'Internal Security'
          : extractServiceGroupKey(sgText);
      const list = SERVICE_GROUP_SPECIALTIES[key] || [];
      let matched = false;
      list.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = `${s.parent}|${s.name}`;
        opt.textContent =
          s.name === 'Energy Weapons'
            ? `${labelSpecialty(s.name)}（強化既有能量武器 +4，上限 18）`
            : `${labelSpecialty(s.name)}（${labelSkill(s.parent)} +4，無弱點）`;
        if (opt.value === prevVal) {
          opt.selected = true;
          matched = true;
        }
        sgSpecSelect.appendChild(opt);
      });
      if (!matched) placeholder.selected = true;
    }

    const specDetails = makeDetails(`${p.role}:specs`, '專長與弱點（部門專長必填；常見專長選填，最多 6 項）', isSelf && isCreationMode);
    const sgSpecWrap = document.createElement('div');
    const sgSpecLabel = document.createElement('label');
    sgSpecLabel.textContent = '服務部門授權專長（必填，只能從所屬部門清單選）';
    const sgSpecHint = document.createElement('div');
    sgSpecHint.className = 'hint';
    sgSpecHint.style.marginTop = '4px';
    sgSpecHint.textContent =
      '二選一效果：新增一項專長（所屬技能 +4、無補償弱點、不佔六個常見專長名額），或選到與已選常見專長同名時強化該專長（再 +4，上限 18）。';
    sgSpecWrap.appendChild(sgSpecLabel);
    sgSpecWrap.appendChild(sgSpecSelect);
    sgSpecWrap.appendChild(sgSpecHint);
    specDetails.appendChild(sgSpecWrap);
    updateSgSpecOptions();

    const specNote = document.createElement('div');
    specNote.className = 'hint';
    specNote.textContent =
      '常見專長選填，最多 6 項、可以選 0 項；同一技能最多 3 項。每選 1 項專長（所屬技能 +4），必須在同一技能配 1 項補償弱點（固定 1，幾乎必失敗）。能量武器不可設為弱點。';
    specDetails.appendChild(specNote);
    const specCounts = document.createElement('div');
    specCounts.className = 'hint mono';
    specCounts.dataset.specCounts = '1';
    specDetails.appendChild(specCounts);

    const specSelects = [];
    for (let i = 0; i < 6; i++) {
      const savedS = commonSpecsSaved[i];
      const savedW = weaknessesSaved[i];
      const pairWrap = document.createElement('div');
      pairWrap.style.display = 'grid';
      pairWrap.style.gap = '4px';
      const sRow = document.createElement('div');
      sRow.className = 'spec-pair';
      sRow.dataset.specPair = String(i);

      const sSel = document.createElement('select');
      sSel.dataset.commonSpec = String(i);
      sSel.setAttribute('aria-label', `常見專長 ${i + 1}`);
      if (!canEdit) sSel.disabled = true;
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = `常見專長 #${i + 1}（未選，選填）`;
      sSel.appendChild(emptyOpt);
      Object.entries(COMMON_SPECIALTIES).forEach(([cat, items]) => {
        const group = document.createElement('optgroup');
        group.label = labelSkill(cat);
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = `${cat}|${item}`;
          opt.textContent = `${labelSpecialty(item)} (+4)`;
          if (savedS && savedS.parent === cat && savedS.name === item) opt.selected = true;
          group.appendChild(opt);
        });
        sSel.appendChild(group);
      });

      const wSel = document.createElement('select');
      wSel.dataset.weakness = String(i);
      wSel.setAttribute('aria-label', `補償弱點 ${i + 1}`);
      if (savedW) wSel.dataset.savedValue = `${savedW.parent}|${savedW.name}`;

      const result = document.createElement('div');
      result.className = 'spec-result';
      result.dataset.specResult = String(i);

      sRow.appendChild(sSel);
      sRow.appendChild(wSel);
      pairWrap.appendChild(sRow);
      pairWrap.appendChild(result);
      specDetails.appendChild(pairWrap);
      specSelects.push({ sSel, wSel, result });
    }

    const refreshSpecPairs = () => {
      const chosenSpecs = new Set(specSelects.map(({ sSel }) => sSel.value).filter(Boolean));
      const counts = {};
      specSelects.forEach(({ sSel }) => {
        if (!sSel.value) return;
        const parent = sSel.value.split('|')[0];
        counts[parent] = (counts[parent] || 0) + 1;
      });
      specCounts.textContent =
        '每技能已選常見專長：' +
        BASE_SKILL_KEYS.map((k) => `${labelSkill(k)} ${counts[k] || 0}/3`).join('｜') +
        (Object.values(counts).some((n) => n > 3) ? '（有技能超過上限 3，儲存會被擋下）' : '');
      specCounts.style.color = Object.values(counts).some((n) => n > 3) ? 'var(--red-text)' : '';

      specSelects.forEach(({ sSel, wSel, result }, i) => {
        const prevW = wSel.value || wSel.dataset.savedValue || '';
        const otherWeaknesses = new Set(
          specSelects.filter((_, j) => j !== i).map(({ wSel: w }) => w.value).filter(Boolean)
        );
        wSel.textContent = '';
        const wEmpty = document.createElement('option');
        wEmpty.value = '';
        if (!sSel.value) {
          wEmpty.textContent = `補償弱點 #${i + 1}（先選左邊專長）`;
          wSel.appendChild(wEmpty);
          wSel.disabled = true;
          result.textContent = '';
          return;
        }
        const [parent, specName] = sSel.value.split('|');
        wEmpty.textContent = `補償弱點 #${i + 1}（必填，同技能）`;
        wSel.appendChild(wEmpty);
        (COMMON_SPECIALTIES[parent] || []).forEach((item) => {
          const val = `${parent}|${item}`;
          if (item === specName || chosenSpecs.has(val) || otherWeaknesses.has(val)) return;
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = `[${labelSkill(parent)}] ${labelSpecialty(item)} (=1)`;
          if (val === prevW) opt.selected = true;
          wSel.appendChild(opt);
        });
        wSel.disabled = !canEdit;
        const skillInp = card.querySelector(`[data-skill="${parent}"]`);
        const skillVal = skillInp ? Number(skillInp.value) || skills[parent] : skills[parent];
        const weakName = wSel.value ? labelSpecialty(wSel.value.split('|')[1]) : '尚未選';
        result.textContent = `結果：${labelSpecialty(specName)} = ${labelSkill(parent)} ${skillVal} + 4 = ${skillVal + 4}｜補償弱點：${weakName} = 1`;
      });
    };
    specSelects.forEach(({ sSel, wSel }) => {
      sSel.addEventListener('change', refreshSpecPairs);
      wSel.addEventListener('change', refreshSpecPairs);
    });
    card.addEventListener('input', (e) => {
      if (e.target?.dataset?.skill) refreshSpecPairs();
    });
    refreshSpecPairs();

    const narrowHint = document.createElement('div');
    narrowHint.className = 'hint';
    narrowHint.textContent =
      '狹窄專長（固定開局不填）：6 大基礎技能各保留 1 個空白槽位（+6，無弱點），遊玩中遇到高度特定的目標／物品／情境時，經主持核准才啟用。';
    specDetails.appendChild(narrowHint);
    body.appendChild(specDetails);

    const ticsWrap = document.createElement('div');
    const ticsLabel = document.createElement('label');
    ticsLabel.textContent = '怪癖（選填，公開可見，建議 1–2 項）';
    ticsWrap.appendChild(ticsLabel);
    const ticParts = String(p.tics || '').split(/[；;]/).map((x) => x.trim()).filter(Boolean);
    const ticsGrid = document.createElement('div');
    ticsGrid.className = 'grid2';
    [0, 1].forEach((i) => {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.dataset.tic = String(i);
      inp.value = ticParts[i] || '';
      inp.placeholder = i === 0 ? '怪癖 1：例如緊張時一直舔嘴唇' : '怪癖 2（可留空）';
      if (!canEdit) inp.readOnly = true;
      ticsGrid.appendChild(inp);
    });
    ticsWrap.appendChild(ticsGrid);
    const ticsHint = document.createElement('div');
    ticsHint.className = 'hint';
    ticsHint.style.marginTop = '4px';
    ticsHint.textContent = '怪癖是明顯好認、通常不直接影響能力的行為習慣，隊友都看得到；演得有趣時主持可能獎勵反叛點。';
    ticsWrap.appendChild(ticsHint);
    body.appendChild(ticsWrap);

    const gearWrap = document.createElement('div');
    const gearLabel = document.createElement('label');
    gearLabel.textContent = '隨機個人裝備（選填，三張表各最多擲一次）';
    const gearInput = document.createElement('input');
    gearInput.type = 'text';
    gearInput.dataset.field = 'public_gear';
    gearInput.value = String(p.public_gear || '');
    if (!canEdit) gearInput.readOnly = true;
    const gearHint = document.createElement('div');
    gearHint.className = 'hint';
    gearHint.style.marginTop = '4px';
    gearHint.textContent =
      '一般裝備＝口袋雜物；爭議裝備＝不叛國但可疑或難取得；違禁品＝紅權限持有違法，處罰從申誡到處決都有。可以都不擲。擲出 20 時在同一張表再擲兩次（系統自動處理）。制式配發在下方另列，不用自己填。';
    gearWrap.appendChild(gearLabel);
    gearWrap.appendChild(gearInput);
    gearWrap.appendChild(gearHint);

    if (canEdit) {
      const gRow = document.createElement('div');
      gRow.className = 'row';
      gRow.style.marginTop = '6px';
      const rolledTables = new Set();
      Object.entries(EQUIPMENT_TABLE_LABELS).forEach(([table, zhLabel]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn small dark';
        btn.textContent = `擲${zhLabel}`;
        btn.addEventListener('click', () => {
          if (rolledTables.has(table)) return;
          rolledTables.add(table);
          btn.disabled = true;
          btn.textContent = `${zhLabel}已擲`;
          const rolled = rollRandomEquipment(table);
          const cur = gearInput.value.trim();
          gearInput.value = cur ? `${cur}、${rolled.join('、')}` : rolled.join('、');
          teamDirty = true;
          gearInput.dispatchEvent(new Event('input', { bubbles: true }));
        });
        gRow.appendChild(btn);
      });
      gearWrap.appendChild(gRow);
    }
    body.appendChild(gearWrap);

    const rulesBox = document.createElement('div');
    rulesBox.style.background = 'var(--panel2)';
    rulesBox.style.border = '1px solid var(--soft)';
    rulesBox.style.borderLeft = '4px solid var(--blue)';
    rulesBox.style.borderRadius = '5px';
    rulesBox.style.padding = '8px 10px';
    rulesBox.style.display = 'grid';
    rulesBox.style.gap = '4px';
    const rulesTitle = document.createElement('div');
    rulesTitle.style.fontSize = '12px';
    rulesTitle.style.fontWeight = '700';
    rulesTitle.style.color = 'var(--label)';
    rulesTitle.textContent = '規則書硬性規定之制式裝備與開局狀態';
    rulesBox.appendChild(rulesTitle);
    STANDARD_GEAR_NOTE.forEach((line) => {
      const item = document.createElement('div');
      item.className = 'hint';
      item.style.lineHeight = '1.5';
      item.textContent = `• ${line}`;
      rulesBox.appendChild(item);
    });
    body.appendChild(rulesBox);

    if (canSeeSecret) {
      const details = makeDetails(
        p.role,
        myRole === 'gm' ? '機密欄位（主持全可見，點擊展開）' : '機密欄位（僅自己可見，點擊展開）',
        false,
        true
      );

      const sRow1 = document.createElement('div');
      sRow1.className = 'grid2';
      const secretIntro = document.createElement('div');
      secretIntro.className = 'hint';
      secretIntro.textContent =
        '機密欄位只有你和主持看得到。持有變異能力或加入秘密結社本身就是叛國，不要在公開頻道自爆。變異與結社都用抽籤決定，不要自由發明；主持可手動修正。';
      details.appendChild(secretIntro);

      sRow1.appendChild(
        buildRollField(
          '變異能力（必填，雙 1d20 抽籤）',
          'mutant_power',
          p.mutant_power || '',
          false,
          '雙 1d20',
          (input) => {
            const mp = rollMutantPower();
            input.value = mp.display;
          },
          '尚未抽籤，請按右側「雙 1d20」',
          {
            inputReadonly: myRole !== 'gm',
            confirmReroll: true,
            hint: '第一次擲決定子表、第二次決定能力。抽到「非變異者」也是合法結果。'
          }
        )
      );
      sRow1.appendChild(
        buildRollField(
          '秘密結社（必填，依服務部門 1d20 抽籤）',
          'secret_society',
          p.secret_society || '',
          false,
          '擲 1d20',
          (input) => {
            const sgInput = card.querySelector('[data-field="service_group"]');
            const sgText = (sgInput ? sgInput.value : p.service_group || '').trim();
            if (!sgText) {
              alert('請先擲服務部門，秘密結社要依所屬部門的專用表抽籤。');
              return false;
            }
            const ss = rollSecretSociety(sgText);
            input.value = ss.display;
            updateSecretSkillHints(ss.display);
            const degInp = card.querySelector('[data-field="secret_degree"]');
            if (degInp && myRole !== 'gm') degInp.value = String(rollSecretDegree().degree);
          },
          '尚未抽籤，請按右側「擲 1d20」',
          {
            inputReadonly: myRole !== 'gm',
            confirmReroll: true,
            hint: '依你的服務部門查專用表抽籤；部門未擲時不能抽。抽結社時會一併擲結社階級。'
          }
        )
      );
      details.appendChild(sRow1);

      const degRow = document.createElement('div');
      degRow.className = 'grid2';
      const degWrap = document.createElement('div');
      const degLabel = document.createElement('label');
      degLabel.textContent = '結社階級（必填，1d20÷4 進位，開局 1–5）';
      const degInner = document.createElement('div');
      degInner.style.display = 'flex';
      degInner.style.gap = '6px';
      const degInput = document.createElement('input');
      degInput.type = 'number';
      degInput.min = '1';
      degInput.max = '20';
      degInput.dataset.field = 'secret_degree';
      degInput.value = String(p.secret_degree || 1);
      if (myRole !== 'gm') degInput.readOnly = true;
      degInput.style.flex = '1';
      const degBtn = document.createElement('button');
      degBtn.type = 'button';
      degBtn.className = 'btn small dark';
      degBtn.style.whiteSpace = 'nowrap';
      degBtn.textContent = '擲 1d20÷4';
      degBtn.addEventListener('click', () => {
        if (card.querySelector('[data-field="secret_society"]')?.value.trim() && !confirm('重新擲結社階級會覆蓋目前階級，確定嗎？')) {
          return;
        }
        degInput.value = String(rollSecretDegree().degree);
        teamDirty = true;
        degInput.dispatchEvent(new Event('input', { bubbles: true }));
      });
      degInner.appendChild(degInput);
      degInner.appendChild(degBtn);
      const degHint = document.createElement('div');
      degHint.className = 'hint';
      degHint.style.marginTop = '4px';
      degHint.textContent = '階級越高，越能透過結社取得情報、受限裝備、人脈或資金。';
      degWrap.appendChild(degLabel);
      degWrap.appendChild(degInner);
      degWrap.appendChild(degHint);
      degRow.appendChild(degWrap);

      const attrWrap = document.createElement('div');
      const attrLabel = document.createElement('label');
      attrLabel.textContent = '隱藏屬性（威能 / 權限網）';
      const attrVal = document.createElement('div');
      attrVal.className = 'hint';
      attrVal.style.paddingTop = '8px';
      attrVal.textContent =
        myRole === 'gm'
          ? `威能 ${p.hidden_power_attr ?? '—'} ／ 權限網 ${p.hidden_access_attr ?? '—'}`
          : '主持人保管，紅權限公民不可得知數值，創角不用填。威能＝變異能力強度，權限網＝在官僚體系辦事順暢程度。';
      attrWrap.appendChild(attrLabel);
      attrWrap.appendChild(attrVal);
      degRow.appendChild(attrWrap);
      details.appendChild(degRow);

      const ssHint = document.createElement('div');
      ssHint.className = 'hint';
      details.appendChild(ssHint);

      const updateSecretSkillHints = (societyName) => {
        const key = extractSocietyKey(societyName);
        const rec = key ? SECRET_SKILLS_BY_SOCIETY[key] : null;
        ssHint.textContent =
          (rec
            ? `結社建議秘密技能（${labelSecretSociety(key)}）：不常見「${labelSecretSkill(rec.Uncommon)}」｜派不上用場「${labelSecretSkill(rec.Unlikely)}」｜有害「${labelSecretSkill(rec.Unhealthy)}」。`
            : '秘密技能三類各選 1 項。') +
          ' 可依結社建議選，也可自創，但主持可否決或改分類；不在一般專長清單上的技能擲 1d20 定值。';
      };
      updateSecretSkillHints(p.secret_society || '');

      ['Uncommon', 'Unlikely', 'Unhealthy'].forEach((cat) => {
        const catZh = SECRET_SKILL_CAT_LABELS[cat];
        const saved = secretSkills[cat] || {};
        const row = document.createElement('div');
        row.className = 'secret-skill-row';

        const nameWrap = document.createElement('div');
        const nl = document.createElement('label');
        nl.textContent = `秘密技能：${catZh}（必填）`;
        const nInp = document.createElement('input');
        nInp.type = 'text';
        nInp.dataset.secretSkillName = cat;
        nInp.value = String(saved.name || '');
        nInp.placeholder = `${SECRET_SKILL_DEFS[cat]}`;
        nameWrap.appendChild(nl);
        nameWrap.appendChild(nInp);

        const vWrap = document.createElement('div');
        const vl = document.createElement('label');
        vl.textContent = '數值';
        const vInp = document.createElement('input');
        vInp.type = 'number';
        vInp.min = '1';
        vInp.max = '20';
        vInp.dataset.secretSkillVal = cat;
        vInp.value = saved.value ? String(saved.value) : '';
        vInp.placeholder = '未擲';
        vWrap.appendChild(vl);
        vWrap.appendChild(vInp);

        const rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'btn small dark';
        rBtn.textContent = '擲 1d20';
        rBtn.addEventListener('click', () => {
          if (vInp.value && !confirm(`「${catZh}」已有數值 ${vInp.value}，確定重新擲 1d20 覆蓋嗎？`)) return;
          vInp.value = String(rollD20());
          teamDirty = true;
          vInp.dispatchEvent(new Event('input', { bubbles: true }));
        });

        row.appendChild(nameWrap);
        row.appendChild(vWrap);
        row.appendChild(rBtn);
        details.appendChild(row);
      });

      body.appendChild(details);

      const actionRow = document.createElement('div');
      actionRow.className = 'row';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn small red';
      saveBtn.textContent = '儲存角卡至資料庫';
      saveBtn.addEventListener('click', () => savePlayer(card, p, false));

      const randomBtn = document.createElement('button');
      randomBtn.type = 'button';
      randomBtn.className = 'btn small dark';
      randomBtn.textContent = '一鍵依規則書隨機建卡';
      randomBtn.addEventListener('click', () => randomizePlayer(p.role));

      actionRow.appendChild(saveBtn);
      actionRow.appendChild(randomBtn);
      body.appendChild(actionRow);

      const actionNote = document.createElement('div');
      actionNote.className = 'hint';
      actionNote.textContent =
        '儲存後：公開欄位（代號、部門、職責、技能、專長、怪癖、裝備）隊友可見；機密欄位（變異、結社、秘密技能）只有自己與主持可見。開場前可再修改並重新儲存。「一鍵依規則書隨機建卡」會整張覆蓋目前角卡，按下後會再確認。';
      body.appendChild(actionNote);

      const dangerZone = document.createElement('div');
      dangerZone.className = 'danger-zone';
      const dzTitle = document.createElement('div');
      dzTitle.className = 'dz-title';
      dzTitle.textContent = '危險區（遊玩中才用，創角時不要按）';
      const cloneBtn = document.createElement('button');
      cloneBtn.type = 'button';
      cloneBtn.className = 'btn small yellow';
      cloneBtn.textContent = '處決並切換下一具複製人';
      cloneBtn.addEventListener('click', () => {
        if (!confirm('確定要處決目前複製人並啟動下一具嗎？叛國點會重設為 1，傷勢恢復完好。此操作會直接寫入資料庫。')) return;
        savePlayer(card, p, true);
      });
      const dzHint = document.createElement('div');
      dzHint.className = 'hint';
      dzHint.textContent = '角色死亡或被處決後才使用；新複製人沿用同一張角卡，不用重新創角。';
      dangerZone.append(dzTitle, cloneBtn, dzHint);
      body.appendChild(dangerZone);
    } else {
      const redacted = document.createElement('div');
      redacted.className = 'secret-box';
      const lock = document.createElement('div');
      lock.className = 'lock';
      lock.textContent = '［已遮蔽］隊友機密結社與變異能力已由後端隔離';
      redacted.appendChild(lock);
      body.appendChild(redacted);
    }

    card.appendChild(head);
    card.appendChild(body);
    box.appendChild(card);
    if (isSelf) updateCreationProgress(card);
  });
}

async function randomizePlayer(role) {
  const ok = confirm('「一鍵依規則書隨機建卡」會整張覆蓋目前角卡（名字、技能、部門、機密欄位等）並寫入資料庫，確定嗎？');
  if (!ok) return;

  const generated = generateRandomTroubleshooter(role);
  const mate = state.players.find((x) => x.role !== role && x.role !== 'gm');
  const taken = normalizeMbd(mate?.mbd);
  if (generated.mbd === taken) {
    const pool = MBD_OPTIONS.filter((o) => o.value !== taken);
    if (pool.length) {
      generated.mbd = pool[Math.floor(Math.random() * pool.length)].value;
    }
  }

  setSync('隨機生成並寫入資料庫...');
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'update_player',
        player: generated
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '寫入失敗');

    await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'add_log',
        channel: 'public',
        kind: 'system',
        sender: '系統公告',
        content: `${generated.name}（${labelRole(role)}）已由複製槽完成隨機建卡並報到。`
      })
    });

    teamDirty = false;
    creationModeOverride = null;
    await fetchState(true);
  } catch (e) {
    setSync(`錯誤：${e.message}`);
    alert(e.message);
  }
}

async function savePlayer(card, orig, nextClone) {
  if (!nextClone) {
    const live = collectLiveData(card);
    if (!NAME_RE.test(String(live.name).trim())) {
      return alert('代號格式不正確：應為「名字-R-三碼大寫區碼-編號」，例如 小明-R-GOX-1。R 是紅權限、區碼是家鄉區、編號開局為 1。');
    }
    const skillProblems = BASE_SKILL_KEYS
      .filter((k) => {
        const v = Number(live.skillsRaw[k]);
        return !Number.isFinite(v) || v < BASE_SKILL_MIN || v > BASE_SKILL_MAX;
      })
      .map((k) => `${labelSkill(k)}須為 ${BASE_SKILL_MIN}–${BASE_SKILL_MAX}（目前 ${live.skillsRaw[k] ?? '未填'}）`);
    if (skillProblems.length) return alert(`基礎技能有誤：${skillProblems.join('；')}。`);
    if (live.skillMode !== 'random') {
      const sum = BASE_SKILL_KEYS.reduce((a, k) => a + Number(live.skillsRaw[k] || 0), 0);
      if (sum !== BASE_SKILL_POOL) {
        return alert(
          `自訂配點合計須為 ${BASE_SKILL_POOL} 點（目前 ${sum} 點，${sum < BASE_SKILL_POOL ? `還剩 ${BASE_SKILL_POOL - sum} 點` : `超 ${sum - BASE_SKILL_POOL} 點`}）。若要用隨機技能，請按「隨機擲六大基礎技能」。`
        );
      }
    }
    if (!String(live.service_group).trim()) return alert('尚未擲服務部門：請按服務部門旁的「擲 1d20」抽籤。');
    if (!live.hasSgSpec) return alert('尚未選部門專長：請從所屬服務部門的授權清單選一項。');
    if (!normalizeMbd(live.mbd)) return alert('尚未指派強制額外職責，請選擇一項。');
    if (live.mbdDuplicate) {
      return alert(`你與隊友同為「${mbdLabel(live.mbd)}」，本 2PL 房間規則兩人職責不要重複，請協調更換後再儲存。`);
    }
    if (!String(live.mutant_power).trim()) return alert('尚未抽變異能力：請在機密欄位按「雙 1d20」抽籤。');
    if (!String(live.secret_society).trim()) return alert('尚未抽秘密結社：請在機密欄位按「擲 1d20」依部門表抽籤。');
    const deg = Number(live.secret_degree);
    if (!Number.isFinite(deg) || deg < 1 || deg > 20) return alert('結社階級有誤：開局擲 1d20÷4 進位，應為 1–5。');
    const ssMissing = ['Uncommon', 'Unlikely', 'Unhealthy']
      .filter((cat) => {
        const entry = live.secretSkills[cat] || {};
        return !String(entry.name).trim() || !(Number(entry.value) >= 1 && Number(entry.value) <= 20);
      })
      .map((cat) => SECRET_SKILL_CAT_LABELS[cat]);
    if (ssMissing.length) {
      return alert(`秘密技能尚未完成：${ssMissing.join('、')}（三類各一項，名稱與數值都要填；數值未擲請按「擲 1d20」）。`);
    }
  }

  const nextSkills = {};
  BASE_SKILL_KEYS.forEach((k) => {
    const inp = card.querySelector(`[data-skill="${k}"]`);
    nextSkills[k] = inp ? clampBaseSkill(inp.value) : clampBaseSkill(safeJson(orig.skills_json, {})[k]);
  });

  const nextSpecs = [{ name: 'Energy Weapons', parent: 'Violence', value: nextSkills.Violence + 4, type: 'vital' }];

  const sgSpecVal = card.querySelector('[data-field="sg_specialty"]')?.value || '';
  if (sgSpecVal) {
    const [parent, name] = sgSpecVal.split('|');
    if (name === 'Energy Weapons') {
      nextSpecs[0].value = Math.min(18, nextSkills.Violence + 8);
    } else if (name) {
      nextSpecs.push({ name, parent, value: (nextSkills[parent] || 6) + 4, type: 'service_group' });
    }
  }

  const countPerSkill = {};
  for (let i = 0; i < 6; i++) {
    const sVal = card.querySelector(`[data-common-spec="${i}"]`)?.value || '';
    const wVal = card.querySelector(`[data-weakness="${i}"]`)?.value || '';
    if (!sVal && !wVal) continue;
    if (sVal && !wVal) {
      return alert(`常見專長 #${i + 1} 必須搭配一項同技能的補償弱點（數值 = 1）。`);
    }
    if (!sVal && wVal) {
      return alert(`補償弱點 #${i + 1} 必須搭配一項同技能的常見專長。`);
    }
    const [sParent, sName] = sVal.split('|');
    const [wParent, wName] = wVal.split('|');
    if (sParent !== wParent) {
      return alert(`常見專長 #${i + 1} 與其補償弱點必須屬於同一項基礎技能（${labelSkill(sParent)}）。`);
    }
    if (sName === wName) {
      return alert(`常見專長 #${i + 1} 與補償弱點不可選同一項。`);
    }
    countPerSkill[sParent] = (countPerSkill[sParent] || 0) + 1;
    if (countPerSkill[sParent] > 3) {
      return alert(`單項基礎技能（${labelSkill(sParent)}）最多只能選 3 項常見專長。`);
    }
    const sgMatch = nextSpecs.find((x) => x.type === 'service_group' && x.parent === sParent && x.name === sName);
    if (sgMatch) {
      sgMatch.value = Math.min(18, (nextSkills[sParent] || 6) + 8);
      sgMatch.commonSlot = nextSpecs.filter((x) => x.type === 'weakness').length;
    } else {
      nextSpecs.push({ name: sName, parent: sParent, value: (nextSkills[sParent] || 6) + 4, type: 'common' });
    }
    nextSpecs.push({ name: wName, parent: wParent, value: 1, type: 'weakness' });
  }

  const nextSecretSkills = {};
  ['Uncommon', 'Unlikely', 'Unhealthy'].forEach((cat) => {
    const name = card.querySelector(`[data-secret-skill-name="${cat}"]`)?.value.trim() || '';
    const rawVal = card.querySelector(`[data-secret-skill-val="${cat}"]`)?.value;
    const value =
      rawVal === '' || rawVal === undefined
        ? safeJson(orig.secret_skills_json, {})[cat]?.value || 1
        : Math.max(1, Math.min(20, Number(rawVal)));
    nextSecretSkills[cat] = { name, value };
  });

  const payload = {
    role: orig.role,
    name: card.querySelector('[data-field="name"]')?.value.trim() || '',
    service_group: card.querySelector('[data-field="service_group"]')?.value.trim() || '',
    mbd: normalizeMbd(card.querySelector('[data-field="mbd"]')?.value || ''),
    clearance: orig.clearance || 'RED',
    clone_no: nextClone ? (orig.clone_no || 1) + 1 : orig.clone_no || 1,
    wound: nextClone ? 'Okay' : card.querySelector('[data-field="wound"]')?.value || 'Okay',
    treason: nextClone ? 1 : orig.treason || 1,
    perversity: orig.perversity ?? 25,
    credits: orig.credits ?? 100,
    skills: nextSkills,
    specialties: nextSpecs,
    public_gear: card.querySelector('[data-field="public_gear"]')?.value ?? orig.public_gear ?? '',
    mutant_power: card.querySelector('[data-field="mutant_power"]')?.value ?? '',
    secret_society: card.querySelector('[data-field="secret_society"]')?.value ?? '',
    secret_degree: Math.max(1, Math.min(20, Number(card.querySelector('[data-field="secret_degree"]')?.value || 1))),
    secret_skills: nextSecretSkills,
    tics: [0, 1].map((i) => card.querySelector(`[data-tic="${i}"]`)?.value.trim() || '').filter(Boolean).join('；')
  };

  if (nextClone && payload.clone_no > 6) {
    alert(
      `注意：你已超過初始的 6 具複製人（目前第 ${payload.clone_no} 具）。依規則書第 25 頁，第 7 具起可能出現基因漂移，或須向技術服務部申請新一批備用複製人。`
    );
  }

  setSync('儲存中...');
  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'update_player',
        player: payload
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '儲存失敗');
    teamDirty = false;
    creationModeOverride = null;
    await fetchState(true);
  } catch (e) {
    setSync(`錯誤：${e.message}`);
    alert(e.message);
  }
}

function renderLogs() {
  const list = document.getElementById('logList');
  const stickBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.innerHTML = state.logs
    .map((l) => {
      const cls = `log-entry t-${escapeHtml(l.kind)} ${l.channel !== 'public' ? 'ch-private' : ''}`;
      const chLabel = l.channel === 'public' ? '公開' : '私訊密報';
      return `
      <div class="${cls}">
        <div class="meta"><b>${escapeHtml(l.sender)}</b><span>[${chLabel}]</span><span>${escapeHtml(l.created_at || '')}</span></div>
        <div>${escapeHtml(l.content).replace(/\n/g, '<br>')}</div>
      </div>
    `;
    })
    .join('');
  if (stickBottom || state.logs.length > lastLogCount) {
    list.scrollTop = list.scrollHeight;
  }
  lastLogCount = state.logs.length;
}

function renderAccusations() {
  const list = document.getElementById('accList');
  list.innerHTML = state.accusations
    .map(
      (a) => `
    <div class="record">
      <b>${escapeHtml(a.accuser)}</b> 指控 <b>${escapeHtml(a.target)}</b>：${escapeHtml(a.reason)}
      ${a.evidence ? `<div class="hint">證據：${escapeHtml(a.evidence)}</div>` : ''}
      <div class="hint">狀態：${escapeHtml(a.verdict)}</div>
    </div>
  `
    )
    .join('');
}

document.getElementById('rollBtn').addEventListener('click', async () => {
  const label = document.getElementById('diceLabel').value || '技能檢定';
  const target = Number(document.getElementById('diceTarget').value || 10);
  const mod = Number(document.getElementById('pervMod').value || 0);
  const finalTarget = target + mod;
  const roll = rollD20();
  const ok = roll <= finalTarget;

  let verdict = ok ? '成功！' : '失敗！';
  if (roll === 1) verdict = '驚人大成功！';
  if (roll === 20) verdict = '災難性反噬！';

  document.getElementById('dieFace').textContent = String(roll);
  document.getElementById('dieVerdict').textContent = verdict;
  document.getElementById('dieDetail').textContent = `${label}｜目標 ${target} (${mod >= 0 ? '+' : ''}${mod}) = ${finalTarget}`;

  const content = `🎲 【${label}】擲出 ${roll}（目標 ${target}${mod ? `${mod >= 0 ? '+' : ''}${mod}=${finalTarget}` : ''}）→ ${verdict}`;

  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'add_log',
        channel: 'public',
        kind: 'dice',
        sender: getCurrentSenderName(),
        content,
        meta: { label, roll, target, mod, finalTarget, verdict }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '記錄擲骰失敗');
    await fetchState(false);
  } catch (e) {
    alert(e.message);
  }
});

document.getElementById('accBtn').addEventListener('click', async () => {
  const target = document.getElementById('accTarget').value.trim();
  const reason = document.getElementById('accReason').value.trim();
  const evidence = document.getElementById('accEvidence').value.trim();
  if (!target || !reason) return alert('請填寫指控對象與罪名');

  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'add_accusation',
        accuser: getCurrentSenderName(),
        target,
        reason,
        evidence
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '提交指控失敗');
    document.getElementById('accTarget').value = '';
    document.getElementById('accReason').value = '';
    document.getElementById('accEvidence').value = '';
    await fetchState(false);
  } catch (e) {
    alert(e.message);
  }
});

document.getElementById('sendOnlyBtn').addEventListener('click', async () => {
  const msg = document.getElementById('msgInput').value.trim();
  if (!msg) return;
  const ch = document.getElementById('channelSelect').value;

  try {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        action: 'add_log',
        channel: ch === 'private' ? myRole || 'public' : 'public',
        kind: 'chat',
        sender: getCurrentSenderName(),
        content: msg
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '傳送失敗');
    document.getElementById('msgInput').value = '';
    await fetchState(false);
  } catch (e) {
    alert(e.message);
  }
});

document.getElementById('sendGmBtn').addEventListener('click', async () => {
  const btn = document.getElementById('sendGmBtn');
  const msg = document.getElementById('msgInput').value.trim();
  if (!msg) return;
  const ch = document.getElementById('channelSelect').value;

  btn.disabled = true;
  btn.textContent = '朋友電腦運算中...';
  try {
    const res = await fetch('/api/gm', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        channel: ch,
        sender: getCurrentSenderName(),
        message: msg
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '人工智慧呼叫失敗');
    document.getElementById('msgInput').value = '';
    await fetchState(false);
  } catch (e) {
    alert(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '送出並呼叫 AI 電腦裁定';
  }
});

document.getElementById('startGameBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('startGameBtn');
  const incomplete = state.players
    .filter((p) => p.role === 'pl1' || p.role === 'pl2')
    .filter((p) => !savedCompleteness(p, p.role !== myRole).complete);
  if (incomplete.length > 0) {
    alert(
      `還不能開場：${incomplete.map((p) => `${labelRole(p.role)}尚缺 ${savedCompleteness(p, p.role !== myRole).missingLabels.join('、')}`).join('；')}。請完成創角並儲存後再開場。`
    );
    updateModeUI();
    return;
  }
  btn.dataset.busy = '1';
  btn.disabled = true;
  btn.textContent = '正在呼叫朋友電腦開場...';

  const summary = state.players
    .map((p) => `${labelRole(p.role)}：${p.name || '未命名'}（${p.service_group || '部門未填'}／${p.mbd || '職責未填'}）`)
    .join('、');

  const openingMsg = `小隊已完成建卡並抵達簡報室 R-07。目前成員：${summary}。請朋友電腦正式開始遊戲，進行歡樂又充滿壓迫感的任務開場簡報、交代本次任務目標，並給出第一個需要兩位玩家同時回應的狀況。`;

  try {
    const res = await fetch('/api/gm', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({
        room_id: ROOM_ID,
        system: SYSTEM,
        channel: 'public',
        sender: getCurrentSenderName(),
        message: openingMsg
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '開場簡報失敗');
    await fetchState(false);
  } catch (e) {
    alert(e.message);
  } finally {
    delete btn.dataset.busy;
    updateModeUI();
  }
});

const teamBoxEl = document.getElementById('teamBox');
const onTeamEdit = (e) => {
  teamDirty = true;
  const card = e.target?.closest?.('.member');
  if (card) updateCreationProgress(card);
};
teamBoxEl?.addEventListener('input', onTeamEdit);
teamBoxEl?.addEventListener('change', onTeamEdit);

document.getElementById('modeToggleBtn')?.addEventListener('click', () => {
  if (teamDirty && !confirm('角卡有未儲存的變更，切換後會消失，確定嗎？')) return;
  teamDirty = false;
  creationModeOverride = isCreationMode ? 'toolbox' : 'creation';
  updateModeUI();
  renderTeam();
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  if (teamDirty && !confirm('你目前有未儲存的角卡變更，確定要立即同步並覆蓋目前輸入嗎？')) {
    return;
  }
  fetchState(true);
});

const ORIENTATION_KEY = 'kantrpg_paranoia_orientation_open_v1';
const orientationGuideEl = document.getElementById('orientationGuide');
if (orientationGuideEl) {
  try {
    const saved = localStorage.getItem(ORIENTATION_KEY);
    if (saved === '0') {
      orientationGuideEl.open = false;
    } else if (saved === '1') {
      orientationGuideEl.open = true;
    }
  } catch {
    // 無痕模式或瀏覽器限制時維持預設展開
  }
  orientationGuideEl.addEventListener('toggle', () => {
    try {
      localStorage.setItem(ORIENTATION_KEY, orientationGuideEl.open ? '1' : '0');
    } catch {
      // 忽略儲存失敗
    }
  });
}

fetchState(true);
pollTimer = setInterval(() => fetchState(false), 5000);