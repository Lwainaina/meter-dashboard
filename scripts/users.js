// Manage dashboard users.  Usage: node scripts/users.js <command> [username] [role]
//   add <user> [admin|viewer]   passwd <user>   list   disable <user>   enable <user>   unlock <user>   delete <user>
const readline = require('readline');
const { db, hash } = require('../auth');
const [cmd, rawUser, role = 'viewer'] = process.argv.slice(2);
const user = (rawUser || '').trim();
const ask = q => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl._writeToOutput = s => { if (s.includes(q)) rl.output.write(s); };
  rl.question(q, a => { rl.close(); console.log(); res(a); });
});
const need = () => { if (!user) { console.error('Username required.'); process.exit(1); } };
const found = r => { if (!r.changes) { console.error('No such user: ' + user); process.exit(1); } console.log('Done.'); };
(async () => {
  if (cmd === 'add' || cmd === 'passwd') {
    need(); const pw = await ask('Password for ' + user + ' (min 8 characters): ');
    if (pw.length < 8) { console.error('Password too short.'); process.exit(1); }
    if (cmd === 'add') {
      if (!['admin', 'viewer'].includes(role)) { console.error('Role must be admin or viewer.'); process.exit(1); }
      db.prepare('INSERT INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?) ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash, active=1, failed_attempts=0, locked_until=0')
        .run(user, hash(pw), role, Date.now()); console.log('Saved ' + user + ' (' + role + ').');
    } else found(db.prepare('UPDATE users SET password_hash=?, failed_attempts=0, locked_until=0 WHERE username=?').run(hash(pw), user));
  } else if (cmd === 'list') {
    console.table(db.prepare("SELECT username, role, CASE active WHEN 1 THEN 'yes' ELSE 'no' END active, CASE WHEN locked_until>? THEN 'LOCKED' ELSE '' END locked, datetime(last_login/1000,'unixepoch') last_login FROM users ORDER BY username").all(Date.now()));
  } else if (['disable', 'enable', 'unlock', 'delete'].includes(cmd)) {
    need();
    const sql = { disable: 'UPDATE users SET active=0 WHERE username=?', enable: 'UPDATE users SET active=1 WHERE username=?',
      unlock: 'UPDATE users SET failed_attempts=0, locked_until=0 WHERE username=?', delete: 'DELETE FROM users WHERE username=?' }[cmd];
    found(db.prepare(sql).run(user));
  } else { console.log('Commands: add <user> [admin|viewer] | passwd <user> | list | disable <user> | enable <user> | unlock <user> | delete <user>'); }
})();
