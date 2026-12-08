// Authentication module: users, login attempts and sessions live in a local SQLite database
// (data/auth.db on the server). Oracle is used only for meter data.
const fs = require('fs'), path = require('path');
const bcrypt = require('bcryptjs'), Database = require('better-sqlite3'), session = require('express-session');

const dbPath = process.env.AUTH_DB_PATH || path.join(__dirname, 'data', 'auth.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'viewer', active INTEGER NOT NULL DEFAULT 1,
  failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, last_login INTEGER);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS login_log(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, ok INTEGER, at INTEGER, ip TEXT);`);

const MAX_FAILS = 5, LOCK_MS = 15 * 60e3, DUMMY = bcrypt.hashSync('not-a-real-password', 10);

// One-time import of the earlier users.json, if the table is empty
try {
  const legacy = path.join(__dirname, 'users.json');
  if (!db.prepare('SELECT COUNT(*) n FROM users').get().n && fs.existsSync(legacy)) {
    const ins = db.prepare('INSERT OR IGNORE INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?)');
    for (const [u, h] of Object.entries(JSON.parse(fs.readFileSync(legacy, 'utf8')))) ins.run(u, h, 'admin', Date.now());
    console.log('Imported users from users.json');
  }
} catch (e) { console.error('users.json import skipped:', e.message); }

function authenticate(username, password, ip) {
  const u = db.prepare('SELECT * FROM users WHERE username = ?').get((username || '').trim());
  const log = ok => db.prepare('INSERT INTO login_log(username,ok,at,ip) VALUES(?,?,?,?)').run(username || '', ok ? 1 : 0, Date.now(), ip || '');
  if (u && u.locked_until > Date.now()) { log(false); return { ok: false, reason: 'locked' }; }
  const good = bcrypt.compareSync(password || '', u ? u.password_hash : DUMMY);
  if (u && u.active && good) {
    db.prepare('UPDATE users SET failed_attempts=0, locked_until=0, last_login=? WHERE id=?').run(Date.now(), u.id);
    log(true); return { ok: true, user: u.username, role: u.role };
  }
  if (u) {
    const f = u.failed_attempts + 1;
    db.prepare('UPDATE users SET failed_attempts=?, locked_until=? WHERE id=?').run(f >= MAX_FAILS ? 0 : f, f >= MAX_FAILS ? Date.now() + LOCK_MS : 0, u.id);
  }
  log(false); return { ok: false, reason: 'invalid' };
}
const isActive = name => !!db.prepare('SELECT 1 FROM users WHERE username=? AND active=1').get(name || '');

class SQLiteStore extends session.Store {
  get(sid, cb) { try { const r = db.prepare('SELECT sess FROM sessions WHERE sid=? AND expires>?').get(sid, Date.now()); cb(null, r ? JSON.parse(r.sess) : null); } catch (e) { cb(e); } }
  set(sid, sess, cb) { try { const exp = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 8 * 3600e3;
    db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?)').run(sid, JSON.stringify(sess), exp); cb && cb(null); } catch (e) { cb && cb(e); } }
  destroy(sid, cb) { try { db.prepare('DELETE FROM sessions WHERE sid=?').run(sid); cb && cb(null); } catch (e) { cb && cb(e); } }
  touch(sid, sess, cb) { this.set(sid, sess, cb); }
}
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now()), 600e3).unref();

module.exports = { db, authenticate, isActive, SQLiteStore, hash: p => bcrypt.hashSync(p, 10) };
