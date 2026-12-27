// Frühere Halbserien im BumsArchiv (Kevin-Wunsch 21.12.): Vor dem Zurücksetzen der Liga sichert tools/archiv-sichern.mjs
// die ganze Online-Seite einer Halbserie nach archiv/<id>/. Hier steht je Halbserie ein Link dorthin.
// Darunter die älteren, von Hand nachgetragenen Saisons aus data/alltime.json (öffnen den Reiter Alltime).
// Online aus archiv/index.json der Seite, am PC von GitHub Pages. In einer Archiv-Kopie selbst (window.KBL_ARCHIV) nichts.
(()=>{
 if(window.KBL_ARCHIV)return;
 const PAGES='https://tee800.github.io/kbl-legenden/';
 const base=window.KBL_STATIC?'':PAGES;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // Liga-Zählung „Saison N“ aus dem Namen, gleiche Rechnung wie ligaSaison in tools/halbserien.mjs und public/transfers.js.
 const ligaSaison=n=>{const m=/^(Hin|Rück)runde (\d{4})\//.exec(n||'');if(!m)return null;const v=m[1]==='Hin'?2*(+m[2]-2025)+1:2*(+m[2]-2024);return v>=0?v:null;};
 const fmt=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'})+' Uhr';};
 // Ältere Saisons ohne Archiv-Kopie (von Hand nachgetragen, Kevin-Wunsch 23.12.) öffnen die Saison im Reiter Alltime.
 const open=id=>{window.kblAlltimeSeason?.(id);const a=document.querySelector('[data-kbl-nav="alltime"]');if(a){window.kblAtKeep=true;a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));window.kblAtKeep=false;}window.scrollTo({top:0});};
 const render=(list,alt)=>{
  const el=document.getElementById('archivHalbserien');if(!el)return;
  if(!list.length&&!alt.length){el.innerHTML='';return;}
  el.innerHTML=`<div class="hs-box"><strong>📚 Frühere Halbserien</strong><p class="muted tiny" style="margin:4px 0 10px">Alles aus der Halbserie, so wie es am Ende stand: BumsArchiv, BumsTabelle, Spieltage, Profile, Berichte, MVP-Tipps.</p>${list.map(h=>`<a class="ghost hs-link" href="${esc(base)}archiv/${encodeURIComponent(h.id)}/#archiv"${base?' target="_blank" rel="noopener"':''}><b>${(h.saison??ligaSaison(h.name))!=null?`Saison ${esc(h.saison??ligaSaison(h.name))} · `:''}${esc(h.name)}</b> <span class="muted tiny">Spieltag ${esc(h.von)}–${esc(h.bis)} · ${h.fertig?'Stand '+esc(fmt(h.stand)):'wird noch bis zum Ende der BumsParade aktualisiert'}</span></a>`).join('')}${alt.length?`<p class="muted tiny hs-alt" style="margin-bottom:6px">Ältere Saisons (vor der BumsKI, von Hand nachgetragen): Tabelle und Bumsungen im Reiter Alltime.</p>${alt.map(s=>`<a class="ghost hs-link" href="#alltime" data-hs-at="${esc(s.id)}"><b>${s.saison!=null?`Saison ${esc(s.saison)} · `:''}${esc(s.name)}</b> <span class="muted tiny">${s.gespielt?esc(s.gespielt)+' Spieltage':''}${s.fehlt?.length?' · fehlt noch: '+esc(s.fehlt.join(', ')):''}</span></a>`).join('')}`:''}</div>`;
  el.querySelectorAll('[data-hs-at]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();open(a.dataset.hsAt);}));
 };
 const get=u=>fetch(base+u,{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
 Promise.all([get('archiv/index.json'),get('data/alltime.json')]).then(([ix,at])=>{
  const list=[...(ix?.halbserien||[])].reverse();
  const have=new Set(list.map(h=>h.id));
  const alt=(at?.saisons||[]).filter(s=>!s.laeuft&&!s.archiv&&!have.has(s.id)&&s.quelle!=='transfers').reverse();
  render(list,alt);
 });
})();
