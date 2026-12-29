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
  '制式配發（公物，損毀／遺失須賠償）：無槍管雷射槍身（須至生產後勤處領取槍管）、紅色反光連身服、額外職責裝備、1300型個人數位夥伴通訊機。',
  '個人必備：身分信用卡、一個月即食口糧與核准幸福藥物、100 信用點（規則書第 11 頁摘要載明 1,000 點，第 23 頁裝備章節與範例皆為 100 點）。',
  '開局固定狀態：安全權限為紅、叛國點 1/20（換複製人重設為 1）、反叛點 25、備用複製人 5 具（本尊為第 1 具）。'
];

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
  const text = String(str || '');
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

function safeJson(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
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
    setSync(shouldPauseTeamRender() ? `已同步 ${timeStr}（角卡編輯中，暫停重繪）` : `已同步 ${timeStr}`);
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

  if (forceTeamRender || !shouldPauseTeamRender()) {
    teamDirty = false;
    renderTeam();
  }
  renderLogs();
  renderAccusations();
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

function buildRollField(labelText, field, value, readonly, rollBtnLabel, onRoll, placeholder = '') {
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
  if (readonly) input.readOnly = true;

  row.appendChild(input);

  if (!readonly) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small dark';
    btn.style.whiteSpace = 'nowrap';
    btn.style.minHeight = '38px';
    btn.textContent = rollBtnLabel;
    btn.addEventListener('click', () => {
      onRoll(input);
      teamDirty = true;
    });
    row.appendChild(btn);
  }

  wrap.appendChild(label);
  wrap.appendChild(row);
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
    const energyVal = energySpec ? Number(energySpec.value) : (skills.Violence + 4);

    const sgSpecSaved = Array.isArray(specialties)
      ? specialties.find((s) => s && s.type === 'service_group')
      : null;
    const commonSpecsSaved = Array.isArray(specialties)
      ? specialties.filter((s) => s && s.type === 'common')
      : [];
    const weaknessesSaved = Array.isArray(specialties)
      ? specialties.filter((s) => s && s.type === 'weakness')
      : [];

    const card = document.createElement('div');
    card.className = 'member';

    // 卡片標頭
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

    // 卡片內容
    const body = document.createElement('div');
    body.className = 'member-body';

    body.appendChild(
      buildFieldInput(
        '角色名稱／代號（格式：名字-R-區碼-複製人編號）',
        'name',
        p.name || '',
        !canEdit,
        { placeholder: '例如：小明-R-GOX-1' }
      )
    );

    // 服務部門＋強制額外職責
    const row1 = document.createElement('div');
    row1.className = 'grid2';

    const sgWrap = buildRollField(
      '服務部門（擲 1d20 決定）',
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
      '例如：中央處理單位'
    );

    const sgDesc = document.createElement('div');
    sgDesc.className = 'hint';
    sgDesc.style.marginTop = '4px';
    const sgInputEl = sgWrap.querySelector('[data-field="service_group"]');
    const updateSgDesc = () => {
      const text = String(sgInputEl?.value || '').trim();
      if (!text) {
        sgDesc.textContent = '請輸入服務部門或按右側「擲 1d20」抽籤。';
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
    sgInputEl?.addEventListener('input', updateSgDesc);
    updateSgDesc();
    sgWrap.appendChild(sgDesc);
    row1.appendChild(sgWrap);

    const mbdWrap = document.createElement('div');
    const mbdLabel = document.createElement('label');
    mbdLabel.textContent = '強制額外職責（必選）';
    const mbdSelect = document.createElement('select');
    mbdSelect.dataset.field = 'mbd';
    if (!canEdit) mbdSelect.disabled = true;

    const currentMbd = String(p.mbd || '').trim();
    const matchedMbd = MBD_OPTIONS.find(
      (opt) => currentMbd === opt.value || currentMbd.startsWith(opt.value) || currentMbd === opt.label
    );
    if (!matchedMbd && currentMbd) {
      const legacyOpt = document.createElement('option');
      legacyOpt.value = currentMbd;
      legacyOpt.textContent = currentMbd;
      legacyOpt.selected = true;
      mbdSelect.appendChild(legacyOpt);
    }
    MBD_OPTIONS.forEach((opt) => {
      const el = document.createElement('option');
      el.value = opt.value;
      el.textContent = opt.label;
      if (matchedMbd && matchedMbd.value === opt.value) el.selected = true;
      mbdSelect.appendChild(el);
    });
    const mbdDesc = document.createElement('div');
    mbdDesc.className = 'hint';
    mbdDesc.style.marginTop = '4px';
    const updateMbdDesc = () => {
      const found = MBD_OPTIONS.find((opt) => opt.value === mbdSelect.value);
      mbdDesc.textContent = found ? `職責：${found.desc}` : '請選擇一項小隊強制額外職責。';
    };
    mbdSelect.addEventListener('change', updateMbdDesc);
    updateMbdDesc();
    mbdWrap.appendChild(mbdLabel);
    mbdWrap.appendChild(mbdSelect);
    mbdWrap.appendChild(mbdDesc);
    row1.appendChild(mbdWrap);
    body.appendChild(row1);

    // 傷勢與數值
    const row2 = document.createElement('div');
    row2.className = 'grid2';

    const woundWrap = document.createElement('div');
    const woundLabel = document.createElement('label');
    woundLabel.textContent = '傷勢狀態';
    const woundSelect = document.createElement('select');
    woundSelect.dataset.field = 'wound';
    if (!canEdit) woundSelect.disabled = true;
    WOUNDS.forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w;
      opt.textContent = WOUND_LABELS[w] || w;
      if (p.wound === w) opt.selected = true;
      woundSelect.appendChild(opt);
    });
    woundWrap.appendChild(woundLabel);
    woundWrap.appendChild(woundSelect);

    const statsWrap = document.createElement('div');
    const statsLabel = document.createElement('label');
    statsLabel.textContent = '叛國點 / 反叛點 / 信用點';
    const statsVal = document.createElement('div');
    statsVal.className = 'mono';
    statsVal.style.padding = '7px 2px';
    statsVal.style.fontWeight = '700';
    statsVal.textContent = `${p.treason ?? 1}/20 ｜ ${p.perversity ?? 25} ｜ ${p.credits ?? 100} 點`;
    statsWrap.appendChild(statsLabel);
    statsWrap.appendChild(statsVal);

    row2.appendChild(woundWrap);
    row2.appendChild(statsWrap);
    body.appendChild(row2);

    // 基礎技能標籤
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

    // 基礎技能配點與隨機擲骰
    if (canEdit) {
      const editDetails = makeDetails(`${p.role}:skills`, '基礎技能決定：自訂配點（40點／單項4–10）或隨機（1d20÷2進位，最低4）');
      const randSkillRow = document.createElement('div');
      randSkillRow.className = 'row';
      const randSkillBtn = document.createElement('button');
      randSkillBtn.type = 'button';
      randSkillBtn.className = 'btn small dark';
      randSkillBtn.textContent = '隨機擲六大基礎技能';
      randSkillRow.appendChild(randSkillBtn);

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
        BASE_SKILL_KEYS.forEach((k) => {
          const inp = skillGrid.querySelector(`[data-skill="${k}"]`);
          const raw = Math.trunc(Number(inp?.value) || 0);
          const val = Math.max(BASE_SKILL_MIN, Math.min(BASE_SKILL_MAX, raw));
          if (k === 'Violence') violenceVal = val;
          sum += raw;
          const chipBold = chipsBox.querySelector(`[data-skill-chip="${k}"] b`);
          if (chipBold) chipBold.textContent = String(raw || val);
        });
        const energyChipBold = chipsBox.querySelector('[data-skill-chip="Energy Weapons"] b');
        if (energyChipBold) energyChipBold.textContent = String(violenceVal + 4);

        const remain = BASE_SKILL_POOL - sum;
        poolHint.textContent = `自訂合計：${sum}/${BASE_SKILL_POOL}（${remain >= 0 ? `剩 ${remain}` : `超 ${Math.abs(remain)}`}）｜能量武器 = 暴力+4`;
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

      randSkillBtn.addEventListener('click', () => {
        const rolled = rollBaseSkillsRandom();
        BASE_SKILL_KEYS.forEach((k) => {
          const inp = skillGrid.querySelector(`[data-skill="${k}"]`);
          if (inp) inp.value = String(rolled[k]);
        });
        updatePoolAndChips();
        teamDirty = true;
      });

      editDetails.appendChild(skillGrid);
      updatePoolAndChips();
      skillWrap.appendChild(editDetails);
    }

    body.appendChild(skillWrap);

    // 部門專長 / 常見專長與補償弱點 / 狹窄專長槽位
    const sgSpecSelect = document.createElement('select');
    sgSpecSelect.dataset.field = 'sg_specialty';
    if (!canEdit) sgSpecSelect.disabled = true;

    function updateSgSpecOptions() {
      const sgInput = card.querySelector('[data-field="service_group"]');
      const sgText = sgInput ? sgInput.value : (p.service_group || '');
      const key = sgText.includes('內務安全部臥底') || sgText.includes('實為 Internal Security 臥底')
        ? 'Internal Security'
        : extractServiceGroupKey(sgText);
      const list = SERVICE_GROUP_SPECIALTIES[key] || SERVICE_GROUP_SPECIALTIES['Central Processing Unit'];
      const prevVal = sgSpecSelect.value || (sgSpecSaved ? `${sgSpecSaved.parent}|${sgSpecSaved.name}` : '');
      sgSpecSelect.textContent = '';
      list.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = `${s.parent}|${s.name}`;
        opt.textContent = s.name === 'Energy Weapons'
          ? `${labelSpecialty(s.name)}（強化既有能量武器 +4，上限 18）`
          : `${labelSpecialty(s.name)}（${labelSkill(s.parent)} +4，無弱點）`;
        if (opt.value === prevVal) opt.selected = true;
        sgSpecSelect.appendChild(opt);
      });
    }

    const specDetails = makeDetails(`${p.role}:specs`, '專長與弱點（必填部門專長＋最多 6 常見專長／補償弱點＋6 狹窄槽）');
    const sgSpecWrap = document.createElement('div');
    const sgSpecLabel = document.createElement('label');
    sgSpecLabel.textContent = '服務部門授權專長（必選，+4 無弱點；或強化既有專長上限 18）';
    sgSpecWrap.appendChild(sgSpecLabel);
    sgSpecWrap.appendChild(sgSpecSelect);
    specDetails.appendChild(sgSpecWrap);
    updateSgSpecOptions();

    const specNote = document.createElement('div');
    specNote.className = 'hint';
    specNote.textContent = '常見專長最多 6 項（單技能上限 3 項，= 所屬技能+4）；每選 1 項須在同技能選 1 項補償弱點（固定 1）。能量武器不可設為弱點。';
    specDetails.appendChild(specNote);

    for (let i = 0; i < 6; i++) {
      const savedS = commonSpecsSaved[i];
      const savedW = weaknessesSaved[i];
      const sRow = document.createElement('div');
      sRow.className = 'grid2';
      sRow.dataset.specPair = String(i);

      const sSel = document.createElement('select');
      sSel.dataset.commonSpec = String(i);
      if (!canEdit) sSel.disabled = true;
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = `常見專長 #${i + 1}（未選）`;
      sSel.appendChild(emptyOpt);
      Object.entries(COMMON_SPECIALTIES).forEach(([cat, items]) => {
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = `${cat}|${item}`;
          opt.textContent = `[${labelSkill(cat)}] ${labelSpecialty(item)} (+4)`;
          if (savedS && savedS.parent === cat && savedS.name === item) opt.selected = true;
          sSel.appendChild(opt);
        });
      });

      const wSel = document.createElement('select');
      wSel.dataset.weakness = String(i);
      if (!canEdit) wSel.disabled = true;
      const wEmptyOpt = document.createElement('option');
      wEmptyOpt.value = '';
      wEmptyOpt.textContent = `補償弱點 #${i + 1}（=1）`;
      wSel.appendChild(wEmptyOpt);
      Object.entries(COMMON_SPECIALTIES).forEach(([cat, items]) => {
        items.forEach((item) => {
          const opt = document.createElement('option');
          opt.value = `${cat}|${item}`;
          opt.textContent = `[${labelSkill(cat)}] ${labelSpecialty(item)} (=1)`;
          if (savedW && savedW.parent === cat && savedW.name === item) opt.selected = true;
          wSel.appendChild(opt);
        });
      });

      sRow.appendChild(sSel);
      sRow.appendChild(wSel);
      specDetails.appendChild(sRow);
    }

    const narrowHint = document.createElement('div');
    narrowHint.className = 'hint';
    narrowHint.textContent = '狹窄專長：6 大基礎技能各保留 1 個空白槽位（+6，無弱點），依規則書開局不填，遊玩中經主持核准使用。';
    specDetails.appendChild(narrowHint);
    body.appendChild(specDetails);

    // 怪癖與公開裝備
    body.appendChild(buildFieldInput('怪癖（公開可見，建議 1–2 項）', 'tics', p.tics || '', !canEdit, { placeholder: '例如：緊張時一直舔嘴唇' }));

    const gearWrap = document.createElement('div');
    const gearLabel = document.createElement('label');
    gearLabel.textContent = '公開裝備（可各擲 1d20 抽取個人隨機裝備，擲出 20 再擲兩次）';
    const gearInput = document.createElement('input');
    gearInput.type = 'text';
    gearInput.dataset.field = 'public_gear';
    gearInput.value = String(p.public_gear || '');
    if (!canEdit) gearInput.readOnly = true;
    gearWrap.appendChild(gearLabel);
    gearWrap.appendChild(gearInput);

    if (canEdit) {
      const gRow = document.createElement('div');
      gRow.className = 'row';
      gRow.style.marginTop = '6px';
      Object.entries(EQUIPMENT_TABLE_LABELS).forEach(([table, zhLabel]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn small dark';
        btn.textContent = `擲${zhLabel}`;
        btn.addEventListener('click', () => {
          const rolled = rollRandomEquipment(table);
          const cur = gearInput.value.trim();
          gearInput.value = cur ? `${cur}、${rolled.join('、')}` : rolled.join('、');
          teamDirty = true;
        });
        gRow.appendChild(btn);
      });
      gearWrap.appendChild(gRow);
    }
    body.appendChild(gearWrap);

    // 規則書硬性規定之制式裝備與開局狀態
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

    // 機密欄位
    if (canSeeSecret) {
      const details = makeDetails(
        p.role,
        myRole === 'gm' ? '機密欄位（主持全可見，點擊展開）' : '機密欄位（僅自己可見，點擊展開）',
        false,
        true
      );

      const sRow1 = document.createElement('div');
      sRow1.className = 'grid2';
      sRow1.appendChild(
        buildRollField(
          '變異能力（雙 1d20 抽籤）',
          'mutant_power',
          p.mutant_power || '',
          false,
          '雙 1d20',
          (input) => {
            const mp = rollMutantPower();
            input.value = mp.display;
          },
          '例如：控火術'
        )
      );
      sRow1.appendChild(
        buildRollField(
          '秘密結社（依部門 1d20 抽籤）',
          'secret_society',
          p.secret_society || '',
          false,
          '擲 1d20',
          (input) => {
            const sgInput = card.querySelector('[data-field="service_group"]');
            const ss = rollSecretSociety(sgInput ? sgInput.value : p.service_group);
            input.value = ss.display;
            updateSecretSkillHints(ss.display);
          },
          '例如：自由企業派'
        )
      );
      details.appendChild(sRow1);

      const degRow = document.createElement('div');
      degRow.className = 'grid2';
      const degWrap = document.createElement('div');
      const degLabel = document.createElement('label');
      degLabel.textContent = '結社階級（1d20÷4 進位，開局 1–5）';
      const degInner = document.createElement('div');
      degInner.style.display = 'flex';
      degInner.style.gap = '6px';
      const degInput = document.createElement('input');
      degInput.type = 'number';
      degInput.min = '1';
      degInput.max = '20';
      degInput.dataset.field = 'secret_degree';
      degInput.value = String(p.secret_degree || 1);
      degInput.style.flex = '1';
      const degBtn = document.createElement('button');
      degBtn.type = 'button';
      degBtn.className = 'btn small dark';
      degBtn.style.whiteSpace = 'nowrap';
      degBtn.textContent = '擲 1d20÷4';
      degBtn.addEventListener('click', () => {
        degInput.value = String(rollSecretDegree().degree);
        teamDirty = true;
      });
      degInner.appendChild(degInput);
      degInner.appendChild(degBtn);
      degWrap.appendChild(degLabel);
      degWrap.appendChild(degInner);
      degRow.appendChild(degWrap);

      const attrWrap = document.createElement('div');
      const attrLabel = document.createElement('label');
      attrLabel.textContent = '隱藏屬性（威能 / 權限網）';
      const attrVal = document.createElement('div');
      attrVal.className = 'hint';
      attrVal.style.paddingTop = '8px';
      attrVal.textContent = myRole === 'gm'
        ? `威能 ${p.hidden_power_attr ?? '—'} ／ 權限網 ${p.hidden_access_attr ?? '—'}`
        : '紅權限公民不得得知數值，由伺服器隔離。';
      attrWrap.appendChild(attrLabel);
      attrWrap.appendChild(attrVal);
      degRow.appendChild(attrWrap);
      details.appendChild(degRow);

      // 3 項可編輯秘密技能 + 1d20 按鈕
      const ssHint = document.createElement('div');
      ssHint.className = 'hint';
      details.appendChild(ssHint);

      const updateSecretSkillHints = (societyName) => {
        const key = extractSocietyKey(societyName);
        const rec = key ? SECRET_SKILLS_BY_SOCIETY[key] : null;
        ssHint.textContent = rec
          ? `結社建議秘密技能（${labelSecretSociety(key)}）：罕見「${labelSecretSkill(rec.Uncommon)}」｜冷門「${labelSecretSkill(rec.Unlikely)}」｜危險「${labelSecretSkill(rec.Unhealthy)}」`
          : '秘密技能：罕見、冷門、危險各 1 項，非既有專長者擲 1d20 定值。';
      };
      updateSecretSkillHints(p.secret_society || '');

      ['Uncommon', 'Unlikely', 'Unhealthy'].forEach((cat) => {
        const catZh = SECRET_SKILL_CAT_LABELS[cat];
        const saved = secretSkills[cat] || {};
        const row = document.createElement('div');
        row.style.display = 'grid';
        row.style.gridTemplateColumns = 'minmax(0,1fr) 72px auto';
        row.style.gap = '6px';
        row.style.alignItems = 'end';

        const nameWrap = document.createElement('div');
        const nl = document.createElement('label');
        nl.textContent = `秘密技能：${catZh}`;
        const nInp = document.createElement('input');
        nInp.type = 'text';
        nInp.dataset.secretSkillName = cat;
        nInp.value = String(saved.name || '');
        nInp.placeholder = `${catZh}名稱`;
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
        vInp.value = String(saved.value || 1);
        vWrap.appendChild(vl);
        vWrap.appendChild(vInp);

        const rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'btn small dark';
        rBtn.textContent = '擲 1d20';
        rBtn.addEventListener('click', () => {
          vInp.value = String(rollD20());
          teamDirty = true;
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

      const cloneBtn = document.createElement('button');
      cloneBtn.type = 'button';
      cloneBtn.className = 'btn small yellow';
      cloneBtn.textContent = '處決並切換下一具複製人';
      cloneBtn.addEventListener('click', () => savePlayer(card, p, true));

      actionRow.appendChild(saveBtn);
      actionRow.appendChild(randomBtn);
      actionRow.appendChild(cloneBtn);
      body.appendChild(actionRow);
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
  });
}

async function randomizePlayer(role) {
  const ok = confirm('確定要依規則書重新隨機生成完整角卡並覆蓋資料庫紀錄嗎？');
  if (!ok) return;

  const generated = generateRandomTroubleshooter(role);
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
    await fetchState(true);
  } catch (e) {
    setSync(`錯誤：${e.message}`);
    alert(e.message);
  }
}

async function savePlayer(card, orig, nextClone) {
  const nextSkills = {};
  BASE_SKILL_KEYS.forEach((k) => {
    const inp = card.querySelector(`[data-skill="${k}"]`);
    nextSkills[k] = inp ? clampBaseSkill(inp.value) : clampBaseSkill(safeJson(orig.skills_json, {})[k]);
  });

  const nextSpecs = [
    { name: 'Energy Weapons', parent: 'Violence', value: nextSkills.Violence + 4, type: 'vital' }
  ];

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
    } else {
      nextSpecs.push({ name: sName, parent: sParent, value: (nextSkills[sParent] || 6) + 4, type: 'common' });
    }
    nextSpecs.push({ name: wName, parent: wParent, value: 1, type: 'weakness' });
  }

  const nextSecretSkills = {};
  ['Uncommon', 'Unlikely', 'Unhealthy'].forEach((cat) => {
    const name = card.querySelector(`[data-secret-skill-name="${cat}"]`)?.value.trim() || '';
    const value = Math.max(1, Math.min(20, Number(card.querySelector(`[data-secret-skill-val="${cat}"]`)?.value || 1)));
    nextSecretSkills[cat] = { name, value };
  });

  const payload = {
    role: orig.role,
    name: card.querySelector('[data-field="name"]')?.value.trim() || '',
    service_group: card.querySelector('[data-field="service_group"]')?.value.trim() || '',
    mbd: card.querySelector('[data-field="mbd"]')?.value.trim() || '',
    clearance: orig.clearance || 'RED',
    clone_no: nextClone ? (orig.clone_no || 1) + 1 : (orig.clone_no || 1),
    wound: nextClone ? 'Okay' : (card.querySelector('[data-field="wound"]')?.value || 'Okay'),
    treason: nextClone ? 1 : (orig.treason || 1),
    perversity: orig.perversity ?? 25,
    credits: orig.credits ?? 100,
    skills: nextSkills,
    specialties: nextSpecs,
    public_gear: card.querySelector('[data-field="public_gear"]')?.value ?? orig.public_gear ?? '',
    mutant_power: card.querySelector('[data-field="mutant_power"]')?.value ?? '',
    secret_society: card.querySelector('[data-field="secret_society"]')?.value ?? '',
    secret_degree: Math.max(1, Math.min(20, Number(card.querySelector('[data-field="secret_degree"]')?.value || 1))),
    secret_skills: nextSecretSkills,
    tics: card.querySelector('[data-field="tics"]')?.value.trim() || ''
  };

  if (nextClone && payload.clone_no > 6) {
    alert(`注意：你已超過初始的 6 具複製人（目前第 ${payload.clone_no} 具）。依規則書第 25 頁，第 7 具起可能出現基因漂移，或須向技術服務部申請新一批備用複製人。`);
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
    await fetchState(true);
  } catch (e) {
    setSync(`錯誤：${e.message}`);
    alert(e.message);
  }
}

