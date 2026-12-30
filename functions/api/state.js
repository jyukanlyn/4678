const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;
const ALLOWED_LOG_KINDS = new Set(['chat', 'dice']);
const MAX_CONTENT_CHARS = 2000;
const MAX_SHORT_CHARS = 200;

function isValidRoomId(id) {
  return ROOM_ID_RE.test(id);
}

function clampText(v, max) {
  return String(v ?? '').trim().slice(0, max);
}

function stripSecretsForOther(player, viewerRole) {
  if (viewerRole === 'gm' || player.role === viewerRole) {
    const out = { ...player };
    delete out.player_token;
    if (viewerRole !== 'gm') {
      delete out.hidden_power_attr;
      delete out.hidden_access_attr;
    }
    return out;
  }
  return {
    room_id: player.room_id,
    system: player.system,
    role: player.role,
    name: player.name,
    service_group: player.service_group,
    mbd: player.mbd,
    clearance: player.clearance,
    clone_no: player.clone_no,
    wound: player.wound,
    treason: player.treason,
    perversity: player.perversity,
    credits: player.credits,
    skills_json: player.skills_json,
    specialties_json: player.specialties_json,
    public_gear: player.public_gear,
    tics: player.tics,
    secret_redacted: true
  };
}

function sanitizeRoom(room, viewerRole) {
  const safe = { ...room };
  delete safe.gm_token;
  if (viewerRole !== 'gm') {
    delete safe.tension;
    delete safe.memory;
  }
  return safe;
}

