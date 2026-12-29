const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;

function isValidRoomId(id) {
  return ROOM_ID_RE.test(id);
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

  const logQuery = viewerRole === 'gm'
    ? env.DB.prepare(
        `SELECT * FROM logs
         WHERE room_id = ? AND system = ?
         ORDER BY id ASC LIMIT 200`
      ).bind(roomId, system)
    : env.DB.prepare(
        `SELECT * FROM logs
         WHERE room_id = ? AND system = ?
           AND (channel = 'public' OR channel = ?)
         ORDER BY id ASC LIMIT 200`
      ).bind(roomId, system, viewerRole);

  const { results: logs } = await logQuery.all();

  const { results: accusations } = await env.DB.prepare(
    `SELECT * FROM accusations WHERE room_id = ? AND system = ? ORDER BY id DESC LIMIT 50`
  ).bind(roomId, system).all();

  return Response.json({
    room: sanitizeRoom(room, viewerRole),
    viewer_role: viewerRole,
    players: rawPlayers.map(p => stripSecretsForOther(p, viewerRole)),
    logs,
    accusations
  });
}

export async function onRequestPost({ request, env }) {
  const body = await request.json();
  const { room_id, system = 'paranoia', action } = body;
  const id = (room_id || '').toUpperCase().trim();
  const token = (request.headers.get('X-Player-Token') || '').trim();

  if (!id || !isValidRoomId(id)) {
    return Response.json({ error: '缺少或不合法的 room_id' }, { status: 400 });
  }

  const room = await env.DB.prepare(
    `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
  ).bind(id, system).first();

  if (!room) {
    return Response.json({ error: '找不到該房間' }, { status: 404 });
  }

  if (!token) {
    return Response.json({ error: '缺少身分驗證 Token' }, { status: 401 });
  }

  const callerRole = await resolveCallerRole(env.DB, room, id, system, token);
  if (!callerRole) {
    return Response.json({ error: '無效的房間身分' }, { status: 403 });
  }

  if (action === 'update_player') {
    const p = body.player || {};
    const targetRole = callerRole === 'gm' ? p.role : callerRole;

    if (!targetRole || (callerRole !== 'gm' && p.role && p.role !== callerRole)) {
      return Response.json({ error: '無權修改其他角色資料' }, { status: 403 });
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
      p.name || '', p.service_group || '', p.mbd || '', p.clearance || 'RED',
      p.clone_no ?? 1, p.wound || 'Okay', p.treason ?? 1, p.perversity ?? 25, p.credits ?? 100,
      JSON.stringify(p.skills || {}), JSON.stringify(p.specialties || []), p.public_gear || '',
      p.mutant_power || '', p.secret_society || '', p.secret_degree || 1,
      JSON.stringify(p.secret_skills || {}), p.tics || '',
      id, system, targetRole
    ).run();
    return Response.json({ ok: true });
  }

  if (action === 'add_log') {
    const { channel = 'public', kind = 'chat', sender, content, meta = {} } = body;
    const allowedChannel = callerRole === 'gm'
      ? channel
      : (channel === callerRole ? callerRole : 'public');

    await env.DB.prepare(
      `INSERT INTO logs (room_id, system, channel, kind, sender, content, meta_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, system, allowedChannel, kind, sender, content, JSON.stringify(meta)).run();
    return Response.json({ ok: true });
  }

  if (action === 'add_accusation') {
    const { accuser, target, reason, evidence = '' } = body;
    await env.DB.prepare(
      `INSERT INTO accusations (room_id, system, accuser, target, reason, evidence)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(id, system, accuser, target, reason, evidence).run();
    return Response.json({ ok: true });
  }

  return Response.json({ error: '未知的 action' }, { status: 400 });
}