function renderLogs() {
  const list = document.getElementById('logList');
  const stickBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.innerHTML = state.logs.map((l) => {
    const cls = `log-entry t-${escapeHtml(l.kind)} ${l.channel !== 'public' ? 'ch-private' : ''}`;
    const chLabel = l.channel === 'public' ? '公開' : '私訊密報';
    return `
      <div class="${cls}">
        <div class="meta"><b>${escapeHtml(l.sender)}</b><span>[${chLabel}]</span><span>${escapeHtml(l.created_at || '')}</span></div>
        <div>${escapeHtml(l.content).replace(/\n/g, '<br>')}</div>
      </div>
    `;
  }).join('');
  if (stickBottom || state.logs.length > lastLogCount) {
    list.scrollTop = list.scrollHeight;
  }
  lastLogCount = state.logs.length;
}

function renderAccusations() {
  const list = document.getElementById('accList');
  list.innerHTML = state.accusations.map((a) => `
    <div class="record">
      <b>${escapeHtml(a.accuser)}</b> 指控 <b>${escapeHtml(a.target)}</b>：${escapeHtml(a.reason)}
      ${a.evidence ? `<div class="hint">證據：${escapeHtml(a.evidence)}</div>` : ''}
      <div class="hint">狀態：${escapeHtml(a.verdict)}</div>
    </div>
  `).join('');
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
        channel: ch === 'private' ? (myRole || 'public') : 'public',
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
    btn.textContent = '送出並呼叫朋友電腦裁定';
  }
});

document.getElementById('startGameBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('startGameBtn');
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
    btn.disabled = false;
    btn.textContent = '建卡完成，請朋友電腦開始任務簡報';
  }
});

const teamBoxEl = document.getElementById('teamBox');
teamBoxEl?.addEventListener('input', () => {
  teamDirty = true;
});
teamBoxEl?.addEventListener('change', () => {
  teamDirty = true;
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  if (teamDirty && !confirm('你目前有未儲存的角卡變更，確定要立即同步並覆蓋目前輸入嗎？')) {
    return;
  }
  fetchState(true);
});

// 記憶「朋友電腦報到須知」展開／收合狀態（預設展開）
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