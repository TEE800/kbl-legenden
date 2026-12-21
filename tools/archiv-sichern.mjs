// Halbserien-Archiv (Kevin-Wunsch 21.12.): Vor dem Zurücksetzen der Liga in Kickbase bleibt jede Halbserie vollständig erhalten.
// Läuft in seite.yml nach dem Export. Kopiert die ganze fertige Online-Seite (Programm und Daten) nach site/archiv/<id>/,
// so dass dort die App mit dem Stand am Ende der Halbserie läuft (BumsArchiv, BumsTabelle, Spieltage, Profile, Berichte …),
// unabhängig von späteren Programmänderungen. Dazu die Rohdaten (kbl-*.json) nach archiv/<id>/ (nur im Repository).
//
// Solange der letzte Spieltag der Halbserie noch nicht abgerechnet ist, wird die Kopie bei jedem Lauf erneuert.
// Fest (fertig) wird sie, sobald er abgerechnet ist (wie „✓ abgerechnet“ in der BumsParade, dazu Kickbase-Abschluss und
// MVP-Tipp ausgewertet) oder sobald die Liga zurückgesetzt aussieht. Danach wird sie nie wieder überschrieben;
// nur freigegebene Spieltagsberichte dieser Halbserie kommen noch dazu. Nie raten: Sieht ein Stand zurückgesetzt aus,
// wird nichts kopiert.
// Aufruf: node tools/archiv-sichern.mjs [--fertig <id>]
import fs from 'node:fs';
import path from 'node:path';

// Neue Halbserien hier anhängen. bis = letzter Spieltag der Halbserie.
export const HALBSERIEN = [
  { id: 'hinrunde-2026-27', name: 'Hinrunde 2026/27', von: 1, bis: 14 },
];
const ROOT = process.cwd(), SITE = path.join(ROOT, 'site'), DATA = path.join(SITE, 'data');
const ARCH = path.join(SITE, 'archiv'), INDEX = path.join(ARCH, 'index.json');
const RAW = ['kbl-bumsungen.json', 'kbl-todo-checks.json', 'kbl-lineup-snapshots.json', 'kbl-points-overview.json', 'kbl-berichte.json',
  'kbl-mvp-tipps.json', 'kbl-mvp-verlauf.json', 'kbl-npc-jokers.json', 'kbl-arena.json', 'kbl-arena-points.json', 'kbl-marktwerte.json',
  'kbl-tabellen.json', 'kbl-tippregel-ausschluss.json', 'kbl-dfl-card-snapshots.json', 'kbl-dfb-suspension-history.json'];
const EXCLUDED = '3783040';   // T1000

const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const data = f => read(path.join(DATA, f));

// Sieht die Liga zurückgesetzt aus? Gesamtwertung fast ohne Punkte oder der letzte Spieltag ohne Manager/Punkte.
function zurueckgesetzt(h) {
  const g = data('ranking_6422780.json'), d = data(`ranking_6422780_dayNumber_${h.bis}.json`);
  const mit = (r, f) => (r?.us || []).filter(u => String(u.i) !== EXCLUDED && Number(u[f]) > 0).length;
  if (!g || g.__status || mit(g, 'sp') < 5) return 'Gesamtwertung ohne Punkte';
  if (!d || d.__status || (d.il === false && mit(d, 'sp') < 5)) return `Spieltag ${h.bis} ohne Punkte`;
  return null;
}
// Letzter Spieltag abgerechnet? Gleiche Rechnung wie accProgressOf/accSettledAt in app.js.
function abgerechnet(h) {
  const d = h.bis, rk = data(`ranking_6422780_dayNumber_${d}.json`), ac = data(`rule-accounting_${d}.json`), mt = data(`mvp-tipps_${d}.json`);
  const checks = data(`todo-checks_${d}.json`)?.checks || {};
  if (!rk || rk.il !== false) return false;
  if (!ac || !ac.ready || !ac.complete || ac.pendingCorrections) return false;
  if (!mt || mt.status !== 'finished') return false;
  const todos = (ac.todos || []).filter(t => !checks[t.key]?.removed);
  if (todos.some(t => !(t.check?.state === 'done' || checks[t.key]?.done))) return false;
  const unclear = ac.autoEvents?.error ? [] : (ac.autoEvents?.unclear || []);
  return !unclear.some(u => !checks[`${u.rule}:${u.managerId}:${u.playerId}`]?.target);
}

