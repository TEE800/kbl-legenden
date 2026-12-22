// Einmalige Abfrage (nur lesend, Dienst-Login): Kickbase-Punkte von Arnold (ID 44) je Saison.
import fs from 'node:fs';
const API = 'https://api.kickbase.com', H = { Accept: 'application/json', 'Accept-Language': 'de-DE,de;q=0.9', 'Content-Type': 'application/json' };
const get = async (p, o = {}) => { const r = await fetch(API + p, { ...o, headers: { ...H, ...(o.headers || {}) } }); if (!r.ok) throw new Error(p + ' HTTP ' + r.status); return r.json(); };
const l = await get('/v4/user/login', { method: 'POST', body: JSON.stringify({ em: process.env.KBL_AUTO_EMAIL, loy: false, pass: process.env.KBL_AUTO_PASSWORD, rep: {} }) });
const out = {};
for (const c of [1, 2]) { try { const d = await get(`/v4/competitions/${c}/players/44/performance`, { headers: { Authorization: 'Bearer ' + l.tkn } });
  out[c] = (d.it || []).map(s => ({ ...Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'object')), ph: (s.ph || []).map(x => [x.day, x.p ?? null, x.mp ?? null, x.md, x.st, x.mdst]) })); } catch (e) { out[c] = e.message; } }
fs.writeFileSync('tmp-arnold/ergebnis.json', JSON.stringify(out) + '\n');
