// Baut die Online-Ansicht (Ordner site/) aus der laufenden App.
// Startet server.js, meldet sich mit dem Dienst-Login an, ruft alle Anzeige-Daten ab und speichert sie als Dateien.
// Aufruf: KBL_AUTO_EMAIL=… KBL_AUTO_PASSWORD=… node tools/export-static.mjs [live|full]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const MODE = process.argv[2] === 'full' ? 'full' : 'live';
const PORT = 3456, BASE = `http://127.0.0.1:${PORT}`, LEAGUE = '6422780';
const ROOT = process.cwd(), SITE = path.join(ROOT, 'site'), DATA = path.join(SITE, 'data');
const email = process.env.KBL_AUTO_EMAIL, password = process.env.KBL_AUTO_PASSWORD;
if (!email || !password) { console.error('KBL_AUTO_EMAIL und KBL_AUTO_PASSWORD fehlen.'); process.exit(1); }

// Online-Tippdienst (Cloudflare Worker, tools/tipp-dienst): Adresse aus der Repository-Variablen KBL_TIPP_DIENST.
const TIPP_DIENST = String(process.env.KBL_TIPP_DIENST || '').trim().replace(/\/+$/, '');
const key = u => u.replace(/^\/api\//, '').replace(/[^A-Za-z0-9._-]+/g, '_') + '.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 1. Seiten-Dateien kopieren; absolute Pfade relativ machen, damit die Seite auch unter /kbl-legenden/ laeuft.
fs.mkdirSync(DATA, { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
  const src = path.join(ROOT, 'public', f);
  if (fs.statSync(src).isDirectory()) { fs.cpSync(src, path.join(SITE, f), { recursive: true }); continue; }
  let buf = fs.readFileSync(src);
  if (/\.(html|js|css)$/.test(f)) {
    let t = buf.toString('utf8').replace(/(["'`(])\/([a-z][a-z0-9_-]*\.(svg|png|css|js))/g, '$1$2');
    if (f === 'index.html') t = t.replace('<script src="app.js"', `<script>window.KBL_STATIC=true${TIPP_DIENST ? `;window.KBL_TIPP_API=${JSON.stringify(TIPP_DIENST)}` : ''}</script><script src="static-mode.js"></script><script src="app.js"`);
    buf = Buffer.from(t);
  }
  fs.writeFileSync(path.join(SITE, f), buf);
}
fs.writeFileSync(path.join(SITE, '.nojekyll'), '');
// Neue Programmstände sofort laden: Skripte und Stile bekommen in index.html ?v=<Inhalts-Hash> (sonst hält der Browser alte Dateien bis zu 10 Min.).
{
  const ih = path.join(SITE, 'index.html');
  const html = fs.readFileSync(ih, 'utf8').replace(/((?:src|href)=")([a-z][a-z0-9_-]*\.(?:js|css))"/g, (m, pre, f) => {
    const p = path.join(SITE, f);
    if (!fs.existsSync(p)) return m;
    return `${pre}${f}?v=${createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 10)}"`;
  });
  fs.writeFileSync(ih, html);
}

// 2. Server starten
const server = spawn(process.execPath, ['--import', './tools/kickbase-bremse.mjs', 'server.js'], { env: { ...process.env, PORT: String(PORT), KBL_VORSCHAU: '', KBL_EXPORT: '1', KBL_CHALLENGES_SOFORT: MODE === 'full' ? '1' : '' }, stdio: ['ignore', 'inherit', 'inherit'] });
let cookie = '';
async function call(url, opts = {}) {
  const r = await fetch(BASE + url, { ...opts, headers: { ...(opts.headers || {}), cookie, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10 * 60 * 1000) });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: r.status, body, headers: r.headers };
}
const saved = [], failed = [];
async function save(url) {
  try {
    const { status, body } = await call(url);
    const out = status === 200 ? body : { __status: status, ...(body && typeof body === 'object' ? body : {}) };
    // Kevin 04.12.: OpenLigaDB lief in eine Zeitüberschreitung, mvp-tipps.json bekam nur den Fehler und der Tippdienst fand
    // kurz vor dem Anpfiff keine Managerliste mehr. Bei Serverfehlern darum den letzten guten Stand behalten.
    const f = path.join(DATA, key(url));
    if (status >= 500) { try { if (!JSON.parse(fs.readFileSync(f, 'utf8')).__status) { failed.push(`${url} (${status}, alter Stand behalten)`); return null; } } catch {} }
    fs.writeFileSync(f, JSON.stringify(out));
    (status === 200 ? saved : failed).push(`${url} (${status})`);
    return status === 200 ? body : null;
  } catch (e) { failed.push(`${url} (${e.message})`); return null; }
}
const have = url => fs.existsSync(path.join(DATA, key(url)));

try {
  for (let i = 0; ; i++) { try { await fetch(BASE + '/api/vorschau'); break; } catch { if (i > 60) throw new Error('Server startet nicht'); await sleep(500); } }
  const login = await call('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (login.status !== 200) throw new Error(`Kickbase-Login fehlgeschlagen (HTTP ${login.status}): ${JSON.stringify(login.body).slice(0, 300)}`);
  cookie = (login.headers.get('set-cookie') || '').split(';')[0];

  // BumsParade-Haken, die der Admin online gesetzt hat (Tippdienst /haken), nach Zeitstempel in kbl-todo-checks.json mischen.
  // Neuerer Eintrag gewinnt; done:false hebt einen aelteren Haken auf. Der Server liest die Datei bei jeder Anfrage neu.
  if (TIPP_DIENST) {
    try {
      const r = await fetch(TIPP_DIENST + '/haken', { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const remote = (await r.json()).days || {}, file = path.join(ROOT, 'kbl-todo-checks.json');
      let local = {}; try { local = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
      let n = 0;
      for (const [d, checks] of Object.entries(remote)) for (const [k, v] of Object.entries(checks || {})) {
        const day = local[d] || (local[d] = {}), b = day[k];
        if (!v?.at || (b?.at && b.at >= v.at)) continue;
        if (v.done) { const { done, target, removed, at } = v; if (JSON.stringify(b) !== JSON.stringify(day[k] = { done, at, ...(target ? { target } : {}), ...(removed ? { removed: true } : {}) })) n++; }
        else if (b) { delete day[k]; n++; }
      }
      if (n) fs.writeFileSync(file, JSON.stringify(local, null, 2));
      console.log('BumsParade-Haken vom Tippdienst:', n, 'geaendert');
    } catch (e) { failed.push(`Tippdienst /haken (${e.message})`); }
  }
  // Von Hand bearbeitete Regeln (Tippdienst /regeln) als Ersatz für die Online-Seite und für die PC-App (liest sie von GitHub).
  if (TIPP_DIENST) {
    try {
      const r = await fetch(TIPP_DIENST + '/regeln', { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fs.writeFileSync(path.join(DATA, 'regeln.json'), JSON.stringify(await r.json()));
    } catch (e) { failed.push(`Tippdienst /regeln (${e.message})`); }
  }
  const status = await save('/api/matchday-status');
  const days = (status?.days || []).filter(d => d.status === 'live' || d.status === 'finished').map(d => d.day);
  const live = (status?.days || []).find(d => d.status === 'live')?.day;
  // Halbserien-Archiv (tools/archiv-sichern.mjs, Kevin 21.12.): Spieltage einer fest archivierten Halbserie nie mehr neu holen.
  // Nach dem Zuruecksetzen der Liga liefert Kickbase dafuer nichts Brauchbares mehr; der gesicherte Stand bleibt stehen.
  const archivBis = (() => { try { return Math.max(0, ...JSON.parse(fs.readFileSync(path.join(SITE, 'archiv', 'index.json'), 'utf8')).halbserien.filter(h => h.fertig).map(h => Number(h.bis) || 0)); } catch { return 0; } })();
  const archiviert = d => d <= archivBis && have(`/api/rule-accounting/${d}`);
  if (archivBis) console.log('Archivierte Spieltage (nicht neu geholt): 1 bis', archivBis);

  // Startelfen einfrieren, solange ein Spieltag laeuft (wird nie ueberschrieben).
  if (live) { const r = await call('/api/lineup-snapshots/capture-frozen', { method: 'POST', body: JSON.stringify({ day: live }) }); console.log('Startelfen Spieltag', live, r.status, JSON.stringify(r.body).slice(0, 200)); }
  // Live-Zwischenstand aller Manager (das Liga-Ranking zeigt bis Spieltagsende 0 Punkte).
  if (live) await save(`/api/live-points/${live}`);
  // BumsParade LIVE: vorlaeufige Strafen nach dem aktuellen Stand.
  if (live) await save(`/api/rule-live/${live}`);

  fs.writeFileSync(path.join(DATA, key('/api/vorschau')), JSON.stringify({ preview: false, admin: false, loggedIn: true }));
  for (const u of ['/api/leagues', `/api/ranking/${LEAGUE}`, '/api/points-overview', '/api/points-season', '/api/bumsungen', '/api/berichte', '/api/huho-probe']) await save(u);
  const ranking = JSON.parse(fs.readFileSync(path.join(DATA, key(`/api/ranking/${LEAGUE}`)), 'utf8'));
  for (const m of ranking.us || []) await save(`/api/manager-squad-v4/${LEAGUE}/${m.i}`);

  // Marktwerte aller Spieler (Reiter "Marktwerte"): der Server holt die Verlaeufe nur einmal nach jeder Kickbase-Anpassung (22 Uhr),
  // sonst nur Besitzer und Kaderwerte (16 Kader). Im Live-Lauf hoechstens stuendlich.
  const mwOld = () => { try { return !(Date.now() - fs.statSync(path.join(DATA, key('/api/marktwerte'))).mtimeMs <= 3600e3); } catch { return true; } };
  if (MODE === 'full' || mwOld()) { if (await save('/api/marktwerte')) await save('/api/marktwerte/verlauf'); }
  // Spieltage: im Live-Modus nur der laufende und was fehlt oder noch nicht fertig abgerechnet ist;
  // im Voll-Modus (taeglich) alle, weil Kickbase Punkte nachtraeglich korrigiert.
  const unfinished = u => { try { const j = JSON.parse(fs.readFileSync(path.join(DATA, key(u)), 'utf8')); return j.ready === false || !!j.pendingCorrections || bumsOffen(j); } catch { return true; } };
  // Offene BumsParade-Aufgaben (Verkauf, Empfaenger aus dem Transfer-Verlauf) bis 3 Std. nach der Verkaufsfrist jedes Mal neu rechnen.
  function bumsOffen(j) { return (j.todos || []).some(t => ['open', 'progress'].includes(t.check?.state)) && Date.now() <= Date.parse(j.saleDeadline) + 3 * 3600 * 1000; }
  // Ranking eines Spieltags, das noch waehrend des Spieltags gespeichert wurde (Kickbase: il = true), nach dem Abpfiff neu holen.
  // Sonst bleiben Halbserien-Analyse und Spieltagszusammenfassung bis zum taeglichen Voll-Lauf auf dem Zwischenstand.
  const rankingLive = u => { try { return JSON.parse(fs.readFileSync(path.join(DATA, key(u)), 'utf8')).il === true; } catch { return true; } };
  // Kickbase hat den Spieltag abgeschlossen (Ranking il false, Abrechnung ohne offene Korrekturen): erst dann stehen die endgueltigen
  // Spielerpunkte fest. Vorher (nach Spielende, aber vor dem Abschluss) gespeicherte Dateien tragen noch die Punkte direkt nach Abpfiff
  // (ST 11: Vuskovic 120 statt 121, Schmied 229 statt 224). Darum bekommen solche Dateien kbFinal und werden bis dahin neu geholt.
  const kbClosed = d => !rankingLive(`/api/ranking/${LEAGUE}?dayNumber=${d}`) && (() => { try { return !JSON.parse(fs.readFileSync(path.join(DATA, key(`/api/rule-accounting/${d}`)), 'utf8')).pendingCorrections; } catch { return false; } })();
  const notFinal = u => { try { const j = JSON.parse(fs.readFileSync(path.join(DATA, key(u)), 'utf8')); return j.status !== 'finished' || j.kbFinal !== true; } catch { return true; } };
  const stampFinal = (u, d) => { try { const f = path.join(DATA, key(u)), j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.status === 'finished' && !j.__status && kbClosed(d)) fs.writeFileSync(f, JSON.stringify({ ...j, kbFinal: true })); } catch {} };
  for (const d of days) {
    if (archiviert(d)) continue;
    let accFresh = false;
    const urls = [`/api/ranking/${LEAGUE}?dayNumber=${d}`, `/api/rule-accounting/${d}`, `/api/points-overview/${d}`, `/api/todo-checks/${d}`,
      `/api/lineup-snapshots/${d}`, `/api/lineup-coverage/${d}`, `/api/npc-jokers/${d}`, `/api/bench-points/${d}`, `/api/lineup-points/${d}`];
    for (const u of urls) {
      const needed = MODE === 'full' || d === live || !have(u) || u.includes('/todo-checks/') || (u.includes('/rule-accounting/') && unfinished(u)) || ((u.includes('/bench-points/') || u.includes('/lineup-points/')) && notFinal(u)) || (u.includes('/ranking/') && rankingLive(u));
      if (needed) await save(u);
      if (needed && u.includes('/rule-accounting/')) accFresh = true;
    }
    for (const u of [`/api/bench-points/${d}`, `/api/lineup-points/${d}`]) stampFinal(u, d);
    // Dauerregeln (z. B. Fruehverkauf): nutzen die eben berechnete Abrechnung aus dem Speicher des Servers. Nur nachladen,
    // solange nicht fertig (BumsParade abgeschlossen, alle Strafen vorbei), und nur wenn die Abrechnung frisch ist oder im Voll-Lauf.
    const du = `/api/dauerregeln/${d}`;
    const dauerFinal = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, key(du)), 'utf8')).final === true; } catch { return false; } })();
    // Laufender Spieltag: hoechstens alle 15 Min. (16 Transfer-Verlaeufe je Abruf, Kickbase schonen).
    const dauerAlt = () => { try { return Date.now() - fs.statSync(path.join(DATA, key(du))).mtimeMs > 15 * 60e3; } catch { return true; } };
    if (!dauerFinal && (MODE === 'full' || !have(du) || (accFresh && (d !== live || dauerAlt())))) await save(du);
    // Verpasste Chancen (BumsParade): nur beendete Spieltage; fertig (final), sobald Kickbase abgeschlossen hat und die Einzelereignisse
    // gesammelt sind. Danach nie wieder (spart Abrufe, auch im Voll-Lauf).
    const vc = `/api/verpasste-chancen/${d}`;
    const vcFinal = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, key(vc)), 'utf8')).final === true; } catch { return false; } })();
    if (d !== live && !vcFinal) await save(vc);
  }
  // Punkteuebersicht (Einzelereignisse): jeden Spieltag einmal automatisch sammeln, sobald Kickbase ihn abgeschlossen hat
  // (Ranking il false, keine offenen Korrekturen). Ca. 550 Abrufe, darum hoechstens ein Spieltag je Lauf;
  // mit vielen Fehlabrufen (z. B. Bremse bei 429) im naechsten Lauf noch einmal.
  try {
    const store = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'kbl-points-overview.json'), 'utf8')); } catch { return {}; } })();
    const accOk = d => { try { return !JSON.parse(fs.readFileSync(path.join(DATA, key(`/api/rule-accounting/${d}`)), 'utf8')).pendingCorrections; } catch { return false; } };
    const todo = days.filter(d => d !== live && !archiviert(d) && (!store[d] || store[d].failedPlayers > 20) && !rankingLive(`/api/ranking/${LEAGUE}?dayNumber=${d}`) && accOk(d));
    if (todo.length) {
      const d = todo[todo.length - 1], r = await call(`/api/playercenter-scan/${d}?final=1`);
      console.log('Einzelereignisse Spieltag', d, r.status, r.status === 200 ? `${r.body.playersScanned} Spieler, ${r.body.failedPlayers} Fehler` : JSON.stringify(r.body).slice(0, 200));
      if (r.status === 200) for (const u of ['/api/points-overview', `/api/points-overview/${d}`, '/api/points-season']) await save(u);
      else failed.push(`/api/playercenter-scan/${d} (${r.status})`);
    }
  } catch (e) { failed.push(`Einzelereignisse sammeln (${e.message})`); }
  // Spieltag gespielt, aber von Kickbase noch nicht abgeschlossen (Ranking il, meist bis zum Abend danach): LIVE-Anzeigen weiter
  // aktualisieren (Kevin-Wunsch). Der Server prueft il selbst und liefert sonst "beendet".
  const closing = !live && status?.lastFinishedDay;
  if (closing && rankingLive(`/api/ranking/${LEAGUE}?dayNumber=${closing}`)) { await save(`/api/live-points/${closing}`); await save(`/api/rule-live/${closing}`); }
  // Kevin 23.11.: Das Bums-Radar bleibt bis zum Ende der BumsParade stehen. Nach dem Abschluss durch Kickbase einmal mit den
  // endgueltigen Punkten neu holen (final), danach nicht mehr.
  else if (closing) { const rl = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, key(`/api/rule-live/${closing}`)), 'utf8')); } catch { return null; } })(); if (rl?.live && !rl.final) await save(`/api/rule-live/${closing}`); }
  // MVP-Tipp: Regeln und aufgedeckte Tipps (nur angepfiffene Spieltage) vom Online-Tippdienst in kbl-mvp-tipps.json uebernehmen,
  // damit die App sie anzeigt und nach dem Spieltag auswertet. Verdeckte Tipps kommen hier nie an.
  if (TIPP_DIENST) {
    try {
      const r = await fetch(TIPP_DIENST + '/export', { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const remote = (await r.json()).days || {};
      const file = path.join(ROOT, 'kbl-mvp-tipps.json');
      let local = {}; try { local = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
      for (const [d, v] of Object.entries(remote)) {
        const rec = local[d] || (local[d] = {});
        if (v.rule) rec.rule = v.rule;
        if (v.tips) rec.tips = { ...(rec.tips || {}), ...v.tips };
      }
      fs.writeFileSync(file, JSON.stringify(local, null, 2));
      console.log('Tippdienst:', Object.keys(remote).length, 'Spieltage uebernommen');
    } catch (e) { failed.push(`Tippdienst /export (${e.message})`); }
  }
  if (MODE === 'full' || !have('/api/mvp-tipps/players')) await save('/api/mvp-tipps/players');
  // MVP-Tipp: Uebersicht, naechster Spieltag (nur wer getippt hat) und alle angepfiffenen Spieltage.
  const tipps = await save('/api/mvp-tipps');
  for (const d of (tipps?.days || []).map(x => x.day)) {
    const u = `/api/mvp-tipps/${d}`;
    if (archiviert(d) && have(u)) continue;
    // Nach Spielende einmal endgueltig nachladen (sonst bleibt der Spieltag bis 6:07 auf dem letzten Live-Stand ohne Auswertung).
    // Auch nach Spielende weiter, bis Kickbase den Spieltag abgeschlossen hat (kbFinal), sonst bleiben die Punkte direkt nach Abpfiff stehen.
    if (MODE === 'full' || d === live || d === tipps.next || !have(u) || notFinal(u)) await save(u);
    stampFinal(u, d);
  }
  // Transfers je Manager (Reiter "Transfers"): je Manager Verlauf und Kader. Im Live-Lauf hoechstens stuendlich neu.
  const transfersOld = () => { try { return !(Date.now() - Date.parse(JSON.parse(fs.readFileSync(path.join(DATA, key('/api/transfers')), 'utf8')).updatedAt) <= 3600e3); } catch { return true; } };
  if (MODE === 'full' || transfersOld()) await save('/api/transfers');
  // Ligenuebersicht (fuenf Kickbase-Wettbewerbe, Spielplan, Ergebnisse, Tabelle). Live-Lauf: wenn aelter als 15 Min. oder irgendwo ein Spiel laeuft.
  // Der Tippdienst liest daraus die Anstosszeiten fuer die Erinnerung 1 Std. vor Spieltagsbeginn.
  const ligenOld = () => { try { const l = JSON.parse(fs.readFileSync(path.join(DATA, key('/api/ligen')), 'utf8')); return !(Date.now() - Date.parse(l.updatedAt) <= 15 * 60e3) || l.leagues.some(x => x.days.some(d => d.matches.some(m => m.state === 'live'))); } catch { return true; } };
  if (MODE === 'full' || ligenOld()) {
    const r = await call('/api/ligen');
    if (r.status === 200 && r.body.leagues?.some(l => !l.error)) { fs.writeFileSync(path.join(DATA, key('/api/ligen')), JSON.stringify(r.body)); saved.push('/api/ligen'); }
    else failed.push(`/api/ligen (${r.status})`);
  }
  // Transfer-Pech-Radar: aendert sich nur nach abgeschlossenen Spieltagen, darum nur im Voll-Lauf (und wenn er fehlt).
  if (MODE === 'full' || !have('/api/transfer-pech')) await save('/api/transfer-pech');
  // Arena (Head-to-Head-Liga): Paarungen und Aufstellungen aus kbl-arena.json (vom PC, GitHub ist kein Arena-Mitglied),
  // Live-Punkte der Spieler rechnet der Server selbst. Live-Lauf: laufender und naechster Spieltag und Fehlendes.
  const arena = await save('/api/arena');
  for (const d of (arena?.days || []).map(x => x.day)) {
    const u = `/api/arena/${d}`;
    if (MODE === 'full' || d === live || d === arena.next || !have(u)) await save(u);
  }
  // Wackelkoepfe fuer das MVP-Rennen: Kopf aus dem Kickbase-Foto, auf dem Server ausgeschnitten (nur fehlende, CDN statt Kickbase-API).
  // Neue Version des Zuschnitts (HEAD_VERSION in server.js und mvp-tipp.js) = neuer Ordner, alte Ordner werden geloescht.
  try {
    const HV = 4, HEADS = path.join(SITE, 'heads'), dir = path.join(HEADS, 'v' + HV);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(HEADS)) if (/^v\d+$/.test(f) && f !== 'v' + HV) fs.rmSync(path.join(HEADS, f), { recursive: true, force: true });
    const failFile = path.join(dir, '_fehlt.json');
    let fehlt = {}; try { fehlt = JSON.parse(fs.readFileSync(failFile, 'utf8')); } catch {}
    const pl = JSON.parse(fs.readFileSync(path.join(DATA, key('/api/mvp-tipps/players')), 'utf8')).players || [];
    const get = async (u) => { const r = await fetch(BASE + u, { headers: { cookie }, signal: AbortSignal.timeout(30000) }); return r.ok ? Buffer.from(await r.arrayBuffer()) : (r.status === 404 ? null : Promise.reject(new Error('HTTP ' + r.status))); };
    let neu = 0, ohne = 0;
    for (const p of pl) {
      if (!p.img) continue;
      const f = path.join(dir, p.id + '.png');
      if (!fs.existsSync(f) && fehlt[p.id] !== p.img) {
        try { const b = await get('/api/mvp-tipps/head/' + p.id); if (b) { fs.writeFileSync(f, b); neu++; delete fehlt[p.id]; } else { fehlt[p.id] = p.img; ohne++; } } catch {}
      }
    }
    fs.writeFileSync(failFile, JSON.stringify(fehlt));
    console.log(`Koepfe: ${neu} neu, ${ohne} ohne erkennbaren Kopf`);
  } catch (e) { failed.push(`Koepfe (${e.message})`); }
  // Manager-Profilbilder fuer das Zeitraffer-Video (MVP-Tipp): das Kickbase-CDN erlaubt kein CORS, darum als eigene Dateien
  // unter site/faces/ (Dateiname = Name beim CDN, ein neues Profilbild bekommt dort einen neuen Namen).
  try {
    const FACES = path.join(SITE, 'faces'); fs.mkdirSync(FACES, { recursive: true });
    const us = JSON.parse(fs.readFileSync(path.join(DATA, key(`/api/ranking/${LEAGUE}`)), 'utf8')).us || [];
    // Arena-Boxring (pixelt die Profilbilder im Canvas): auch die Arena-Manager, die nicht in der Liga sind
    for (const f of fs.readdirSync(DATA).filter(f => /^arena(_\d+)?\.json$/.test(f))) {
      try { const a = JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); for (const m of [...(a.duels || []).flatMap(x => [x.a, x.b]), ...(a.table || [])]) if (m?.img) us.push({ uim: m.img }); } catch {}
    }
    let neu = 0;
    for (const u of us) {
      const m = /^(?:https?:\/\/kickbase\.b-cdn\.net\/)?\/?(user\/([\w.-]{1,80}))$/.exec(String(u.uim || ''));
      const f = m && path.join(FACES, m[2].replace(/\.(jpe|jpeg)$/i, '.jpg'));   // .jpe kennt nicht jeder Server als Bild
      if (!m || fs.existsSync(f)) continue;
      try { const r = await fetch('https://kickbase.b-cdn.net/' + m[1], { signal: AbortSignal.timeout(15000) }); if (r.ok) { fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); neu++; } } catch {}
    }
    console.log(`Manager-Bilder: ${neu} neu`);
  } catch (e) { failed.push(`Manager-Bilder (${e.message})`); }
  // Challenges: im Voll-Lauf laedt der Server sie gleich beim Start nach (Konto aus KBL_CHALLENGE_*, siehe server.js); darauf warten.
  for (let i = 0; MODE === 'full' && i < 120; i++) { const c = await call('/api/challenges'); if (c.status !== 200 || !c.body.running) break; await sleep(5000); }
  await save('/api/challenges');
  // Marktwerte als einfache Tabelle fuer Excel (site/marktwerte.html und .csv, Kevin-Wunsch 18.11.).
  try { const { marktwerteTabelle } = await import('./marktwerte-tabelle.mjs'); console.log('Marktwert-Tabelle:', marktwerteTabelle(SITE)); } catch (e) { console.log('Marktwert-Tabelle fehlgeschlagen:', e.message); }
  fs.writeFileSync(path.join(DATA, '_meta.json'), JSON.stringify({ exportedAt: new Date().toISOString(), mode: MODE, liveDay: live || null }));
  console.log(`Fertig (${MODE}): ${saved.length} gespeichert, ${failed.length} mit Fehler.`);
  if (failed.length) console.log('Fehler:\n  ' + failed.join('\n  '));
} catch (e) {
  console.error('Export abgebrochen:', e.message);
  process.exitCode = 1;
} finally { if (server.exitCode === null) { const done = new Promise(r => server.once('exit', r)); server.kill('SIGTERM'); await Promise.race([done, sleep(10000)]); } }