function kopieren(h, stand) {
  const ziel = path.join(ARCH, h.id), tmp = ziel + '.neu';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  for (const f of fs.readdirSync(SITE)) if (f !== 'archiv') fs.cpSync(path.join(SITE, f), path.join(tmp, f), { recursive: true });
  // Spätere Spieltage (falls schon da) gehören nicht ins Archiv.
  for (const f of fs.readdirSync(path.join(tmp, 'data'))) {
    const m = /^(?:ranking_6422780_dayNumber|rule-accounting|points-overview|todo-checks|lineup-snapshots|lineup-coverage|npc-jokers|bench-points|lineup-points|dauerregeln|verpasste-chancen|live-points|rule-live)_(\d+)\.json$/.exec(f);
    if (m && Number(m[1]) > h.bis) fs.rmSync(path.join(tmp, 'data', f));
  }
  berichteFiltern(h, path.join(tmp, 'data', 'berichte.json'));
  // index.html: kein Tippdienst (keine Live-Haken, Push, Tipps, Zählung), dafür Archiv-Hinweis oben.
  const ih = path.join(tmp, 'index.html');
  let html = fs.readFileSync(ih, 'utf8').replace(/;window\.KBL_TIPP_API=("[^"]*"|'[^']*')/, '');
  const info = { id: h.id, name: h.name, von: h.von, bis: h.bis, stand };
  html = html.replace('window.KBL_STATIC=true', `window.KBL_STATIC=true;window.KBL_ARCHIV=${JSON.stringify(info)}`);
  const t = new Date(stand).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
  const banner = `<div class="kbl-archiv-bar" style="background:#3a2c0f;color:#f5d27a;border-bottom:2px solid #c9a227;padding:8px 12px;font-size:14px;text-align:center;line-height:1.35">📚 <b>Archiv: ${h.name}</b> (Spieltag ${h.von}–${h.bis}) · eingefrorener Stand vom ${t} Uhr · <a href="../../" style="color:#fff;text-decoration:underline">zur aktuellen App</a></div>`;
  html = html.replace(/<body([^>]*)>/, m => m + banner);
  fs.writeFileSync(ih, html);
  const sm = path.join(tmp, 'static-mode.js');
  if (fs.existsSync(sm)) fs.writeFileSync(sm, fs.readFileSync(sm, 'utf8').replace("' · aktualisiert sich automatisch'", "' · Archiv, wird nicht mehr aktualisiert'"));
  fs.rmSync(ziel, { recursive: true, force: true });
  fs.renameSync(tmp, ziel);
  // Rohdaten (Haken, Bumsungen, Aufstellungen …) nur ins Repository, nicht auf die Seite.
  const roh = path.join(ROOT, 'archiv', h.id);
  fs.mkdirSync(roh, { recursive: true });
  for (const f of RAW) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(roh, f));
}
// Nur freigegebene Berichte der Halbserie (keine Entwürfe späterer Spieltage).
function berichteFiltern(h, f) {
  const b = read(f); if (!b) return;
  const inH = x => Number(x?.day) >= h.von && Number(x?.day) <= h.bis;
  if (Array.isArray(b.berichte)) b.berichte = b.berichte.filter(inH);
  for (const k of ['entwuerfe', 'pruefungen', 'zahlen']) if (Array.isArray(b[k])) b[k] = b[k].filter(inH);
  else if (b[k] && typeof b[k] === 'object') b[k] = Object.fromEntries(Object.entries(b[k]).filter(([d]) => inH({ day: d })));
  fs.writeFileSync(f, JSON.stringify(b));
}

const index = read(INDEX) || { halbserien: [] };
const erzwingen = process.argv[2] === '--fertig' ? process.argv[3] : null;
const stand = read(path.join(DATA, '_meta.json'))?.exportedAt || new Date().toISOString();
for (const h of HALBSERIEN) {
  let e = index.halbserien.find(x => x.id === h.id);
  const vorhanden = e && fs.existsSync(path.join(ARCH, h.id, 'index.html'));
  if (e?.fertig) {
    // Fest: nur später freigegebene Berichte dieser Halbserie nachtragen.
    const b = path.join(ARCH, h.id, 'data', 'berichte.json');
    if (fs.existsSync(path.join(DATA, 'berichte.json')) && fs.existsSync(b)) {
      const alt = fs.readFileSync(b, 'utf8'); fs.copyFileSync(path.join(DATA, 'berichte.json'), b); berichteFiltern(h, b);
      if (fs.readFileSync(b, 'utf8') !== alt) console.log(`Archiv ${h.name}: Spieltagsberichte ergänzt.`);
    }
    console.log(`Archiv ${h.name}: fest seit ${e.fertigAt} (${e.grund}).`);
    continue;
  }
  const reset = zurueckgesetzt(h);
  if (reset) {
    if (vorhanden) { Object.assign(e, { fertig: true, fertigAt: new Date().toISOString(), grund: `Liga zurückgesetzt (${reset}), Stand davor behalten` }); console.log(`Archiv ${h.name}: ${e.grund}.`); }
    else console.log(`Archiv ${h.name}: NICHT angelegt, Daten sehen zurückgesetzt aus (${reset}).`);
    continue;
  }
  kopieren(h, stand);
  if (!e) index.halbserien.push(e = { id: h.id });
  Object.assign(e, { name: h.name, von: h.von, bis: h.bis, stand, fertig: false });
  if (abgerechnet(h) || erzwingen === h.id) Object.assign(e, { fertig: true, fertigAt: new Date().toISOString(), grund: erzwingen === h.id ? 'von Hand festgesetzt' : `Spieltag ${h.bis} abgerechnet` });
  console.log(`Archiv ${h.name}: Stand ${stand} gesichert${e.fertig ? `, jetzt fest (${e.grund})` : ', wird erneuert, bis Spieltag ' + h.bis + ' abgerechnet ist'}.`);
}
fs.mkdirSync(ARCH, { recursive: true });
fs.writeFileSync(INDEX, JSON.stringify(index, null, 2));
