export function createRoomSync({ system, roomId, role, onState, onStatus, intervalMs = 5000 }) {
  let timer = null;
  let stopped = false;

  async function ensureRoom() {
    const res = await fetch('/api/room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room_id: roomId, system })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || '建立房間失敗');
    }
    return res.json();
  }

  async function fetchState() {
    try {
      const url = `/api/state?system=${encodeURIComponent(system)}&room=${encodeURIComponent(roomId)}&role=${encodeURIComponent(role)}`;
      const res = await fetch(url);
      if (res.status === 404) {
        await ensureRoom();
        return fetchState();
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '讀取狀態失敗');
      onState?.(data);
      onStatus?.(`已同步 ${new Date().toLocaleTimeString('zh-Hant', { hour12: false })}`, true);
      return data;
    } catch (err) {
      onStatus?.(`同步錯誤：${err.message}`, false);
      return null;
    }
  }

  async function postState(payload) {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room_id: roomId, system, ...payload })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '寫入狀態失敗');
    return data;
  }

  async function callGm({ message, channel = 'public', sender }) {
    const res = await fetch('/api/gm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room_id: roomId, system, role, channel, sender, message })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'AI GM 呼叫失敗');
    return data;
  }

  function start() {
    stopped = false;
    fetchState();
    timer = setInterval(() => {
      if (!stopped) fetchState();
    }, intervalMs);
  }

  function stop() {
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { start, stop, fetchState, postState, callGm, ensureRoom };
}