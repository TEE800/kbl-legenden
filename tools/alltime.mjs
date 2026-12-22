// Alltime-Übersicht (Kevin-Wunsch 21.12.): Punkte, Bumsungen und Statistiken über alle Halbserien („Saisons“) der Liga.
// Läuft in seite.yml nach dem Archiv (tools/archiv-sichern.mjs) und schreibt site/data/alltime.json für public/alltime.js.
//
// Quellen je Halbserie (nie raten, fehlt etwas, steht es unter „fehlt“):
//  - Halbserien der App (tools/halbserien.mjs): gerechnet aus der Archiv-Kopie site/archiv/<id>/data, solange es die noch nicht
//    gibt aus site/data. Dazu die laufende Halbserie nach der letzten eingetragenen (Spieltage danach in site/data).
//  - Frühere Halbserien von Hand: alltime/saisons/<name>.json (Format in alltime/LIESMICH.md). Was dort fehlt, bleibt leer.
//  - Transfers aller Halbserien aus site/data/transfers.json (Kickbase-Verlauf reicht bis Dezember 2024 zurück).
// Rechnung wie in der App: Tagespunkte = Differenz der kumulierten sp (HuHo: spOhne), ST 1: mdp, −1100 zählt mit 0
// (Kevin 28.10.); erster Spieltag einer späteren Halbserie (nach dem Zurücksetzen): mdp. Bumsungen wie bumsSeason in
// tools/spieltagsbericht.mjs (abgerechnete Spieltage abgeleitet, sonst die gespeicherte BumsTabelle). T1000 zählt nirgends.
// Aufruf: node tools/alltime.mjs
import fs from 'node:fs';
import path from 'node:path';
import { HALBSERIEN, ligaSaison, ligaHalbserien } from './halbserien.mjs';
import { unclearKey, bumsCounts, mergeChecks } from './bums-zaehlen.mjs';

const LEAGUE = '6422780', EXCLUDED = new Set(['3783040']);
const ROOT = process.cwd(), SITE = path.join(ROOT, 'site'), DATA = path.join(SITE, 'data');
const HAND = path.join(ROOT, 'alltime', 'saisons');
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const ok = x => x && !x.__status;
const excl = (id, name) => EXCLUDED.has(String(id)) || String(name || '').trim().toLowerCase() === 't1000';
const num = x => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x))) ? null : Number(x);

// Online gesetzte Haken des Tippdienstes (nur für die laufenden Spieltage nötig, die Archiv-Kopie hat sie schon gemischt).
async function loadHaken(days) {
  const api = String(process.env.KBL_TIPP_DIENST || '').replace(/\/+$/, ''), out = {}; if (!api) return out;
  await Promise.all(days.map(async d => { try { const r = await fetch(`${api}/haken/${d}`, { signal: AbortSignal.timeout(15000) }); if (r.ok) out[d] = (await r.json()).checks || {}; } catch {} }));
  return out;
}

