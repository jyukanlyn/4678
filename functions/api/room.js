const ROOM_ID_RE = /^[A-Z0-9_-]{2,20}$/;
const ALLOWED_SYSTEMS = new Set(['paranoia']);

function makeToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const id = String(body.room_id || '').toUpperCase().trim();
    const system = String(body.system || 'paranoia').trim();

    if (!id || !ROOM_ID_RE.test(id)) {
      return Response.json(
        { error: '房間代碼僅限 2–20 碼英數字、- 或 _' },
        { status: 400 }
      );
    }

    if (!ALLOWED_SYSTEMS.has(system)) {
      return Response.json(
        { error: `不支援的系統：${system}` },
        { status: 400 }
      );
    }

    const existing = await env.DB.prepare(
      `SELECT room_id FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(id, system).first();

    if (existing) {
      return Response.json(
        { error: '該房間代碼已存在，請使用原本的專屬連結或換一個代碼' },
        { status: 409 }
      );
    }

    const gmToken = makeToken();
    const pl1Token = makeToken();
    const pl2Token = makeToken();

    await env.DB.prepare(
      `INSERT INTO rooms (room_id, system, gm_token)
       VALUES (?, ?, ?)`
    ).bind(id, system, gmToken).run();

    if (system === 'paranoia') {
      await env.DB.prepare(
        `INSERT INTO players (room_id, system, role, player_token, name, mbd, hidden_power_attr, hidden_access_attr)
         VALUES (?, ?, 'pl1', ?, 'Citizen-R-GOX-1', '隊長 (Team Leader)', ?, ?)`
      ).bind(
        id,
        system,
        pl1Token,
        Math.max(8, Math.ceil(Math.random() * 20)),
        Math.ceil(Math.random() * 5)
      ).run();

      await env.DB.prepare(
        `INSERT INTO players (room_id, system, role, player_token, name, mbd, hidden_power_attr, hidden_access_attr)
         VALUES (?, ?, 'pl2', ?, 'Citizen-R-VLK-1', '忠誠官 (Loyalty Officer)', ?, ?)`
      ).bind(
        id,
        system,
        pl2Token,
        Math.max(8, Math.ceil(Math.random() * 20)),
        Math.ceil(Math.random() * 5)
      ).run();
    }

    const makeUrl = (role, token) =>
      `/${system}/?room=${encodeURIComponent(id)}&role=${role}&token=${encodeURIComponent(token)}`;

    return Response.json({
      ok: true,
      room_id: id,
      system,
      urls: {
        pl1: makeUrl('pl1', pl1Token),
        pl2: makeUrl('pl2', pl2Token),
        gm: makeUrl('gm', gmToken)
      }
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
export async function onRequestDelete({ request, env }) {
  try {
    const url = new URL(request.url);
    const id = String(url.searchParams.get('room') || '').toUpperCase().trim();
    const system = String(url.searchParams.get('system') || 'paranoia').trim();
    const token = (request.headers.get('X-Player-Token') || '').trim();

    if (!id || !ROOM_ID_RE.test(id)) {
      return Response.json({ error: '缺少或不合法的房間代碼' }, { status: 400 });
    }
    if (!token) {
      return Response.json({ error: '缺少 GM 驗證權杖' }, { status: 401 });
    }

    const room = await env.DB.prepare(
      `SELECT gm_token FROM rooms WHERE room_id = ? AND system = ?`
    ).bind(id, system).first();

    if (!room) {
      return Response.json({ error: '雲端找不到該房間（可能已刪除）' }, { status: 404 });
    }
    if (room.gm_token !== token) {
      return Response.json({ error: '僅限持有 GM 權杖者可刪除房間' }, { status: 403 });
    }

    await env.DB.batch([
      env.DB.prepare(`DELETE FROM accusations WHERE room_id = ? AND system = ?`).bind(id, system),
      env.DB.prepare(`DELETE FROM logs WHERE room_id = ? AND system = ?`).bind(id, system),
      env.DB.prepare(`DELETE FROM players WHERE room_id = ? AND system = ?`).bind(id, system),
      env.DB.prepare(`DELETE FROM rooms WHERE room_id = ? AND system = ?`).bind(id, system)
    ]);

    return Response.json({ ok: true, deleted: id });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}