require('dotenv').config();
const express = require('express');
const session = require('express-session');
const auth = require('./auth');
const oracledb = require('oracledb');
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;

const app = express();
app.set('trust proxy', 1); // running behind nginx
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(session({
  store: new auth.SQLiteStore(),
  secret: process.env.SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600e3, secure: process.env.COOKIE_SECURE === 'true' }
}));

async function query(sql, binds = []) {
  const c = await oracledb.getConnection('pool');
  try { return (await c.execute(sql, binds)).rows; } finally { await c.close(); }
}
const guard = (req, res, next) => req.session.user && auth.isActive(req.session.user) ? next() : (req.path.startsWith('/api') ? res.sendStatus(401) : res.redirect('/login.html'));

app.post('/login', (req, res) => {
  try {
    const r = auth.authenticate(req.body.username, req.body.password, req.ip);
    if (!r.ok) return res.redirect('/login.html?error=' + (r.reason === 'locked' ? 3 : 1));
    req.session.regenerate(err => {            // new session id on every login
      if (err) return res.redirect('/login.html?error=2');
      req.session.user = r.user; req.session.role = r.role;
      req.session.save(() => res.redirect('/'));   // first page after login = dashboard
    });
  } catch (e) { console.error(e); res.redirect('/login.html?error=2'); }
});
app.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/login.html')));

app.get('/api/summary', guard, async (_q, res) => {
  const [r] = await query(`SELECT COUNT(*) TOTAL,
    SUM(CASE WHEN STATUS='INSTALLED' THEN 1 ELSE 0 END) INSTALLED,
    SUM(CASE WHEN STATUS='FAILED' THEN 1 ELSE 0 END) FAILED,
    SUM(CASE WHEN STATUS='PENDING' THEN 1 ELSE 0 END) PENDING FROM METER_REPLACEMENTS`);
  res.json(r);
});
app.get('/api/daily', guard, async (_q, res) => res.json(await query(`
  SELECT TO_CHAR(TRUNC(INSTALL_DATE),'YYYY-MM-DD') DAY,
    SUM(CASE WHEN STATUS='INSTALLED' THEN 1 ELSE 0 END) INSTALLED,
    SUM(CASE WHEN STATUS='FAILED' THEN 1 ELSE 0 END) FAILED
  FROM METER_REPLACEMENTS WHERE INSTALL_DATE >= TRUNC(SYSDATE) - 29
  GROUP BY TRUNC(INSTALL_DATE) ORDER BY 1`)));
app.get('/api/zones', guard, async (_q, res) => res.json(await query(`
  SELECT ZONE, COUNT(*) TOTAL, SUM(CASE WHEN STATUS='INSTALLED' THEN 1 ELSE 0 END) INSTALLED,
    SUM(CASE WHEN STATUS='FAILED' THEN 1 ELSE 0 END) FAILED
  FROM METER_REPLACEMENTS GROUP BY ZONE ORDER BY ZONE`)));

app.get('/', guard, (_q, res) => res.sendFile(__dirname + '/public/dashboard.html'));
app.use(express.static(__dirname + '/public', { index: false }));

oracledb.createPool({ poolAlias: 'pool', user: process.env.ORACLE_USER, password: process.env.ORACLE_PASSWORD,
  connectString: process.env.ORACLE_CONNECT_STRING, poolMax: 5 })
  .then(() => app.listen(process.env.PORT || 3000, () => console.log('Dashboard running on port ' + (process.env.PORT || 3000))))
  .catch(e => { console.error('Oracle connection failed:', e.message); process.exit(1); });
