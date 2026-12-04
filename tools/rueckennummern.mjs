// Rückennummern aller Bundesliga-Spieler aus Kickbase holen (nur lesend, Dienst-Login).
// Kevin 04.12. (ST 12, Regel von Cello: Rückennummer 5, Quersumme 5 oder durch 5 teilbar): Kickbase liefert die Nummer
// nur im Spielerprofil der Liga (/v4/leagues/<id>/players/<pi>, Feld shn). Ergebnis: kbl-rueckennummern.json
// {at, feld, players:{<id>:{name, team, nr}}, fehlt:[...]}. Spieler ohne Nummer stehen in "fehlt" (nie raten).
import fs from 'node:fs';
const API = 'https://api.kickbase.com', LIGA = '6422780';
const H = { Accept: 'application/json', 'Accept-Language': 'de-DE,de;q=0.9', 'Content-Type': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function kb(path, opt = {}) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(API + path, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
    if (r.status === 429) { await sleep(20000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
    return r.json();
  }
  throw new Error(path + ' HTTP 429');
}
const em = process.env.KBL_AUTO_EMAIL, pass = process.env.KBL_AUTO_PASSWORD;
if (!em || !pass) { console.log('Kein Dienst-Login, nichts zu tun.'); process.exit(0); }
const login = await kb('/v4/user/login', { method: 'POST', body: JSON.stringify({ em, loy: false, pass, rep: {} }) });
const auth = { headers: { Authorization: 'Bearer ' + login.tkn } };
const list = JSON.parse(fs.readFileSync('site/data/mvp-tipps_players.json', 'utf8')).players || [];
const out = { at: new Date().toISOString(), quelle: `/v4/leagues/${LIGA}/players/<id>`, feld: null, players: {}, fehlt: [], fehler: [] };
const KEYS = ['shn', 'sn', 'nr', 'jn', 'number'];
for (const p of list) {
  try {
    const d = await kb(`/v4/leagues/${LIGA}/players/${p.id}`, auth);
    if (!out.beispiel) out.beispiel = Object.fromEntries(Object.entries(d).filter(([, v]) => typeof v !== 'object'));
    const k = KEYS.find(k => Number.isInteger(Number(d[k])) && d[k] !== null && d[k] !== '');
    if (k) { out.feld = out.feld || k; out.players[p.id] = { name: p.name, team: p.team, nr: Number(d[k]) }; }
    else out.fehlt.push({ id: p.id, name: p.name, team: p.team });
  } catch (e) { out.fehler.push({ id: p.id, name: p.name, team: p.team, err: e.message }); }
  await sleep(200);
}
fs.writeFileSync('kbl-rueckennummern.json', JSON.stringify(out, null, 1) + '\n');
console.log(`Rückennummern: ${Object.keys(out.players).length} gefunden, ${out.fehlt.length} ohne, ${out.fehler.length} Fehler, Feld ${out.feld}`);
