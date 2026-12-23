// Alltime (Kevin-Wunsch 21.12.): Punkte, Bumsungen und Statistiken über alle Halbserien der Liga.
// Daten: data/alltime.json von tools/alltime.mjs (online direkt, am PC von GitHub Pages). Halbserien der App kommen aus dem
// Halbserien-Archiv, frühere von Hand (alltime/saisons/*.json), Transfers aus dem Kickbase-Verlauf. Nie raten: Fehlt ein Wert
// in einer Halbserie, zählt er dort nicht und die Spalte sagt, aus wie vielen Halbserien die Zahl stammt.
// Feste Regel: Alle Klappbereiche starten zu (kblCollapseView).
(()=>{
 const root=document.getElementById('alltimeContent');if(!root)return;
 const PAGES='https://tee800.github.io/kbl-legenden/';
 const url=(window.KBL_STATIC?'':PAGES)+'data/alltime.json';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>n==null?'–':Number(n).toLocaleString('de-DE');
 const mio=n=>n==null?'–':(n>0?'+':'')+(n/1e6).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})+' Mio';
 const has=v=>v!=null&&Number.isFinite(Number(v));
 let data=null,mitLaufend=true,sel=null; // sel = gewählte einzelne Saison (Kevin-Wunsch 23.12.)
 const key=m=>m.id?String(m.id):'n:'+String(m.name).toLowerCase();
 const who=(name,id)=>window.kblMgrName?window.kblMgrName(name,'',id):esc(name);
 const sName=s=>`${s.saison!=null?`Saison ${s.saison} · `:''}${s.name}`;
 const medal=p=>p===1?'🥇':p===2?'🥈':p===3?'🥉':'';
 // Gleichstand = alle (Liga-Regel)
 const top=(rows,val,lo)=>{const v=rows.filter(r=>has(val(r)));if(!v.length)return null;const m=lo?Math.min(...v.map(val)):Math.max(...v.map(val));return{m,who:v.filter(r=>val(r)===m)};};
 const ranked=(rows,val)=>{const out=[];rows.forEach((r,i)=>out.push(i&&val(r)===val(rows[i-1])?out[i-1]:i+1));return out;};

 function seasons(){return (data?.saisons||[]).filter(s=>mitLaufend||!s.laeuft);}
 // Je Person über alle Halbserien zusammenzählen
 function people(){
  const P=new Map();
  for(const s of seasons())for(const m of s.manager){
   const k=key(m);let p=P.get(k);
   if(!p)P.set(k,p={key:k,id:m.id||null,name:data.manager?.[m.id]?.name||m.name,rows:[]});
   p.rows.push({s,m});
  }
  for(const p of P.values()){
   const R=p.rows,sum=f=>{const v=R.map(r=>r.m[f]).filter(has);return v.length?v.reduce((a,b)=>a+Number(b),0):null;},cnt=f=>R.filter(r=>has(r.m[f])).length;
   const pts=R.filter(r=>has(r.m.punkte));
   p.punkte=sum('punkte');p.punkteN=pts.length;
   // Ø pro Spieltag: gerechnete Halbserien aus den Tagespunkten, von Hand nachgetragene aus Punkte / Spieltage.
   const st=R.map(r=>has(r.m.tagSumme)&&r.m.spieltage>0?[r.m.tagSumme,r.m.spieltage]:has(r.m.punkte)&&has(r.m.spieltage)&&r.m.spieltage>0?[r.m.punkte,r.m.spieltage]:null).filter(Boolean);
   p.schnitt=st.length?Math.round(st.reduce((a,x)=>a+x[0],0)/st.reduce((a,x)=>a+x[1],0)):null;
   // Titel, Podest, Platz-Schnitt nur aus beendeten Halbserien (ein Zwischenstand ist kein Titel).
   const pl=R.filter(r=>has(r.m.platz)&&!r.m.ausgestiegen&&!r.s.laeuft);
   p.titel=pl.filter(r=>r.m.platz===1).length;p.platzN=pl.length;
   p.bester=pl.length?Math.min(...pl.map(r=>r.m.platz)):null;
   p.oPlatz=pl.length?Math.round(10*pl.reduce((a,r)=>a+r.m.platz,0)/pl.length)/10:null;
   p.laterne=pl.filter(r=>r.m.platz===Math.max(...r.s.manager.filter(x=>has(x.platz)&&!x.ausgestiegen).map(x=>x.platz))).length;
   p.podest=pl.filter(r=>r.m.platz<=3).length;
   p.siege=sum('siege');p.siegeN=cnt('siege');p.letzter=sum('letzter');
   p.bums=sum('bums');p.bumsN=cnt('bums');p.bumsTage=R.filter(r=>has(r.m.bums)).reduce((a,r)=>a+(r.m.bumsTage||0),0);
   p.westen=sum('westen');p.mvpVoll=sum('mvpVoll');p.mvpBest=sum('mvpBest');
   p.regeln={};for(const r of R)for(const[k,v]of Object.entries(r.m.regeln||{}))p.regeln[k]=(p.regeln[k]||0)+v;
   const tr=R.filter(r=>r.m.tr&&has(r.m.tr.g));p.trG=tr.length?tr.reduce((a,r)=>a+r.m.tr.g,0):null;p.trN=tr.length;
   p.trK=sum2(R,'k');p.trV=sum2(R,'v');
   p.saisons=new Set(R.filter(r=>!r.m.nurTransfers||r.m.tr).map(r=>r.s.name)).size;
   const days=R.flatMap(r=>(r.m.tage||[]).map(t=>({s:r.s,d:t[0],p:t[1],pl:t[2],b:t[3]})));
   const hand=R.filter(r=>has(r.m.besterSpieltag)).map(r=>({s:r.s,d:null,p:r.m.besterSpieltag}));
   p.days=days;p.best=[...days.filter(x=>x.pl!=null),...hand].sort((a,b)=>b.p-a.p)[0]||null;
  }
  return [...P.values()];
 }
 const sum2=(R,f)=>{const v=R.map(r=>r.m.tr?.[f]).filter(has);return v.length?v.reduce((a,b)=>a+b,0):null;};
 const names=list=>list.map(p=>who(p.name,p.id)).join(', ');
 const card=(title,t,unit,desc,shame)=>t?`<article class="hall-card${shame?' shame':''}"><div class="hall-title">${title}</div><div class="hall-value">${typeof unit==='function'?unit(t.m):fmt(t.m)+(unit||'')}</div><div class="hall-names">${names(t.who)}</div>${desc?`<div class="hall-desc">${desc}</div>`:''}</article>`:'';
 const sub=(p,n,f)=>n&&n<seasons().filter(f).length?` <span class="muted tiny" title="Nur aus ${n} Halbserie(n), in den anderen fehlt der Wert">(${n})</span>`:'';

 function seasonBar(){
  const all=data.saisons||[];
  const icon=s=>s.laeuft?'⏳':s.quelle==='app'?'✅':s.quelle==='hand'?'📝':'💶';
  const tip=s=>s.laeuft?'läuft noch':s.quelle==='app'?'von der BumsKI gerechnet':s.quelle==='hand'?'von Hand nachgetragen':'nur Transfers, Punkte fehlen noch';
  const lauf=all.some(s=>s.laeuft);
  return `<div class="at-seasons">${sel?`<button type="button" class="at-chip at-all" data-at-s="">← Alle Saisons</button>`:''}${all.map(s=>`<button type="button" class="at-chip${s.laeuft&&!mitLaufend&&!sel?' at-off':''}${sel===s.id?' at-sel':''}" data-at-s="${esc(s.id)}" title="${esc(tip(s))}">${icon(s)} ${esc(sName(s))}${s.gespielt?` <span class="muted tiny">${s.gespielt} ST</span>`:''}</button>`).join('')}</div>
  <p class="muted tiny" style="margin:6px 0 0">${sel?'Antippen wechselt die Saison.':'Saison antippen = nur diese Saison ansehen.'} ✅ von der BumsKI gerechnet · 📝 von Hand nachgetragen · 💶 nur Transfers (Punkte und Bumsungen fehlen noch) · ⏳ läuft noch</p>
  ${lauf&&!sel?`<label class="at-toggle"><input type="checkbox" id="atLaufend"${mitLaufend?' checked':''}> Laufende Halbserie mitzählen</label>`:''}`;
 }
 function tiles(P){
  const pts=P.filter(p=>p.punkteN);
  const t=[
   card('🏆 REKORDMEISTER',top(P.filter(p=>p.platzN),p=>p.titel),'×','Halbserien als Erster'),
   card('📈 EWIGER PUNKTEKÖNIG',top(pts,p=>p.punkte),' Pkt.','Punkte aller Halbserien'),
   card('🥇 MEISTE SPIELTAGSSIEGE',top(P,p=>p.siege),'×'),
   card('🚀 BESTER SPIELTAG ALLER ZEITEN',top(P.filter(p=>p.best),p=>p.best.p),' Pkt.',(()=>{const b=top(P.filter(p=>p.best),p=>p.best.p);return b?b.who.map(p=>p.best.d?`ST ${p.best.d}, ${esc(p.best.s.name)}`:esc(p.best.s.name)).join(' · '):'';})()),
   card('🧜‍♀️ MEISTE WEISSE WESTEN',top(P,p=>p.westen),'×','Spieltage ohne Bumsung'),
   card('💶 BESTER HÄNDLER',top(P,p=>p.trG),mio,'Gewinn/Verlust verkaufter Spieler, alle Halbserien'),
   card('⛺ EWIGER BUMSKÖNIG',top(P,p=>p.bums),'×','Bumsungen aller Halbserien','shame'),
   card('🥄 MEISTE HOLZLÖFFEL',top(P,p=>p.letzter),'×','Spieltagsletzter','shame'),
   card('🏮 MEISTE ROTE LATERNEN',top(P.filter(p=>p.laterne),p=>p.laterne),'×','Halbserien als Letzter','shame'),
   card('💸 SCHLECHTESTER HÄNDLER',top(P,p=>p.trG,true),mio,'Gewinn/Verlust verkaufter Spieler, alle Halbserien','shame'),
  ].join('');
  return `<div class="hall-grid" style="margin:16px 0 6px">${t}</div>`;
 }
 const det=(title,pill,body)=>`<details class="acc-group at-group"><summary>${title}${pill?` <span class="pts-sub">${pill}</span>`:''}</summary><div class="acc-sub">${body}</div></details>`;
 function table(P){
  const rows=P.filter(p=>p.punkteN).sort((a,b)=>b.punkte-a.punkte),rk=ranked(rows,p=>p.punkte);
  if(!rows.length)return det('🏆 Ewige Tabelle','',`<p class="muted">Noch keine Halbserie mit Punkten.</p>`);
  const f=s=>s.manager.some(m=>has(m.punkte));
  return det('🏆 Ewige Tabelle','Punkte aller Halbserien',`<div class="tablewrap"><table><thead><tr><th>PL.</th><th>MANAGER</th><th class="right" title="Halbserien mit Punkten">HS</th><th class="right">PUNKTE</th><th class="right" title="Punkte pro Spieltag">Ø ST</th><th class="right" title="Halbserien als Erster">🏆</th><th class="right" title="Platz 1 bis 3 einer Halbserie">PODEST</th><th class="right" title="Bester Platz einer Halbserie">BESTER</th><th class="right" title="Durchschnittlicher Platz">Ø PL.</th><th class="right" title="Spieltagssiege">SIEGE</th><th class="right" title="Spieltagsletzter">🥄</th></tr></thead><tbody>${rows.map((p,i)=>`<tr><td>${rk[i]}.</td><td>${who(p.name,p.id)}</td><td class="right">${p.punkteN}</td><td class="right"><b>${fmt(p.punkte)}</b></td><td class="right">${fmt(p.schnitt)}</td><td class="right">${p.titel||'–'}</td><td class="right">${p.podest||'–'}</td><td class="right">${p.bester?p.bester+'.':'–'}</td><td class="right">${p.oPlatz!=null?p.oPlatz.toLocaleString('de-DE'):'–'}</td><td class="right">${p.siege!=null?p.siege:'–'}${sub(p,p.siegeN,s=>s.manager.some(m=>has(m.siege)))}</td><td class="right">${p.letzter!=null?p.letzter:'–'}</td></tr>`).join('')}</tbody></table></div>
  <p class="muted tiny">Zählt nur Halbserien, in denen die Punkte bekannt sind (Spalte HS). Wer weniger Halbserien gespielt hat, steht dadurch weiter unten: Ø ST vergleicht fair.${seasons().some(s=>!f(s))?` Noch ohne Punkte: ${seasons().filter(s=>!f(s)).map(s=>esc(s.name)).join(', ')}.`:''}</p>`);
 }
 const RULES=['BD','DD','MM','AH','RK','BN','UM','EZ','TL','ErzAb','FV','HuHo'];
 function bumsTable(P){
  const rows=P.filter(p=>p.bumsN).sort((a,b)=>b.bums-a.bums||a.name.localeCompare(b.name)),rk=ranked(rows,p=>p.bums);
  if(!rows.length)return det('⛺ Ewige BumsTabelle','',`<p class="muted">Noch keine Halbserie mit Bumsungen.</p>`);
  const rl=p=>RULES.filter(r=>p.regeln[r]).map(r=>`<span class="at-rule">${r} ${p.regeln[r]}</span>`).join(' ');
  return det('⛺ Ewige BumsTabelle','Bumsungen aller Halbserien',`<div class="tablewrap"><table><thead><tr><th>PL.</th><th>MANAGER</th><th class="right">BUMSUNGEN</th><th class="right" title="Spieltage mit Bumsungs-Zählung">ST</th><th class="right" title="Bumsungen pro Spieltag">Ø</th><th class="right" title="Spieltage ohne Bumsung">🧜‍♀️</th><th>REGELN</th></tr></thead><tbody>${rows.map((p,i)=>`<tr><td>${rk[i]}.</td><td>${who(p.name,p.id)}</td><td class="right"><b>${p.bums}</b>${sub(p,p.bumsN,s=>s.manager.some(m=>has(m.bums)))}</td><td class="right">${p.bumsTage||'–'}</td><td class="right">${p.bumsTage?(p.bums/p.bumsTage).toLocaleString('de-DE',{maximumFractionDigits:2}):'–'}</td><td class="right">${p.westen!=null?p.westen:'–'}</td><td class="at-rules">${rl(p)||'<span class="muted">–</span>'}</td></tr>`).join('')}</tbody></table></div><p class="muted tiny">Wie in der BumsTabelle: Abgeber und Empfänger zählen je eine Bumsung, entfernte Strafen nicht.</p>`);
 }
 function seasonCards(){
  const list=[...seasons()].reverse();
  return det('📅 Halbserien im Überblick',`${list.length}`,`<div class="at-sgrid">${list.map(seasonCard).join('')}</div>`);
 }
 function seasonCard(s){
   const M=s.manager.filter(m=>!m.ausgestiegen),pl=M.filter(m=>has(m.platz)).sort((a,b)=>a.platz-b.platz);
   const nm=arr=>arr.map(m=>who(data.manager?.[m.id]?.name||m.name,m.id)).join(', ');
   const best=(f,lo)=>{const t=top(s.manager,f,lo);return t&&t.m!=null?t:null;};
   const line=(l,v)=>v?`<div class="at-line"><span class="muted">${l}</span> ${v}</div>`:'';
   const lastP=pl.length?pl[pl.length-1].platz:null;
   const bk=best(m=>m.bums),ww=best(m=>m.westen),bt=best(m=>m.mvpBest),ht=best(m=>m.tr?.g);
   const bd=s.manager.flatMap(m=>(m.tage||[]).filter(t=>t[2]!=null).map(t=>({m,d:t[0],p:t[1]}))).sort((a,b)=>b.p-a.p);
   const bdTop=bd.filter(x=>x.p===bd[0]?.p);
   return `<article class="at-season"><div class="at-shead"><b>${esc(sName(s))}</b>${s.laeuft?' <span class="pill">läuft</span>':''}${s.gespielt?` <span class="muted tiny">${s.gespielt} Spieltage</span>`:''}</div>
    ${pl.length?[1,2,3].map(k=>line(medal(k),nm(pl.filter(m=>m.platz===k)).replace(/^$/,'')+(pl.find(m=>m.platz===k)&&has(pl.find(m=>m.platz===k).punkte)?` <span class="muted tiny">${fmt(pl.find(m=>m.platz===k).punkte)} Pkt.</span>`:''))).join('')+line('🏮',lastP>3?nm(pl.filter(m=>m.platz===lastP)):''):'<p class="muted tiny" style="margin:6px 0">Platzierungen fehlen noch.</p>'}
    ${line('🚀 Bester Spieltag',bdTop.length?`${nm(bdTop.map(x=>x.m))} ${fmt(bdTop[0].p)} <span class="muted tiny">(ST ${[...new Set(bdTop.map(x=>x.d))].join(', ')})</span>`:'')}
    ${line('⛺ Bumskönig',bk&&bk.m>0?`${nm(bk.who)} ${bk.m}×`:'')}
    ${line('🧜‍♀️ Meiste Weiße Westen',ww&&ww.m>0?`${nm(ww.who)} ${ww.m}×`:'')}
    ${line('🎯 Bester MVP-Tipper',bt&&bt.m>0?`${nm(bt.who)} ${bt.m}×`:'')}
    ${line('💶 Bester Händler',ht?`${nm(ht.who)} ${mio(ht.m)}`:'')}
    ${s.fehlt?.length?`<div class="muted tiny" style="margin-top:6px">Fehlt noch: ${esc(s.fehlt.join(', '))}</div>`:''}
    ${s.hinweis?`<div class="muted tiny" style="margin-top:6px">${esc(s.hinweis)}</div>`:''}
    ${s.archiv?`<a class="ghost hs-link" style="margin-top:8px" href="${esc((window.KBL_STATIC?'':PAGES)+s.archiv)}#archiv"${window.KBL_STATIC?'':' target="_blank" rel="noopener"'}>📚 Ganze Halbserie im Archiv ansehen</a>`:''}
   </article>`;
 }
 const cur=p=>p.rows.find(r=>r.s.laeuft)?.m.platz??null;
 function matrix(P){
  const S=seasons().filter(s=>s.manager.some(m=>has(m.platz)));if(!S.length)return '';
  const rows=P.filter(p=>p.rows.some(r=>has(r.m.platz))).sort((a,b)=>(a.oPlatz??99)-(b.oPlatz??99)||b.titel-a.titel||(cur(a)??99)-(cur(b)??99));
  const cell=(p,s)=>{const r=p.rows.find(x=>x.s===s);if(!r)return '<td class="center muted">·</td>';if(r.m.ausgestiegen)return '<td class="center muted" title="ausgestiegen">aus</td>';return `<td class="center${s.laeuft?' muted':''}">${has(r.m.platz)?(s.laeuft?r.m.platz+'.':`${medal(r.m.platz)||r.m.platz+'.'}`):'–'}</td>`;};
  return det('📊 Platzierungen je Halbserie','',`<div class="tablewrap"><table><thead><tr><th>MANAGER</th>${S.map(s=>`<th class="center" title="${esc(s.name)}">${s.saison!=null?'S'+s.saison:esc(s.name)}</th>`).join('')}<th class="right">Ø PL.</th></tr></thead><tbody>${rows.map(p=>`<tr><td>${who(p.name,p.id)}</td>${S.map(s=>cell(p,s)).join('')}<td class="right">${p.oPlatz!=null?p.oPlatz.toLocaleString('de-DE'):'–'}</td></tr>`).join('')}</tbody></table></div><p class="muted tiny">${S.map(s=>`S${s.saison} = ${esc(s.name)}`).join(' · ')}. · = nicht dabei. Grau = Zwischenstand der laufenden Halbserie, zählt nicht für Ø PL.</p>`);
 }
 function records(P){
  const days=P.flatMap(p=>p.days.filter(x=>x.pl!=null).map(x=>({...x,p:x.p,who:p})));
  if(!days.length)return '';
  const list=(arr,f,unit)=>`<ol class="at-rec">${arr.map(x=>`<li>${who(x.who.name,x.who.id)} <b>${fmt(f(x))}${unit}</b> <span class="muted tiny">ST ${x.d} · ${esc(x.s.name)}</span></li>`).join('')}</ol>`;
  const cut=(arr,f)=>{const s=[...arr].sort((a,b)=>f(b)-f(a));const lim=s[9]?f(s[9]):null;return s.filter(x=>lim==null||f(x)>=lim);};
  const hi=cut(days,x=>x.p),lo=cut(days,x=>-x.p),bm=cut(days.filter(x=>x.b!=null&&x.b>0),x=>x.b);
  const hs=P.flatMap(p=>p.rows.filter(r=>(has(r.m.tagSumme)||has(r.m.punkte))&&has(r.m.spieltage)&&r.m.spieltage>0&&!r.m.ausgestiegen).map(r=>({who:p,s:r.s,v:Math.round((r.m.tagSumme??r.m.punkte)/r.m.spieltage),pk:r.m.punkte})));
  const hsTop=cut(hs,x=>x.v);
  const deals=P.flatMap(p=>p.rows.flatMap(r=>[r.m.tr?.best,r.m.tr?.worst].filter(Boolean).map(d=>({who:p,s:r.s,...d})))),dHi=cut(deals.filter(d=>d.d>0),d=>d.d).slice(0,5),dLo=cut(deals.filter(d=>d.d<0),d=>-d.d).slice(0,5);
  const dl=arr=>`<ol class="at-rec">${arr.map(x=>`<li>${who(x.who.name,x.who.id)} <b>${mio(x.d)}</b> mit ${esc(x.n)} <span class="muted tiny">${esc(x.s.name)}</span></li>`).join('')}</ol>`;
  return det('🚀 Rekorde aller Zeiten','',`<div class="at-recgrid">
   <div><h4>Meiste Punkte an einem Spieltag</h4>${list(hi,x=>x.p,'')}</div>
   <div><h4>Wenigste Punkte an einem Spieltag</h4>${list(lo,x=>x.p,'')}</div>
   ${bm.length?`<div><h4>Meiste Bumsungen an einem Spieltag</h4>${list(bm,x=>x.b,'×')}</div>`:''}
   ${hsTop.length?`<div><h4>Beste Halbserie (Ø pro Spieltag)</h4><ol class="at-rec">${hsTop.map(x=>`<li>${who(x.who.name,x.who.id)} <b>${fmt(x.v)}</b> <span class="muted tiny">${fmt(x.pk)} Pkt. · ${esc(x.s.name)}${x.s.laeuft?' (läuft)':''}</span></li>`).join('')}</ol></div>`:''}
   ${dHi.length?`<div><h4>Bester Einzeldeal</h4>${dl(dHi)}</div>`:''}
   ${dLo.length?`<div><h4>Schlechtester Einzeldeal</h4>${dl(dLo)}</div>`:''}
  </div><p class="muted tiny">Spieltage nur aus Halbserien, die die BumsKI selbst gerechnet hat. Gleichstand auf Platz 10 = alle.</p>`);
 }
 function transfers(P){
  const S=seasons().filter(s=>s.transfers);if(!S.length)return '';
  const rows=P.filter(p=>p.trN).sort((a,b)=>b.trG-a.trG),rk=ranked(rows,p=>p.trG);
  const cell=(p,s)=>{const r=p.rows.find(x=>x.s===s);const g=r?.m.tr?.g;return `<td class="right${g<0?' at-neg':g>0?' at-pos':''}">${has(g)?mio(g):'<span class="muted">·</span>'}</td>`;};
  return det('💶 Transfers aller Zeiten','Gewinn/Verlust verkaufter Spieler',`<div class="tablewrap"><table><thead><tr><th>PL.</th><th>MANAGER</th>${S.map(s=>`<th class="right" title="${esc(s.name)}">${s.saison!=null?'S'+s.saison:esc(s.name)}</th>`).join('')}<th class="right">GESAMT</th><th class="right" title="Käufe / Verkäufe">DEALS</th></tr></thead><tbody>${rows.map((p,i)=>`<tr><td>${rk[i]}.</td><td>${who(p.name,p.id)}</td>${S.map(s=>cell(p,s)).join('')}<td class="right"><b>${mio(p.trG)}</b></td><td class="right muted">${p.trK??'–'} / ${p.trV??'–'}</td></tr>`).join('')}</tbody></table></div><p class="muted tiny">Aus dem Kickbase-Transferverlauf wie im Reiter „Transfers“: Verkaufspreis minus Kaufpreis, Spieler aus dem Startkader ohne Kaufpreis zählen nicht. ${S.map(s=>`S${s.saison} = ${esc(s.name)}`).join(' · ')}.</p>`);
 }
 // Eine Saison allein (Kevin-Wunsch 23.12.): Tabelle aller Manager dieser Saison plus die Kurzübersicht.
 function seasonView(s){
  const nm=m=>who(data.manager?.[m.id]?.name||m.name,m.id);
  const best=m=>{const t=(m.tage||[]).filter(x=>x[2]!=null).map(x=>x[1]);return t.length?Math.max(...t):has(m.besterSpieltag)?m.besterSpieltag:null;};
  const M=[...s.manager].sort((a,b)=>(!!a.ausgestiegen-!!b.ausgestiegen)||((a.platz??99)-(b.platz??99))||((b.punkte??-1e9)-(a.punkte??-1e9))||((b.bums??-1)-(a.bums??-1))||String(a.name).localeCompare(b.name));
  const col=f=>M.some(m=>has(f(m)));
  const C=[
   ['PUNKTE',m=>m.punkte,m=>`<b>${fmt(m.punkte)}</b>`],
   ['ST',m=>m.spieltage,m=>fmt(m.spieltage),'Spieltage'],
   ['SIEGE',m=>m.siege,m=>fmt(m.siege),'Spieltagssiege'],
   ['🥄',m=>m.letzter,m=>fmt(m.letzter),'Spieltagsletzter'],
   ['BESTER ST',best,m=>fmt(best(m)),'Bester Spieltag'],
   ['BUMS.',m=>m.bums,m=>`<b>${fmt(m.bums)}</b>`,'Bumsungen'],
   ['🧜‍♀️',m=>m.westen,m=>fmt(m.westen),'Spieltage ohne Bumsung'],
   ['TRANSFERS',m=>m.tr?.g,m=>`<span class="${m.tr?.g<0?'at-neg':m.tr?.g>0?'at-pos':''}">${has(m.tr?.g)?mio(m.tr.g):'–'}</span>`,'Gewinn/Verlust verkaufter Spieler'],
  ].filter(c=>col(c[1]));
  const rl=m=>RULES.filter(r=>m.regeln?.[r]).map(r=>`<span class="at-rule">${r} ${m.regeln[r]}</span>`).join(' ');
  const pl=m=>m.ausgestiegen?'<span class="muted" title="ausgestiegen">aus</span>':has(m.platz)?(s.laeuft?m.platz+'.':medal(m.platz)||m.platz+'.'):'–';
  return `<div class="at-detail"><h3 class="at-dtitle">${esc(sName(s))}${s.laeuft?' <span class="pill">läuft</span>':''}</h3>
   <div class="tablewrap"><table><thead><tr><th>PL.</th><th>MANAGER</th>${C.map(c=>`<th class="right"${c[3]?` title="${c[3]}"`:''}>${c[0]}</th>`).join('')}${M.some(m=>rl(m))?'<th>REGELN</th>':''}</tr></thead><tbody>${M.map(m=>`<tr${m.ausgestiegen?' class="muted"':''}><td>${pl(m)}</td><td>${nm(m)}</td>${C.map(c=>`<td class="right">${c[2](m)}</td>`).join('')}${M.some(x=>rl(x))?`<td class="at-rules">${rl(m)||'<span class="muted">–</span>'}</td>`:''}</tr>`).join('')}</tbody></table></div>
   <div class="at-sgrid" style="margin-top:14px">${seasonCard(s)}</div></div>`;
 }
 window.kblAlltimeSeason=id=>{sel=id||null;render();};
 // Normaler Klick auf den Reiter zeigt wieder alle Saisons.
 document.querySelectorAll('[data-kbl-nav="alltime"]').forEach(a=>a.addEventListener('click',()=>{if(!window.kblAtKeep){sel=null;render();}}));
 function render(){
  if(!data){return;}
  root.onclick=e=>{const b=e.target.closest('[data-at-s]');if(!b)return;sel=b.dataset.atS||null;render();root.scrollIntoView({block:'start'});window.scrollBy(0,-80);};
  const S=sel&&(data.saisons||[]).find(s=>s.id===sel);
  if(sel&&!S)sel=null;
  if(S){root.innerHTML=`${seasonBar()}${seasonView(S)}`;window.kblFillMgrFaces?.();return;}
  const P=people();
  root.innerHTML=`${seasonBar()}${tiles(P)}${table(P)}${bumsTable(P)}${seasonCards()}${matrix(P)}${records(P)}${transfers(P)}
   <p class="muted tiny" style="margin-top:14px">Frühere Halbserien ohne Punkte (💶) trägt Claude von Hand nach, sobald Tabellen oder Screenshots davon da sind. Stand: ${esc(new Date(data.updatedAt).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'}))} Uhr.</p>`;
  root.querySelector('#atLaufend')?.addEventListener('change',e=>{mitLaufend=e.target.checked;render();});
  window.kblFillMgrFaces?.();
 }
 fetch(url,{cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject(r.status)).then(j=>{data=j;render();}).catch(()=>{root.innerHTML='<p class="muted">Die Alltime-Daten sind noch nicht da. Sie entstehen beim nächsten Lauf auf GitHub.</p>';});
})();
