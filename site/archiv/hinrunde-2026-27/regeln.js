// Regeln von Hand bearbeiten (Kevin-Wunsch 02.12.): Der Admin ändert im Reiter „Regeln“ den Text direkt auf der Seite
// (Kacheln „auf einen Blick“ und ausführliche Regeln), ohne Claude. Gespeichert im Tippdienst (KV regeln, POST /regeln mit Admin-Code),
// alle sehen die Fassung sofort (GET /regeln), der Export legt sie zusätzlich in data/regeln.json (Ersatz, PC-App liest sie von GitHub).
// Ohne gespeicherte Fassung gilt der Text aus index.html. Gespeichertes HTML wird beim Anzeigen immer auf erlaubte Tags/Attribute gekürzt.
(()=>{
 const API=String(window.KBL_TIPP_API||'').replace(/\/+$/,'');
 const PAGES='https://tee800.github.io/kbl-legenden/data/regeln.json';
 const $=id=>document.getElementById(id);
 const body=$('rulesBody'),tools=$('rulesTools');
 if(!body||!tools)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const TAGS=new Set(['P','B','STRONG','I','EM','U','BR','UL','OL','LI','SPAN','DIV','H4','DETAILS','SUMMARY','DL','DT','DD','CODE']);
 const DROP=/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|TEMPLATE|NOSCRIPT|IMG|VIDEO|AUDIO|FORM|INPUT|TEXTAREA|SELECT|BUTTON|LINK|META)$/i;
 const ATTR={class:v=>/^[\w\s-]*$/.test(v),id:v=>/^regel-[\w-]+$/.test(v),'data-rule':v=>/^[\w-]+$/.test(v),role:v=>v==='button',tabindex:v=>v==='0'};
 function clean(html){
  const doc=new DOMParser().parseFromString('<div>'+String(html||'')+'</div>','text/html'),root=doc.body.firstElementChild;
  const walk=n=>{for(const c of [...n.childNodes]){
   if(c.nodeType===3)continue;
   if(c.nodeType!==1){c.remove();continue;}
   if(c.classList.contains('rg-ectl')||DROP.test(c.tagName)){c.remove();continue;}
   walk(c);
   if(!TAGS.has(c.tagName.toUpperCase())){c.replaceWith(...c.childNodes);continue;}
   for(const a of [...c.attributes])if(!ATTR[a.name]?.(a.value))c.removeAttribute(a.name);
  }};
  if(!root)return '';walk(root);return root.innerHTML.trim();
 }
 const hash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36);};
 const original=clean(body.innerHTML),basis=hash(original);
 let cur=null,editing=false,busy=false,msg='';
 const isAdmin=()=>!!(window.KBL_STATIC&&API&&window.kblHaken?.admin?.());
 const fmt=t=>{try{return new Date(t).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'})+' Uhr';}catch{return '';}};

 function show(){body.innerHTML=cur?.html?clean(cur.html):original;}
 function renderTools(){
  if(!window.KBL_STATIC||!API||!window.kblHaken?.on){tools.hidden=true;return;}
  let h='';
  if(editing){
   h=`<div class="rg-tbar"><button type="button" class="gold" data-rg="save"${busy?' disabled':''}>💾 Speichern</button><button type="button" class="ghost" data-rg="cancel">✕ Abbrechen</button><button type="button" class="ghost" data-rg="bold" title="Markierten Text fett machen"><b>F</b> Fett</button><button type="button" class="ghost" data-rg="new">＋ Neue Regel</button></div>
    <p class="muted tiny">Text direkt antippen und ändern. Enter = neue Zeile. ✕ an einer Kachel bzw. 🗑 an einer Regel löscht sie. Gespeichert sehen es sofort alle.</p>`;
  }else if(isAdmin()){
   const hand=!!cur?.html,alt=hand&&cur.basis&&cur.basis!==basis;
   h=`<div class="rg-tbar"><button type="button" class="gold" data-rg="edit">✏️ Regeln bearbeiten</button>${cur?.hasPrev?'<button type="button" class="ghost" data-rg="prev" title="Die Fassung vor dem letzten Speichern wiederherstellen">↶ Vorherige Fassung</button>':''}${hand?'<button type="button" class="ghost" data-rg="orig" title="Deine Änderungen verwerfen und den Text aus dem Programm zeigen">↺ Programmfassung</button>':''}</div>
    ${hand?`<p class="muted tiny">Von Hand geändert am ${esc(fmt(cur.at))}.${alt?' ⚠️ Die Regeln im Programm wurden danach geändert; sichtbar ist weiter deine Fassung. „↺ Programmfassung“ zeigt die neue.':''}</p>`:''}`;
  }else{
   h=`<div class="rg-tbar"><button type="button" class="ghost" data-haken-login>🔑 Regeln bearbeiten (Admin)</button></div>`;
  }
  if(msg)h+=`<p class="tiny rg-msg">${esc(msg)}</p>`;
  tools.innerHTML=h;tools.hidden=false;tools.classList.toggle('rg-sticky',editing);
  if(editing){const top=Math.max(0,...[...document.querySelectorAll('.topbar,.push-hint')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect().height+(parseFloat(getComputedStyle(e).top)||0)));tools.style.top=top+'px';}else tools.style.top='';
 }
 const ctlDetails=()=>`<span class="rg-ectl" contenteditable="false"><button type="button" class="ghost" data-rg-del="rule">🗑 Regel löschen</button></span>`;
 const ctlCard=()=>`<span class="rg-ectl rg-x" contenteditable="false" data-rg-del="card" title="Kachel löschen">✕</span>`;
 function startEdit(){
  editing=true;msg='';
  body.contentEditable='true';body.classList.add('rg-editing','kbl-no-swipe');
  body.querySelectorAll('details').forEach(d=>{d.open=true;d.querySelector(':scope>summary')?.insertAdjacentHTML('afterend',ctlDetails());});
  body.querySelectorAll('.rg-card').forEach(c=>c.insertAdjacentHTML('beforeend',ctlCard()));
  renderTools();
 }
 function stopEdit(){editing=false;body.contentEditable='false';body.removeAttribute('contenteditable');body.classList.remove('rg-editing','kbl-no-swipe');show();renderTools();}
 async function post(payload){
  const r=await fetch(API+'/regeln',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,adminCode:localStorage.getItem('kbl-admin-haken')||''})});
  const d=await r.json().catch(()=>({}));
  if(r.status===403)window.kblHaken?.logout?.();
  if(!r.ok)throw Error(d.error||'Tippdienst nicht erreichbar.');
  return d.regeln||null;
 }
 async function act(a){
  if(busy)return;
  if(a==='edit')return startEdit();
  if(a==='cancel'){if(confirm('Änderungen verwerfen?'))stopEdit();return;}
  if(a==='bold'){document.execCommand('bold');return;}
  if(a==='new'){
   const code=(prompt('Kürzel der neuen Regel (z. B. XY):')||'').trim();if(!code)return;
   if(!/^[A-Za-zÄÖÜäöü0-9]{1,8}$/.test(code)){alert('Bitte nur Buchstaben/Ziffern, höchstens 8 Zeichen.');return;}
   const id=code.replace(/[ÄÖÜäöü]/g,c=>({Ä:'Ae',Ö:'Oe',Ü:'Ue',ä:'ae',ö:'oe',ü:'ue'}[c]));
   if($('regel-'+id)){alert('Diese Regel gibt es schon.');return;}
   const name=(prompt('Name der Regel:')||'').trim()||'Neue Regel';
   const grids=body.querySelectorAll('.rg-grid'),grid=grids[grids.length-1];
   grid?.insertAdjacentHTML('beforeend',`<div class="rg-card" role="button" tabindex="0" data-rule="${esc(id)}"><span class="bums-rule bums-r-${esc(id)}">${esc(code)}</span><span class="rg-txt"><b>${esc(name)}</b><span class="rg-if">Auslöser</span><span class="rg-then">Folge</span></span>${ctlCard()}</div>`);
   body.insertAdjacentHTML('beforeend',`<details class="acc-group rule-item" id="regel-${esc(id)}" open><summary><span class="bums-rule bums-r-${esc(id)}">${esc(code)}</span> ${esc(name)}</summary>${ctlDetails()}<div class="acc-sub"><p>Hier die Regel beschreiben.</p></div></details>`);
   $('regel-'+id)?.scrollIntoView({behavior:'smooth',block:'center'});return;
  }
  const run=async(payload,ok)=>{busy=true;renderTools();try{cur=await post(payload);msg=ok;if(editing){editing=false;body.removeAttribute('contenteditable');body.classList.remove('rg-editing','kbl-no-swipe');}show();}catch(e){alert(e.message);}busy=false;renderTools();};
  if(a==='save'){
   const html=clean(body.innerHTML);
   if(!html){alert('Die Regeln sind leer, so wird nichts gespeichert.');return;}
   if(html.length>200000){alert('Der Text ist zu lang.');return;}
   return run({action:'speichern',html,basis},'✅ Gespeichert. Alle sehen die neue Fassung sofort.');
  }
  if(a==='prev'&&confirm('Die Fassung vor dem letzten Speichern wiederherstellen?'))return run({action:'zurueck'},'↶ Vorherige Fassung wiederhergestellt.');
  if(a==='orig'&&confirm('Deine Änderungen verwerfen und die Programmfassung zeigen? (Mit „↶ Vorherige Fassung“ kommst du zurück.)'))return run({action:'original'},'↺ Programmfassung wird angezeigt.');
 }
 tools.addEventListener('click',e=>{const b=e.target.closest('[data-rg]');if(b){e.preventDefault();act(b.dataset.rg);}});
 tools.addEventListener('mousedown',e=>{if(e.target.closest('[data-rg="bold"]'))e.preventDefault();}); // Markierung behalten
 // Im Bearbeiten: Klicks auf Kacheln/Überschriften öffnen nichts, Löschen-Knöpfe.
 body.addEventListener('click',e=>{
  if(!editing)return;
  const del=e.target.closest('[data-rg-del]');
  if(del){e.preventDefault();e.stopPropagation();
   if(del.dataset.rgDel==='card'){const c=del.closest('.rg-card');if(c&&confirm('Diese Kachel löschen?'))c.remove();}
   else{const d=del.closest('details');if(d&&confirm('Diese Regel ganz löschen?'))d.remove();}
   return;}
  if(e.target.closest('summary,[data-rule]')){e.preventDefault();e.stopPropagation();}
 },true);
 body.addEventListener('keydown',e=>{if(editing&&(e.key==='Enter'||e.key===' '))e.stopPropagation();},true);
 body.addEventListener('keyup',e=>{if(editing&&e.key===' '&&e.target.closest?.('summary'))e.preventDefault();},true);
 body.addEventListener('paste',e=>{if(!editing)return;e.preventDefault();const t=(e.clipboardData||window.clipboardData)?.getData('text/plain')||'';document.execCommand('insertText',false,t);});
 window.addEventListener('beforeunload',e=>{if(editing){e.preventDefault();e.returnValue='';}});
 window.addEventListener('kbl-admin',()=>{if(!isAdmin()&&editing)stopEdit();else renderTools();});

 async function load(){
  const urls=[];if(window.KBL_STATIC&&API)urls.push(API+'/regeln');urls.push(window.KBL_STATIC?'data/regeln.json':PAGES);
  for(const u of urls){
   try{const r=await fetch(u,{cache:'no-store'});if(!r.ok)continue;const d=await r.json();cur=d?.regeln||null;break;}catch{}
  }
  if(!editing)show();renderTools();
 }
 renderTools();load();
 window.kblRegelnReload=load;
})();
