// Einmalige Probe (nur lesend, Dienst-Login): Wo liefert Kickbase die Einsatz-Vorhersage?
const API = 'https://api.kickbase.com', H = { Accept: 'application/json', 'Accept-Language': 'de-DE,de;q=0.9', 'Content-Type': 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const kb = async (p, o = {}) => { await sleep(400); const r = await fetch(API + p, { ...o, headers: { ...H, ...(o.headers || {}) } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const l = await kb('/v4/user/login', { method: 'POST', body: JSON.stringify({ em: process.env.KBL_AUTO_EMAIL, loy: false, pass: process.env.KBL_AUTO_PASSWORD, rep: {} }) });
const a = { headers: { Authorization: 'Bearer ' + l.tkn } };
const show = async (p, f = x => x, n = 3500) => { try { console.log('\n###', p, '\n' + JSON.stringify(f(await kb(p, a))).slice(0, n)); } catch (e) { console.log('\n###', p, e.message); } };
for (const id of ['3304', '2176']) { await show(`/v4/leagues/6422780/players/${id}`); await show(`/v4/competitions/1/players/${id}?leagueId=6422780`); }
await show('/v4/competitions/1/teams/5/teamprofile', d => ({ ...d, it: (d.it || []).map(({ pim, ...x }) => x) }), 9000);
await show('/v4/base/predictions/teams/1');
let mi; try { const m = await kb('/v4/competitions/1/matchdays', a); const d = m.it.find(x => x.day === 15); console.log('\n### Spiel', JSON.stringify(d.it[0])); mi = d.it.find(x => [x.t1, x.t2].includes('5'))?.mi; } catch (e) { console.log(e.message); }
if (mi) await show(`/v4/matches/${mi}/details`);
