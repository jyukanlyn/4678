import { callGemini } from '../_lib/gemini.js';
import { getPromptBuilder } from '../_lib/prompts/_index.js';

const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;
const LOG_LIMIT = 12;
const MEMORY_MAX_CHARS = 1200;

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
    const body = await request.json();
    const {
      room_id,
      system = 'paranoia',
      message,
      channel = 'public',
      sender
    } = body;

    const id = String(room_id || '').toUpperCase().trim();
    const safeSystem = String(system || 'paranoia').trim();
    const safeMsg = String(message || '').trim();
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

    // 2. 載入該系統與房間下的所有玩家（用以確認發訊者名稱與產生 prompt）
    const { results: players } = await env.DB.prepare(
      `SELECT * FROM players WHERE room_id = ? AND system = ? ORDER BY role ASC`
    ).bind(id, safeSystem).all();

    const callerPlayer = players.find((p) => p.role === callerRole);
    const safeSender = callerRole === 'gm'
      ? String(sender || 'GM').trim()
      : (callerPlayer?.name || callerRole.toUpperCase());

    // 3. 限制玩家只能發送至 public 或自己的私訊頻道
    const targetChannel = callerRole === 'gm'
      ? (channel === 'private' ? 'gm' : String(channel || 'public'))
      : (channel === 'private' || channel === callerRole ? callerRole : 'public');

    // 先將本次行動寫入 D1 紀錄
    await env.DB.prepare(
      `INSERT INTO logs (room_id, system, channel, kind, sender, content)
       VALUES (?, ?, ?, 'chat', ?, ?)`
    ).bind(id, safeSystem, targetChannel, safeSender, safeMsg).run();

    // 4. 撈取最近 12 筆紀錄並反轉為舊到新（與 paranoia.js 的 LOG_LIMIT 對齊）
    const { results: recentLogs } = await env.DB.prepare(
      `SELECT * FROM logs
       WHERE room_id = ? AND system = ?
       ORDER BY id DESC LIMIT ?`
    ).bind(id, safeSystem, LOG_LIMIT).all();

    recentLogs.reverse();

    // 5. 透過 _index.js 載入對應系統的提示詞（未註冊系統會直接拋錯）
    const buildPrompt = getPromptBuilder(safeSystem);
    const systemPrompt = buildPrompt({ room, players, recentLogs, callerRole });

    // 6. 伺服器端安全呼叫 Gemini API（紀錄已在 prompt 內，contents 僅放一句指令）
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

    // 7. 寫入 AI 公開回覆與私訊回覆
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

    // 8. 更新房間廣播／場景／記憶／緊張度／幸福度（memory 空字串不覆蓋）
    const nextTension = Math.max(0, Math.min(20, (room.tension ?? 6) + clampInt(ai.tension_delta, -3, 3)));
    const nextHappy = Math.max(0, Math.min(100, (room.happiness ?? 80) + clampInt(ai.happiness_delta, -10, 10)));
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
      for (const p of players) {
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