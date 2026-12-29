// Aktuelle Bundesliga-Sperren vom DFB (Kevin 29.12.: Spieler mit mehr als einem Spiel Sperre werden nach jedem Spieltag weitergegeben,
// bis die Sperre abgelaufen ist; Liga-Abstimmung 02.12., 10:5). Kickbase kennt nur "gesperrt", nicht wie lange; die Länge steht nur hier.
// Läuft auf GitHub in seite.yml vor dem Export und schreibt kbl-sperren.json:
// {at, stand, urteile:[{name, verein, grund, spiele, noch, erst, stand, aktiv}]}. spiele = Länge laut Urteil; noch = Rest zum Datum stand
// ("noch zwei Meisterschaftsspiele"); erst = Datum, an dem das Urteil zum ersten Mal in der Liste stand. Alte Urteile bleiben stehen
// (aktiv false), damit ältere Spieltage gleich gerechnet werden. Die Zuordnung zu den Spielern macht server.js (sperreBis).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const URL_DFB = 'https://www.dfb.de/ueber-uns/verbandsrecht/sperren', FILE = 'kbl-sperren.json';
const ZAHL = { ein: 1, eins: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };
const MONAT = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
export function parseSperren(html) {
  const a = html.indexOf('id="bundesliga"'); if (a < 0) throw new Error('Abschnitt Bundesliga nicht gefunden');
  const e = html.indexOf('</section>', a), part = html.slice(a, e < 0 ? undefined : e);
  const s = /Stand:\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text(part)); if (!s) throw new Error('Stand nicht gefunden');
  const stand = `${s[3]}-${s[2].padStart(2, '0')}-${s[1].padStart(2, '0')}`, urteile = [];
  for (const [, row] of part.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(x => text(x[1])); if (c.length < 4 || !c[0]) continue;
    const m = /^(noch\s+)?(\S+)\s+Meisterschaftsspiel/i.exec(c[2]), n = m ? ZAHL[m[2].toLowerCase()] || Number(m[2]) || null : null;
    // Zeitsperren (z. B. Doping): "bis 14.11.2026", "bis einschließlich 14. November 2026"; alles andere bleibt offen (gilt, solange es in der Liste steht).
    const b = /bis\s+(?:zum\s+)?(?:einschließlich\s+)?(?:zum\s+)?(\d{1,2})\.\s*(\d{1,2}\.|[a-zä]+)\s*(\d{4})/i.exec(c[2]), mon = b && (parseInt(b[2], 10) || MONAT.indexOf(b[2].toLowerCase()) + 1);
    urteile.push({ name: c[0], verein: c[1], urteil: c[2], grund: c[3], ...(m?.[1] ? { noch: n } : { spiele: n }), ...(mon ? { bisDatum: `${b[3]}-${String(mon).padStart(2, '0')}-${b[1].padStart(2, '0')}` } : {}) });
  }
  return { stand, urteile };
}
export function mergeSperren(old, neu, at) {
  const list = (old?.urteile || []).map(u => ({ ...u })), seen = new Set();
  for (const u of neu.urteile) {
    const alt = list.find(x => x.aktiv && !seen.has(x) && x.name === u.name && x.grund === u.grund);
    if (alt) { seen.add(alt); Object.assign(alt, u, { stand: neu.stand }); if (u.spiele) delete alt.noch; }
    else { const x = { ...u, erst: neu.stand, stand: neu.stand, aktiv: true }; list.push(x); seen.add(x); }
  }
  for (const x of list) if (!seen.has(x)) x.aktiv = false;
  return { at, quelle: URL_DFB, stand: neu.stand, urteile: list };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const r = await fetch(URL_DFB, { headers: { 'User-Agent': 'kbl-legenden-app' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('DFB HTTP ' + r.status);
  const neu = parseSperren(await r.text());
  let old = null; try { old = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
  const out = mergeSperren(old, neu, new Date().toISOString());
  // Nur bei echten Änderungen schreiben (sonst bei jedem Lauf ein neuer Commit).
  if (JSON.stringify({ ...out, at: 0 }) !== JSON.stringify({ ...old, at: 0 })) fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n');
  console.log(`Sperren (DFB, Stand ${neu.stand}): ${neu.urteile.map(u => `${u.name} ${u.urteil}`).join('; ') || 'keine'}`);
}
