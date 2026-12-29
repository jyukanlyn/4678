export const ROOM_ID_RE = /^[A-Z0-9_-]{2,24}$/;

export function normalizeRoomId(raw) {
  const id = String(raw || '').trim().toUpperCase();
  return ROOM_ID_RE.test(id) ? id : '';
}

export function makeToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readToken(request, url) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return (request.headers.get('X-Room-Token') || url?.searchParams.get('token') || '').trim();
}

export async function authenticateRoom(env, roomId, system, token) {
  if (!roomId || !token) return { ok: false, status: 401, error: '缺少房間驗證權杖' };

  const room = await env.DB.prepare(
    `SELECT * FROM rooms WHERE room_id = ? AND system = ?`
  ).bind(roomId, system).first();

  if (!room) return { ok: false, status: 404, error: '找不到該房間' };

  let role = null;
  if (token === room.pl1_token) role = 'pl1';
  else if (token === room.pl2_token) role = 'pl2';
  else if (token === room.gm_token) role = 'gm';

  if (!role) return { ok: false, status: 403, error: '驗證權杖無效或無權限' };

  return { ok: true, room, role };
}