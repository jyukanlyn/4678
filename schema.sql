CREATE TABLE IF NOT EXISTS rooms (
  room_id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'paranoia',
  gm_token TEXT NOT NULL,
  scene_title TEXT DEFAULT 'R-07 簡報室',
  scene_index INTEGER DEFAULT 0,
  tension INTEGER DEFAULT 6,
  happiness INTEGER DEFAULT 80,
  broadcast TEXT DEFAULT '早安，忠誠的公民！快樂是強制性的。',
  objectives_json TEXT DEFAULT '["抵達 R-07 簡報室","聽取朋友電腦指示","存活並找出叛徒"]',
  memory TEXT DEFAULT '',
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (room_id, system)
);

CREATE TABLE IF NOT EXISTS players (
  room_id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'paranoia',
  role TEXT NOT NULL, -- 'pl1' | 'pl2'
  player_token TEXT NOT NULL,
  name TEXT DEFAULT '',
  service_group TEXT DEFAULT '',
  mbd TEXT DEFAULT '',
  clearance TEXT DEFAULT 'RED',
  clone_no INTEGER DEFAULT 1,
  wound TEXT DEFAULT 'Okay',
  treason INTEGER DEFAULT 1,
  perversity INTEGER DEFAULT 25,
  credits INTEGER DEFAULT 100,
  skills_json TEXT DEFAULT '{}',
  specialties_json TEXT DEFAULT '[]',
  public_gear TEXT DEFAULT '紅色反光連身服、無槍管雷射槍身、ME 身分卡、PDC',
  -- 以下為機密欄位，後端會依 viewer_role 過濾，不回傳給另一位玩家
  mutant_power TEXT DEFAULT '',
  secret_society TEXT DEFAULT '',
  secret_degree INTEGER DEFAULT 1,
  secret_skills_json TEXT DEFAULT '{}',
  tics TEXT DEFAULT '',
  hidden_power_attr INTEGER DEFAULT 10,
  hidden_access_attr INTEGER DEFAULT 3,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (room_id, system, role)
);

CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'paranoia',
  channel TEXT NOT NULL DEFAULT 'public', -- 'public' | 'pl1' | 'pl2' | 'gm'
  kind TEXT NOT NULL DEFAULT 'chat',        -- 'computer' | 'chat' | 'dice' | 'accuse' | 'system'
  sender TEXT NOT NULL,
  content TEXT NOT NULL,
  meta_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accusations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'paranoia',
  accuser TEXT NOT NULL,
  target TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence TEXT DEFAULT '',
  verdict TEXT DEFAULT '待朋友電腦裁定',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_players_token ON players (room_id, system, player_token);
CREATE INDEX IF NOT EXISTS idx_logs_room ON logs (room_id, system, id);
CREATE INDEX IF NOT EXISTS idx_accuse_room ON accusations (room_id, system, id);