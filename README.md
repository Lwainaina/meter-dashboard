# Meter Replacement Dashboard
1. Install Node.js 18+ and run `npm install` (oracledb 6 works without Oracle Client in "thin" mode for Oracle 12.1+).
2. Copy `.env.example` to `.env` and fill in the Oracle details and a long random SESSION_SECRET.
3. Edit table/column names in `server.js` queries to match your database (see `schema.sql`).
4. Create a user: `npm run hash -- "TheirPassword"` and insert the hash into APP_USERS.
5. `npm start`, open http://localhost:3000. Put it behind HTTPS (set `secure:true` on the cookie) before real use.
Colours: edit the variables at the top of `public/theme.css`. Logo: replace the "LOGO" box in `login.html`.

## Deploy on Linux (systemd + nginx)
See `deploy/meter-dashboard.service` and `deploy/nginx.conf`. App lives in /opt/meter-dashboard, runs as user `meterapp`.
Update: `cd /opt/meter-dashboard && git pull && npm install --omit=dev && sudo systemctl restart meter-dashboard`