// ---- Eine Halbserie aus den App-Daten rechnen ----
function rechnen(dir, h, haken) {
  const read = f => readJson(path.join(dir, f));
  const R = {}, fin = [];
  for (let d = h.von; d <= h.bis; d++) { const r = read(`ranking_${LEAGUE}_dayNumber_${d}.json`); if (ok(r) && r.us?.length) { R[d] = r; if (r.il === false) fin.push(d); } }
  if (!fin.length) return null;
  const last = fin.at(-1), u = (d, i) => R[d]?.us?.find(x => String(x.i) === i);
  const raw = x => x?.huho?.spOhne ?? x?.sp;
  const noLineup = (i, d) => d === 1 && u(1, i)?.mdp === -1100;
  const dayPts = (i, d) => {
    const x = u(d, i); if (!x) return null;
    if (d === 1 || d === h.von) { const m = num(x.mdp); return m === null ? null : (m === -1100 && d === 1 ? 0 : m); }
    const a = num(raw(x)), b = num(raw(u(d - 1, i))); return a !== null && b !== null ? a - b : null;
  };
  // Alle Manager, die an einem gewerteten Spieltag dabei waren (auch später ausgestiegene, z. B. Meister).
  const ids = [], names = {}, img = {};
  for (const d of fin) for (const x of R[d].us) { const i = String(x.i); if (excl(i, x.n)) continue; if (!ids.includes(i)) ids.push(i); names[i] = x.n; if (x.uim) img[i] = x.uim; }
  // Gesamtpunkte wie die Liga-Tabelle (Gesamtwertung, mit offenem HuHo-Abzug), wenn sie zu dieser Halbserie gehört; sonst sp des letzten Spieltags.
  const gw = read(`ranking_${LEAGUE}.json`), gwOk = ok(gw) && gw.us?.length && Number(gw.day) >= h.von && Number(gw.day) <= h.bis;
  const total = i => { if (gwOk) { const x = gw.us.find(y => String(y.i) === i); if (x) return num(x.sp); } for (let k = fin.length - 1; k >= 0; k--) { const x = u(fin[k], i); if (x) return num(x.sp); } return null; };
  const amEnde = new Set((gwOk ? gw.us : R[last].us).map(x => String(x.i)));
  const dayRank = {};
  for (const d of fin) { const arr = ids.map(i => ({ i, p: dayPts(i, d) })).filter(x => x.p !== null && !noLineup(x.i, d)); dayRank[d] = { n: arr.length, m: new Map(arr.map(x => [x.i, 1 + arr.filter(y => y.p > x.p).length])) }; }

  // Bumsungen je Spieltag
  const stored = read('bumsungen.json')?.days || {}, bums = {}, bumsDays = [];
  for (const d of fin) {
    let m = null;
    if (!stored[d]?.manual) {
      const acc = read(`rule-accounting_${d}.json`);
      if (acc?.ready && acc?.complete && !acc?.pendingCorrections) m = bumsCounts(acc, mergeChecks(read(`todo-checks_${d}.json`)?.checks, haken[d]));
    }
    if (!m && stored[d]?.managers) m = stored[d].managers;
    if (m && Object.keys(m).length) { bums[d] = m; bumsDays.push(d); }
  }
  // MVP-Tipp: Volltreffer (result.winners) und bester Tipper (result.best, bestimmt die nächste Regel)
  const mvp = {};
  for (const d of fin) { const mt = read(`mvp-tipps_${d}.json`); if (mt?.status !== 'finished') continue;
    for (const w of mt.result?.winners || []) { const i = String(w?.id ?? w?.managerId ?? w); (mvp[i] ||= { voll: 0, best: 0 }).voll++; }
    for (const b of mt.result?.best?.managers || []) (mvp[String(b)] ||= { voll: 0, best: 0 }).best++; }

  const manager = ids.map(i => {
    const tage = fin.map(d => { const p = dayPts(i, d); if (p === null) return null; const b = bums[d]?.[i]; return [d, p, noLineup(i, d) ? null : dayRank[d].m.get(i) ?? null, b ? (b.count || 0) : null]; }).filter(Boolean);
    const gew = tage.filter(t => t[2] !== null), regeln = {};
    for (const d of bumsDays) for (const [r, c] of Object.entries(bums[d]?.[i]?.rules || bums[d]?.[i]?.r || {})) regeln[r] = (regeln[r] || 0) + c;
    const bd = tage.filter(t => t[3] !== null);
    return {
      id: i, name: names[i], img: img[i] || null, punkte: total(i), ausgestiegen: !amEnde.has(i) || undefined,
      // Ø pro Spieltag aus den Tagespunkten der beendeten Spieltage (die Gesamtwertung kann schon Punkte eines laufenden Spieltags enthalten).
      spieltage: tage.length, tagSumme: tage.reduce((a, t) => a + t[1], 0), siege: gew.filter(t => t[2] === 1).length, letzter: gew.filter(t => t[2] === dayRank[t[0]].n).length,
      bums: bd.length ? bd.reduce((s, t) => s + t[3], 0) : null, bumsTage: bd.length, westen: bd.filter(t => t[3] === 0).length, regeln,
      mvpVoll: mvp[i]?.voll || 0, mvpBest: mvp[i]?.best || 0, tage,
    };
  });
  const ord = manager.filter(m => !m.ausgestiegen && m.punkte !== null).sort((a, b) => b.punkte - a.punkte);
  ord.forEach((m, k) => { m.platz = k && m.punkte === ord[k - 1].punkte ? ord[k - 1].platz : k + 1; });
  const fehlt = [];
  const ohneBums = fin.filter(d => !bums[d]); if (ohneBums.length) fehlt.push(`Bumsungen von Spieltag ${ohneBums.join(', ')}`);
  return { gespielt: fin.length, letzterSpieltag: last, laeuft: fin.length < h.bis - h.von + 1 || R[last]?.il !== false, manager, fehlt };
}

