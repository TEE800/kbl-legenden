// Frühere Halbserien im BumsArchiv (Kevin-Wunsch 21.12.): Vor dem Zurücksetzen der Liga sichert tools/archiv-sichern.mjs
// die ganze Online-Seite einer Halbserie nach archiv/<id>/. Hier steht je Halbserie ein Link dorthin.
// Online aus archiv/index.json der Seite, am PC von GitHub Pages. In einer Archiv-Kopie selbst (window.KBL_ARCHIV) nichts.
(()=>{
 if(window.KBL_ARCHIV)return;
 const PAGES='https://tee800.github.io/kbl-legenden/';
 const base=window.KBL_STATIC?'':PAGES;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'})+' Uhr';};
 const render=list=>{
  const el=document.getElementById('archivHalbserien');if(!el)return;
  if(!list.length){el.innerHTML='';return;}
  el.innerHTML=`<div class="hs-box"><strong>📚 Frühere Halbserien</strong><p class="muted tiny" style="margin:4px 0 10px">Alles aus der Halbserie, so wie es am Ende stand: BumsArchiv, BumsTabelle, Spieltage, Profile, Berichte, MVP-Tipps.</p>${list.map(h=>`<a class="ghost hs-link" href="${esc(base)}archiv/${encodeURIComponent(h.id)}/#archiv"${base?' target="_blank" rel="noopener"':''}><b>${esc(h.name)}</b> <span class="muted tiny">Spieltag ${esc(h.von)}–${esc(h.bis)} · ${h.fertig?'Stand '+esc(fmt(h.stand)):'wird noch bis zum Ende der BumsParade aktualisiert'}</span></a>`).join('')}</div>`;
 };
 fetch(base+'archiv/index.json',{cache:'no-store'}).then(r=>r.ok?r.json():{halbserien:[]}).then(j=>render([...(j.halbserien||[])].reverse())).catch(()=>{});
})();
