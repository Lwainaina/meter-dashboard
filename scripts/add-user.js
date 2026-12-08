// Usage: node scripts/add-user.js <username>   (prompts for password; creates or updates the user)
const fs = require('fs'), bcrypt = require('bcryptjs'), readline = require('readline');
const file = process.env.USERS_FILE || __dirname + '/../users.json';
const user = (process.argv[2] || '').trim().toLowerCase();
if (!user) { console.error('Usage: node scripts/add-user.js <username>'); process.exit(1); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl._writeToOutput = s => { if (!rl._muted) rl.output.write(s); };
rl.question('Password for ' + user + ': ', pw => {
  rl.close(); console.log();
  if (pw.length < 8) { console.error('Use at least 8 characters.'); process.exit(1); }
  let users = {}; try { users = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  users[user] = bcrypt.hashSync(pw, 10);
  fs.writeFileSync(file, JSON.stringify(users, null, 2), { mode: 0o600 });
  console.log('Saved user "' + user + '" in ' + file);
});
rl._muted = true;
