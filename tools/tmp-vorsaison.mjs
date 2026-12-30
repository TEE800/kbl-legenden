// Einmaliger Abruf (nur lesend, Dienst-Login, Kevin-Freigabe 30.12.2026): Punkte früherer Saisons je Spieler
import { readFileSync, writeFileSync } from 'node:fs';
const API = 'https://api.kickbase.com', H = { Accept: 'application/json', 'Accept-Language': 'de-DE,de;q=0.9', 'Content-Type': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kb = async (p, o = {}) => { await sleep(350); const r = await fetch(API + p, { ...o, headers: { ...H, ...(o.headers || {}) } }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); return r.json(); };
const l = await kb('/v4/user/login', { method: 'POST', body: JSON.stringify({ em: process.env.KBL_AUTO_EMAIL, loy: false, pass: process.env.KBL_AUTO_PASSWORD, rep: {} }) });
const a = { headers: { Authorization: 'Bearer ' + l.tkn } }, out = { spieler: {}, fehler: [], muster: null };
for (const id of Object.keys(JSON.parse(readFileSync('kbl-marktwerte.json', 'utf8')).players)) {
  try {
    const d = await kb(`/v4/competitions/1/players/${id}/performance`, a);
    out.muster ||= { oben: { ...d, it: undefined }, saison: (d.it || []).map(({ ph, ...x }) => ({ ...x, n: ph?.length })), ph: d.it?.[0]?.ph?.slice(0, 2) };
    out.spieler[id] = (d.it || []).map(s => ({ ti: s.ti, n: s.n, ph: (s.ph || []).filter(x => x.p !== undefined).map(x => [x.day, x.p, x.mp, x.st, x.pt, x.t1, x.t2, x.md]) }));
  } catch (e) { out.fehler.push([id, e.message]); if (e.status === 429 || out.fehler.length > 15) break; }
}
writeFileSync('tmp-vorsaison.json', JSON.stringify(out)); console.log(Object.keys(out.spieler).length, out.fehler.length);
// Neustart 18:49
