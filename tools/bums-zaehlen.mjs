// Bumsungen eines Spieltags zählen: gleiche Rechnung wie bumsCounts/bumsStaticDerive in public/app.js (bei Änderungen beide anpassen).
// Genutzt von tools/spieltagsbericht.mjs und tools/alltime.mjs.
export const unclearKey = u => `${u.rule}:${u.managerId}:${u.playerId}`;
const PICK_TO_RULES = ['RK', 'BN', 'AH', 'TL', 'UM'];
const recvVerb = r => r === 'AH' ? 'kauft' : 'bekommt';
function todoPlayer(t) { const x = t.text || '', m = /bietet den MVP (.+) zum Verkauf an/.exec(x) || /gibt (.+) an einen Mitmanager ab/.exec(x) || /verkauft (.+?) \(/.exec(x) || /^verkauft (.+?) an den Markt/.exec(x) || /^gibt (.+?) an /.exec(x); return m ? m[1] : (t.to || [])[0]?.playerName || null; }
function todoPick(t) { if (t.rule === 'MM') return 'mm'; if (t.rule === 'DD') return t.options?.length ? 'dd' : null; if (PICK_TO_RULES.includes(t.rule)) return 'to'; return null; }
export const eligibleName = n => String(n || '').trim().toLowerCase() !== 't1000';
export function bumsCounts(d, checks) {
  const out = {}, idOf = new Map((d.plausibility || []).map(p => [p.manager, String(p.managerId)]));
  const blank = name => ({ name, count: 0, rules: {}, moves: [] });
  for (const p of (d.plausibility || [])) if (eligibleName(p.manager)) out[String(p.managerId)] = blank(p.manager);
  const add = (mid, name, rule, dir, text) => { mid = mid != null && mid !== '' ? String(mid) : idOf.get(name); if (!mid || !/^\d+$/.test(mid) || !name || !eligibleName(name)) return;
    const e = out[mid] || (out[mid] = blank(name)); e.count++; e.rules[rule] = (e.rules[rule] || 0) + 1; e.moves.push({ regel: rule, richtung: dir === 'i' ? 'bekommen' : 'abgegeben', text: String(text || '').slice(0, 200) }); };
  for (const t of (d.todos || [])) {
    if (checks?.[t.key]?.removed) continue;
    const tgt = checks?.[t.key]?.target || null, pk = todoPick(t), pl = todoPlayer(t);
    let to = (t.to || []).map(r => ({ ...r, playerName: pk === 'dd' && tgt ? tgt : r.playerName }));
    if (pk === 'to' && tgt) to = tgt === 'Markt' ? [] : [{ managerId: null, manager: tgt, playerName: pl }];
    const to0 = to[0], moved = to0?.playerName && ['DD', 'AH', 'RK', 'BN', 'TL', 'UM'].includes(t.rule) ? `${t.rule === 'AH' || t.rule === 'TL' && !t.passOn ? 'verkauft' : 'gibt'} ${to0.playerName} an ${to.map(r => r.manager).join(', ')}` : pk === 'to' && tgt === 'Markt' ? `verkauft ${pl || 'den Spieler'} an den Markt` : null;
    const mmTo = t.rule === 'MM' ? tgt : null;
    add(t.managerId, t.manager, t.rule, 'o', t.rule === 'MM' ? (mmTo ? `verteilt MM an ${mmTo}` : 'verteilt MM') : (moved || t.text));
    if (t.rule !== 'TL' || t.passOn) for (const r of to) add(r.managerId, r.manager, t.rule, 'i', `${recvVerb(t.rule)} ${r.playerName || 'einen Spieler'} von ${t.manager}`);
    if (mmTo) add(null, mmTo, 'MM', 'i', `bekommt MM von ${t.manager}: einen Spieler weniger aufstellen`);
  }
  for (const u of (d.autoEvents?.error ? [] : (d.autoEvents?.unclear || []))) {
    const g = checks?.[unclearKey(u)]?.target, pn = u.playerName || 'den Spieler';
    if (g === 'Entfällt') continue;
    if (!g) { add(u.managerId, u.manager, u.rule, 'o', `unklar: ${u.reason || ''}`); continue; }
    add(u.managerId, u.manager, u.rule, 'o', g === 'Markt' ? `verkauft ${pn} an den Markt` : `gibt ${pn} an ${g}`); if (g !== 'Markt') add(null, g, u.rule, 'i', `${recvVerb(u.rule)} ${pn} von ${u.manager}`);
  }
  return out;
}

// Online gesetzte Haken (Tippdienst) über die Haken aus der Datei mischen, neuerer Zeitstempel gewinnt (wie public/static-mode.js).
export const mergeChecks = (base, over) => { const out = { ...(base || {}) }; for (const [k, v] of Object.entries(over || {})) { const b = out[k]; if (b?.at && v?.at && b.at >= v.at) continue; if (v?.done) { const { done, target, removed, at } = v; out[k] = { done, at, ...(target ? { target } : {}), ...(removed ? { removed: true } : {}) }; } else delete out[k]; } return out; };