// ---- Halbserie von Hand (alltime/saisons/*.json) ----
function vonHand(f) {
  const j = readJson(f); if (!j?.name || !Array.isArray(j.manager)) { console.log(`Alltime: ${path.basename(f)} übersprungen (name oder manager fehlt).`); return null; }
  const manager = j.manager.filter(m => m?.name && !excl(m.id, m.name)).map(m => ({
    id: m.id ? String(m.id) : null, name: String(m.name), platz: num(m.platz), punkte: num(m.punkte), ausgestiegen: m.ausgestiegen || undefined,
    spieltage: num(m.spieltage) ?? num(j.spieltage), siege: num(m.spieltagssiege), letzter: num(m.spieltagsletzter),
    bums: num(m.bumsungen), bumsTage: num(m.bumsungen) !== null ? (num(m.spieltage) ?? num(j.spieltage)) : 0, westen: num(m.weisseWesten), regeln: m.regeln || {},
    mvpVoll: num(m.mvpVolltreffer), mvpBest: num(m.mvpBesterTipper), besterSpieltag: num(m.besterSpieltag), tage: [],
  }));
  if (manager.some(m => m.platz === null) && manager.every(m => m.punkte !== null)) {
    const o = [...manager].filter(m => !m.ausgestiegen).sort((a, b) => b.punkte - a.punkte); o.forEach((m, k) => { m.platz = k && m.punkte === o[k - 1].punkte ? o[k - 1].platz : k + 1; });
  }
  const fehlt = [];
  if (manager.some(m => m.punkte === null && !m.ausgestiegen)) fehlt.push('Punkte');
  if (manager.every(m => m.bums === null)) fehlt.push('Bumsungen');
  if (manager.every(m => m.siege === null)) fehlt.push('Spieltagssiege');
  return { id: path.basename(f, '.json'), name: j.name, quelle: 'hand', gespielt: num(j.spieltage), laeuft: false, hinweis: j.hinweis || null, manager, fehlt };
}

