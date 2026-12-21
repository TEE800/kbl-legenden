// Halbserien der Liga (Kevin 21.12.): genutzt vom Archiv (tools/archiv-sichern.mjs) und der Alltime-Übersicht (tools/alltime.mjs).
// Neue Halbserien hier anhängen. bis = letzter Spieltag der Halbserie, saison = Liga-Zählung („Saison 0“ = Rückrunde 2024/25,
// wie ligaSaison in public/transfers.js). name muss genau dem Namen der Halbserie im Reiter „Transfers“ entsprechen.
export const HALBSERIEN = [
  { id: 'hinrunde-2026-27', name: 'Hinrunde 2026/27', saison: 3, von: 1, bis: 14 },
];
// Liga-Zählung aus dem Namen („Hinrunde 2026/27“ → 3), gleiche Rechnung wie ligaSaison in public/transfers.js.
export const ligaSaison = name => { const m = /^(Hin|Rück)runde (\d{4})\//.exec(name || ''); if (!m) return null; const n = m[1] === 'Hin' ? 2 * (+m[2] - 2025) + 1 : 2 * (+m[2] - 2024); return n >= 0 ? n : null; };
