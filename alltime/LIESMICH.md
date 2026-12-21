# Alltime-Übersicht: frühere Halbserien nachtragen

Die Alltime-Übersicht (Reiter „Alltime“) zählt alle Halbserien der Liga zusammen. Halbserien, die die App selbst erlebt hat
(ab Hinrunde 2026/27), rechnet `tools/alltime.mjs` aus dem Halbserien-Archiv. Transfers kennt Kickbase schon ab Dezember 2024.
Punkte, Platzierungen und Bumsungen der Halbserien davor gibt es in Kickbase nicht mehr; sie kommen von Hand hierher.

Je Halbserie eine Datei `alltime/saisons/<name>.json`, z. B. `rueckrunde-2025-26.json`. Dateien mit `_` am Anfang werden nicht gelesen
(`_vorlage.json` ist die Vorlage). `name` muss genau wie im Reiter „Transfers“ heißen („Rückrunde 2024/25“, „Hinrunde 2025/26“,
„Rückrunde 2025/26“), dann werden die Transfers dazugemischt. Nur `name` je Manager ist Pflicht, alles andere darf fehlen
(nie raten: was fehlt, zeigt die App als „–“ und zählt es nicht mit). `id` = Kickbase-Manager-ID, damit Umbenennungen zusammenpassen
(ohne `id` wird über den Namen zugeordnet). Ohne `platz` rechnet die App den Platz aus den Punkten.

Felder je Manager: `name`, `id`, `platz`, `punkte`, `spieltage`, `spieltagssiege`, `spieltagsletzter`, `besterSpieltag`, `bumsungen`,
`weisseWesten`, `regeln` (z. B. `{"BD": 3, "DD": 2}`), `mvpVolltreffer`, `mvpBesterTipper`, `ausgestiegen` (true = am Ende nicht mehr dabei).

Gleicher Name wie eine Halbserie, die die App selbst rechnet: Dann werden nur Manager ergänzt, die dort fehlen (z. B. Meister in der
Hinrunde 2026/27, Kickbase hat ihn nach dem Austritt aus allen Ranglisten gelöscht).