// ---- Zusammenbauen ----
const saisons = [];
const archIndex = readJson(path.join(SITE, 'archiv', 'index.json'))?.halbserien || [];
const lastBis = Math.max(0, ...HALBSERIEN.map(h => h.bis));
const status = readJson(path.join(DATA, 'matchday-status.json'));
const offene = (status?.days || []).filter(d => d.day > lastBis).map(d => d.day);
const haken = await loadHaken(Array.from({ length: Math.max(0, ...(status?.days || []).filter(d => d.status === 'finished').map(d => d.day)) }, (_, k) => k + 1));
for (const h of HALBSERIEN) {
  const ad = path.join(SITE, 'archiv', h.id, 'data'), archiviert = fs.existsSync(ad);
  const r = rechnen(archiviert ? ad : DATA, h, archiviert ? {} : haken);
  if (!r) { console.log(`Alltime ${h.name}: keine Daten.`); continue; }
  const e = archIndex.find(x => x.id === h.id);
  saisons.push({ id: h.id, name: h.name, von: h.von, bis: h.bis, quelle: 'app', archiv: e ? `archiv/${h.id}/` : null, ...r, laeuft: r.laeuft && !e?.fertig });
}
// Laufende Halbserie nach der letzten eingetragenen (nach dem Zurücksetzen der Liga): Name aus dem Transfer-Verlauf.
const trData = readJson(path.join(DATA, 'transfers.json'));
if (offene.length) {
  const cur = ligaHalbserien().find(h => h.von === lastBis + 1)?.name || trData?.seasons?.find(s => s.current)?.key;
  const h = { id: 'laufend', name: cur && !HALBSERIEN.some(x => x.name === cur) ? cur : `Halbserie ab Spieltag ${lastBis + 1}`, von: lastBis + 1, bis: Math.max(...offene) };
  const r = rechnen(DATA, h, haken);
  if (r) saisons.push({ ...h, quelle: 'app', archiv: null, ...r, laeuft: true });
}
if (fs.existsSync(HAND)) for (const f of fs.readdirSync(HAND).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort()) {
  const s = vonHand(path.join(HAND, f)); if (!s) continue;
  // Halbserie, die die App selbst rechnet: von Hand nur fehlende Manager ergänzen (z. B. ausgestiegene, die Kickbase aus den Ranglisten löscht).
  const da = saisons.find(x => x.name === s.name);
  if (da) { const neu = s.manager.filter(m => !da.manager.some(y => (m.id && y.id === m.id) || y.name.toLowerCase() === m.name.toLowerCase()));
    for (const m of neu) da.manager.push({ ...m, platz: null, ausgestiegen: true, vonHand: true });
    console.log(`Alltime: ${f}: ${s.name} rechnet die App selbst, ${neu.length} fehlende(r) Manager von Hand ergänzt.`); continue; }
  saisons.push(s);
}
// Transfers je Halbserie (auch für Halbserien ohne Punkte, die Kickbase-Historie reicht weiter zurück)
for (const t of trData?.seasons || []) {
  let s = saisons.find(x => x.name === t.key);
  if (!s) saisons.push(s = { id: 'tr-' + t.key.replace(/\W+/g, '-').toLowerCase(), name: t.key, quelle: 'transfers', gespielt: null, laeuft: !!t.current, manager: [], fehlt: ['Punkte', 'Bumsungen', 'Spieltagssiege'] });
  s.transfers = true;
  for (const m of t.managers || []) {
    if (excl(m.id, m.name)) continue;
    let x = s.manager.find(y => (y.id && y.id === String(m.id)) || (!y.id && y.name.toLowerCase() === String(m.name).toLowerCase()));
    if (!x) s.manager.push(x = { id: String(m.id), name: m.name, platz: null, punkte: null, nurTransfers: true, tage: [] });
    x.id ||= String(m.id); x.img ||= m.img || null;
    x.tr = { g: m.realized ?? null, w: t.current ? m.unrealized ?? null : null, k: m.buys ?? null, v: m.sells ?? null, best: m.best ? { n: m.best.name, d: m.best.diff } : null, worst: m.worst ? { n: m.worst.name, d: m.worst.diff } : null };
  }
}
// Reihenfolge nach Liga-Zählung (Saison 0 zuerst), Namen ohne Zählung ans Ende.
for (const s of saisons) s.saison = HALBSERIEN.find(h => h.name === s.name)?.saison ?? ligaSaison(s.name);
saisons.sort((a, b) => (a.saison ?? 99) - (b.saison ?? 99) || (a.von ?? 0) - (b.von ?? 0));
// Aktuelle Namen und Bilder je Manager-ID (Name kann sich ändern), damit eine Person über alle Halbserien eine Zeile hat.
const aktuell = {};
for (const s of saisons) for (const m of s.manager) if (m.id) aktuell[m.id] = { name: m.name, img: m.img || aktuell[m.id]?.img || null };
const out = { updatedAt: new Date().toISOString(), saisons, manager: aktuell };
fs.mkdirSync(DATA, { recursive: true });
const f = path.join(DATA, 'alltime.json'), next = JSON.stringify(out);
const prev = readJson(f); if (prev) prev.updatedAt = out.updatedAt;
if (!prev || JSON.stringify(prev) !== next) fs.writeFileSync(f, next);
console.log(`Alltime: ${saisons.map(s => `${s.name} (${s.quelle}${s.laeuft ? ', läuft' : ''}${s.fehlt?.length ? ', fehlt: ' + s.fehlt.join('/') : ''})`).join('; ')}.`);
