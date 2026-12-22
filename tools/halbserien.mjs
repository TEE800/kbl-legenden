// Halbserien der Liga (Kevin 21.12.): genutzt vom Archiv (tools/archiv-sichern.mjs) und der Alltime-Übersicht (tools/alltime.mjs).
// Neue Halbserien hier anhängen. bis = letzter Spieltag der Halbserie, saison = Liga-Zählung („Saison 0“ = Rückrunde 2024/25,
// wie ligaSaison in public/transfers.js). name muss genau dem Namen der Halbserie im Reiter „Transfers“ entsprechen.
export const HALBSERIEN = [
  { id: 'hinrunde-2026-27', name: 'Hinrunde 2026/27', saison: 3, von: 1, bis: 14 },
];
// Liga-Zählung aus dem Namen („Hinrunde 2026/27“ → 3), gleiche Rechnung wie ligaSaison in public/transfers.js.
export const ligaSaison = name => { const m = /^(Hin|Rück)runde (\d{4})\//.exec(name || ''); if (!m) return null; const n = m[1] === 'Hin' ? 2 * (+m[2] - 2025) + 1 : 2 * (+m[2] - 2024); return n >= 0 ? n : null; };
// Alle Halbserien der laufenden Bundesliga-Saison in der App (Kevin 22.12.: nach dem Zurücksetzen beginnt alles neu, Spieltag 15 ist
// kein Weiterspielen): die eingetragenen plus die danach bis Spieltag 34. Punkte, Bumsungen und Tabelle zählen nur innerhalb einer Halbserie.
export function ligaHalbserien(season = '2026/27') {
  const list = HALBSERIEN.filter(h => h.name.endsWith(season)).map(({ name, saison, von, bis }) => ({ name, saison, von, bis })).sort((a, b) => a.von - b.von);
  const bis = list.at(-1)?.bis || 0;
  if (bis < 34) { const name = `${bis ? 'Rückrunde' : 'Hinrunde'} ${season}`; list.push({ name, saison: ligaSaison(name), von: bis + 1, bis: 34 }); }
  return list;
}
export const halbserieVon = (day, season) => { const l = ligaHalbserien(season); return l.find(h => day >= h.von && day <= h.bis) || l.at(-1); };
