import { callGemini } from '../_lib/gemini.js';
import { getPromptBuilder } from '../_lib/prompts/_index.js';

const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;
const LOG_LIMIT = 12;
const MEMORY_MAX_CHARS = 1200;
const MAX_MSG_CHARS = 1000;
const COOLDOWN_SECONDS = 3;

const VALID_WOUNDS = new Set([
  'Okay',
  'Snafued',
  'Wounded',
  'Maimed',
  'Down',
  'Killed',
  'Vaporised'
]);

const clampInt = (v, min, max) => {
  const n = Math.trunc(Number(v) || 0);
  return Math.max(min, Math.min(max, n));
};

async function resolveCallerRole(db, room, roomId, system, token) {
  if (!token) return null;
  if (room.gm_token && token === room.gm_token) {
    return 'gm';
  }
  const member = await db.prepare(
    `SELECT role, name FROM players WHERE room_id = ? AND system = ? AND player_token = ?`
  ).bind(roomId, system, token).first();

  return member ? member.role : null;
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Response.json({ error: '無效的 JSON 請求內容' }, { status: 400 });
    }

    const {
      room_id,
      system = 'paranoia',
      message,
      channel = 'public',
      sender
    } = body;

    const id = String(room_id || '').toUpperCase().trim();
    const safeSystem = String(system || 'paranoia').trim();
    const safeMsg = String(message || '').trim().slice(0, MAX_MSG_CHARS);
    const token = (request.headers.get('X-Player-Token') || '').trim();

    if (!id || !ROOM_ID_RE.test(id)) {
      return Response.json({ error: '缺少或不合法的 room_id' }, { status: 400 });
    }
    if (!safeMsg) {
      return Response.json({ error: '缺少 message' }, { status: 400 });
    }
    if (!token) {
      return Response.json({ error: '缺少身分驗證 Token' }, { status: 401 });
    }

    // 1. 確認房間存在並驗證呼叫者身分
    const room = await env.DB.prepare(
      `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(id, safeSystem).first();

    if (!room) {
      return Response.json({ error: '找不到該房間，請先建立房間' }, { status: 404 });
    }

    const callerRole = await resolveCallerRole(env.DB, room, id, safeSystem, token);
    if (!callerRole) {
      return Response.json({ error: '無效的房間身分' }, { status: 403 });
    }

    // 簡易冷卻限制：避免連點造成重複呼叫與覆蓋
    const lastAi = await env.DB.prepare(
      `SELECT (unixepoch('now') - unixepoch(created_at)) AS elapsed
       FROM logs
       WHERE room_id = ? AND system = ? AND kind = 'computer'
       ORDER BY id DESC LIMIT 1`
    ).bind(id, safeSystem).first();

    if (lastAi && typeof lastAi.elapsed === 'number' && lastAi.elapsed < COOLDOWN_SECONDS) {
      return Response.json(
        { error: `朋友電腦正在處理上一個指令，請等 ${COOLDOWN_SECONDS - lastAi.elapsed} 秒後再試` },
        { status: 429 }
      );
    }

    // 2. 載入玩家資料（用以確認發訊者名稱與產生 prompt）
    const { results: players } = await env.DB.prepare(
      `SELECT * FROM players WHERE room_id = ? AND system = ? ORDER BY role ASC`
    ).bind(id, safeSystem).all();

    const callerPlayer = players.find((p) => p.role === callerRole);
    const safeSender = callerRole === 'gm'
      ? String(sender || '朋友電腦（主持）').trim().slice(0, 200)
      : (callerPlayer?.name || callerRole.toUpperCase());

    // 3. 限制玩家只能發送至 public 或自己的私訊頻道
    const targetChannel = callerRole === 'gm'
      ? (channel === 'private' ? 'gm' : String(channel || 'public'))
      : (channel === 'private' || channel === callerRole ? callerRole : 'public');

    // 4. 撈取最近紀錄並反轉為舊到新；先在記憶體加入本次訊息，避免 Gemini 失敗留下重複紀錄
    const { results: dbRecentLogs } = await env.DB.prepare(
      `SELECT * FROM logs
       WHERE room_id = ? AND system = ?
       ORDER BY id DESC LIMIT ?`
    ).bind(id, safeSystem, Math.max(1, LOG_LIMIT - 1)).all();

    dbRecentLogs.reverse();
    const recentLogs = [
      ...dbRecentLogs,
      {
        room_id: id,
        system: safeSystem,
        channel: targetChannel,
        kind: 'chat',
        sender: safeSender,
        content: safeMsg
      }
    ];

    // 5. 透過 _index.js 載入對應系統的提示詞
    const buildPrompt = getPromptBuilder(safeSystem);
    const systemPrompt = buildPrompt({ room, players, recentLogs, callerRole });

    // 6. 呼叫 Gemini API（若失敗會直接進 catch，不會在資料庫留半套訊息）
    const ai = await callGemini({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      systemPrompt,
      contents: [
        {
          role: 'user',
          parts: [{ text: '請處理本回合。' }]
        }
      ]
    });

    // 7. Gemini 成功後，寫入玩家訊息與 AI 回覆
    await env.DB.prepare(
      `INSERT INTO logs (room_id, system, channel, kind, sender, content)
       VALUES (?, ?, ?, 'chat', ?, ?)`
    ).bind(id, safeSystem, targetChannel, safeSender, safeMsg).run();

    if (ai.public_reply) {
      await env.DB.prepare(
        `INSERT INTO logs (room_id, system, channel, kind, sender, content)
         VALUES (?, ?, 'public', 'computer', '朋友電腦 (AI GM)', ?)`
      ).bind(id, safeSystem, String(ai.public_reply)).run();
    }

    if (ai.private_reply) {
      const privateTarget = callerRole === 'gm' ? 'gm' : callerRole;
      await env.DB.prepare(
        `INSERT INTO logs (room_id, system, channel, kind, sender, content)
         VALUES (?, ?, ?, 'computer', '朋友電腦（密訊）', ?)`
      ).bind(id, safeSystem, privateTarget, String(ai.private_reply)).run();
    }

    // 8. 重新讀取最新的 room 與 players，再計算 delta，避免覆蓋等待期間的其他更新
    const freshRoom = await env.DB.prepare(
      `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(id, safeSystem).first() || room;

    const { results: freshPlayers } = await env.DB.prepare(
      `SELECT * FROM players WHERE room_id = ? AND system = ? ORDER BY role ASC`
    ).bind(id, safeSystem).all();

    const nextTension = Math.max(0, Math.min(20, (freshRoom.tension ?? 6) + clampInt(ai.tension_delta, -3, 3)));
    const nextHappy = Math.max(0, Math.min(100, (freshRoom.happiness ?? 80) + clampInt(ai.happiness_delta, -10, 10)));
    const nextMemory = (typeof ai.memory === 'string' && ai.memory.trim())
      ? ai.memory.trim().slice(0, MEMORY_MAX_CHARS)
      : '';

    await env.DB.prepare(
      `UPDATE rooms SET
        broadcast = COALESCE(NULLIF(?, ''), broadcast),
        scene_title = COALESCE(NULLIF(?, ''), scene_title),
        memory = COALESCE(NULLIF(?, ''), memory),
        tension = ?,
        happiness = ?,
        updated_at = datetime('now')
       WHERE room_id = ? AND system = ?`
    ).bind(
      String(ai.broadcast || '').trim(),
      String(ai.scene_title || '').trim(),
      nextMemory,
      nextTension,
      nextHappy,
      id,
      safeSystem
    ).run();

    // 9. 更新玩家數值；叛國點滿 20 自動處決並切換下一具複製人
    const executedPlayers = [];

    if (ai.player_deltas && typeof ai.player_deltas === 'object') {
      for (const p of freshPlayers) {
        const d = ai.player_deltas[p.role];
        if (!d || typeof d !== 'object') continue;

        const tDelta = clampInt(d.treason_delta, -2, 5);
        const pDelta = clampInt(d.perversity_delta, -2, 5);
        const rawTreason = Math.max(0, (p.treason ?? 1) + tDelta);
        const nextPerv = Math.max(0, (p.perversity ?? 25) + pDelta);

        const executed = rawTreason >= 20;
        const nextTreason = executed ? 1 : rawTreason;
        const nextClone = executed ? (p.clone_no ?? 1) + 1 : (p.clone_no ?? 1);
        const validWound = VALID_WOUNDS.has(d.wound) ? d.wound : '';
        const nextWound = executed ? 'Okay' : (validWound || p.wound || 'Okay');

        await env.DB.prepare(
          `UPDATE players SET
            treason = ?, perversity = ?, clone_no = ?, wound = ?,
            updated_at = datetime('now')
           WHERE room_id = ? AND system = ? AND role = ?`
        ).bind(nextTreason, nextPerv, nextClone, nextWound, id, safeSystem, p.role).run();

        if (executed) {
          executedPlayers.push({ role: p.role, name: p.name || p.role, nextClone });
          await env.DB.prepare(
            `INSERT INTO logs (room_id, system, channel, kind, sender, content)
             VALUES (?, ?, 'public', 'system', '系統公告', ?)`
          ).bind(
            id,
            safeSystem,
            `${p.name || p.role} 叛國點累計達 20，已宣告處決！複製人 #${nextClone} 已由輸送管投放，傷勢恢復為 Okay，叛國點重置為 1。`
          ).run();
        }
      }
    }

    return Response.json({ ok: true, ai, executedPlayers });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}