async function resolveCallerRole(db, room, roomId, system, token) {
  if (!token) return null;
  if (room.gm_token && token === room.gm_token) {
    return 'gm';
  }
  const member = await db.prepare(
    `SELECT role FROM players WHERE room_id = ? AND system = ? AND player_token = ?`
  ).bind(roomId, system, token).first();

  return member ? member.role : null;
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const roomId = (url.searchParams.get('room') || '').toUpperCase().trim();
    const system = (url.searchParams.get('system') || 'paranoia').trim();
    const token = (request.headers.get('X-Player-Token') || '').trim();

    if (!roomId || !isValidRoomId(roomId)) {
      return Response.json({ error: '缺少或不合法的 room 參數' }, { status: 400 });
    }

    const room = await env.DB.prepare(
      `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(roomId, system).first();

    if (!room) {
      return Response.json({ error: '找不到該房間，請先建立房間' }, { status: 404 });
    }

    if (!token) {
      return Response.json({ error: '缺少身分驗證 Token' }, { status: 401 });
    }

    const viewerRole = await resolveCallerRole(env.DB, room, roomId, system, token);
    if (!viewerRole) {
      return Response.json({ error: '無效的房間身分' }, { status: 403 });
    }

    const { results: rawPlayers } = await env.DB.prepare(
      `SELECT * FROM players WHERE room_id = ? AND system = ? ORDER BY role ASC`
    ).bind(roomId, system).all();

    // 先取最新 200 筆，再排回舊到新
    const logQuery = viewerRole === 'gm'
      ? env.DB.prepare(
          `SELECT * FROM (
             SELECT * FROM logs
             WHERE room_id = ? AND system = ?
             ORDER BY id DESC LIMIT 200
           ) ORDER BY id ASC`
        ).bind(roomId, system)
      : env.DB.prepare(
          `SELECT * FROM (
             SELECT * FROM logs
             WHERE room_id = ? AND system = ?
               AND (channel = 'public' OR channel = ?)
             ORDER BY id DESC LIMIT 200
           ) ORDER BY id ASC`
        ).bind(roomId, system, viewerRole);

    const { results: logs } = await logQuery.all();

    const { results: accusations } = await env.DB.prepare(
      `SELECT * FROM accusations WHERE room_id = ? AND system = ? ORDER BY id DESC LIMIT 50`
    ).bind(roomId, system).all();

    return Response.json({
      room: sanitizeRoom(room, viewerRole),
      viewer_role: viewerRole,
      players: rawPlayers.map((p) => stripSecretsForOther(p, viewerRole)),
      logs,
      accusations
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Response.json({ error: '無效的 JSON 請求內容' }, { status: 400 });
    }

    const { room_id, system = 'paranoia', action } = body;
    const id = String(room_id || '').toUpperCase().trim();
    const safeSystem = String(system || 'paranoia').trim();
    const token = (request.headers.get('X-Player-Token') || '').trim();

    if (!id || !isValidRoomId(id)) {
      return Response.json({ error: '缺少或不合法的 room_id' }, { status: 400 });
    }

    const room = await env.DB.prepare(
      `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(id, safeSystem).first();

    if (!room) {
      return Response.json({ error: '找不到該房間' }, { status: 404 });
    }

    if (!token) {
      return Response.json({ error: '缺少身分驗證 Token' }, { status: 401 });
    }

    const callerRole = await resolveCallerRole(env.DB, room, id, safeSystem, token);
    if (!callerRole) {
      return Response.json({ error: '無效的房間身分' }, { status: 403 });
    }

    if (action === 'update_player') {
      const p = body.player || {};
      const targetRole = callerRole === 'gm' ? p.role : callerRole;

      if (!targetRole || (callerRole !== 'gm' && p.role && p.role !== callerRole)) {
        return Response.json({ error: '無權修改其他角色資料' }, { status: 403 });
      }

      const cur = await env.DB.prepare(
        `SELECT treason, perversity, credits, clone_no, clearance FROM players
         WHERE room_id = ? AND system = ? AND role = ?`
      ).bind(id, safeSystem, targetRole).first();

      if (!cur) {
        return Response.json({ error: '找不到角色' }, { status: 404 });
      }

      let nextClone = p.clone_no ?? cur.clone_no ?? 1;
      let nextTreason = p.treason ?? cur.treason ?? 1;
      let nextPerv = p.perversity ?? cur.perversity ?? 25;
      let nextCredits = p.credits ?? cur.credits ?? 100;
      let nextClearance = p.clearance || cur.clearance || 'RED';

      // 非 GM 不可透過儲存角卡覆蓋 AI 調整後的數值，僅允許切換至下一具複製人
      if (callerRole !== 'gm') {
        const switching = Number(p.clone_no) === Number(cur.clone_no) + 1;
        nextClone = switching ? Number(cur.clone_no) + 1 : Number(cur.clone_no);
        nextTreason = switching ? 1 : Number(cur.treason);
        nextPerv = cur.perversity;
        nextCredits = cur.credits;
        nextClearance = cur.clearance;
      }

      await env.DB.prepare(
        `UPDATE players SET
          name = ?, service_group = ?, mbd = ?, clearance = ?,
          clone_no = ?, wound = ?, treason = ?, perversity = ?, credits = ?,
          skills_json = ?, specialties_json = ?, public_gear = ?,
          mutant_power = ?, secret_society = ?, secret_degree = ?, secret_skills_json = ?, tics = ?,
          updated_at = datetime('now')
         WHERE room_id = ? AND system = ? AND role = ?`
      ).bind(
        clampText(p.name, MAX_SHORT_CHARS),
        clampText(p.service_group, MAX_SHORT_CHARS),
        clampText(p.mbd, MAX_SHORT_CHARS),
        nextClearance,
        nextClone,
        clampText(p.wound || 'Okay', 40),
        nextTreason,
        nextPerv,
        nextCredits,
        JSON.stringify(p.skills || {}),
        JSON.stringify(Array.isArray(p.specialties) ? p.specialties : []),
        clampText(p.public_gear, MAX_CONTENT_CHARS),
        clampText(p.mutant_power, MAX_SHORT_CHARS),
        clampText(p.secret_society, MAX_SHORT_CHARS),
        Math.max(1, Math.min(20, Math.trunc(Number(p.secret_degree) || 1))),
        JSON.stringify(p.secret_skills || {}),
        clampText(p.tics, 500),
        id,
        safeSystem,
        targetRole
      ).run();

      return Response.json({ ok: true });
    }

    if (action === 'add_log') {
      const { channel = 'public', kind = 'chat', sender, content, meta = {} } = body;
      const safeContent = clampText(content, MAX_CONTENT_CHARS);
      if (!safeContent) {
        return Response.json({ error: '訊息內容不可為空' }, { status: 400 });
      }

      let safeSender;
      let safeKind;
      let allowedChannel;

      if (callerRole === 'gm') {
        safeSender = clampText(sender || '朋友電腦（主持）', MAX_SHORT_CHARS);
        safeKind = clampText(kind || 'chat', 40);
        allowedChannel = clampText(channel || 'public', 40);
      } else {
        const callerPlayer = await env.DB.prepare(
          `SELECT name FROM players WHERE room_id = ? AND system = ? AND role = ?`
        ).bind(id, safeSystem, callerRole).first();
        safeSender = callerPlayer?.name || callerRole.toUpperCase();
        safeKind = ALLOWED_LOG_KINDS.has(kind) ? kind : 'chat';
        allowedChannel = channel === callerRole ? callerRole : 'public';
      }

      await env.DB.prepare(
        `INSERT INTO logs (room_id, system, channel, kind, sender, content, meta_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, safeSystem, allowedChannel, safeKind, safeSender, safeContent, JSON.stringify(meta || {})).run();

      return Response.json({ ok: true });
    }

    if (action === 'add_accusation') {
      const { accuser, target, reason, evidence = '' } = body;
      const safeTarget = clampText(target, MAX_SHORT_CHARS);
      const safeReason = clampText(reason, 500);
      const safeEvidence = clampText(evidence, 1000);

      if (!safeTarget || !safeReason) {
        return Response.json({ error: '請填寫指控對象與罪名' }, { status: 400 });
      }

      let safeAccuser;
      if (callerRole === 'gm') {
        safeAccuser = clampText(accuser || '朋友電腦（主持）', MAX_SHORT_CHARS);
      } else {
        const callerPlayer = await env.DB.prepare(
          `SELECT name FROM players WHERE room_id = ? AND system = ? AND role = ?`
        ).bind(id, safeSystem, callerRole).first();
        safeAccuser = callerPlayer?.name || callerRole.toUpperCase();
      }

      await env.DB.prepare(
        `INSERT INTO accusations (room_id, system, accuser, target, reason, evidence)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(id, safeSystem, safeAccuser, safeTarget, safeReason, safeEvidence).run();

      return Response.json({ ok: true });
    }

    return Response.json({ error: '未知的 action' }, { status: 400 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}