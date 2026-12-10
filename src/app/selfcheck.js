/* ---------- Marhala 0 (10 Dec 2026): the base made sure ----------
   1. The data gateway tells its version on every answer (gv). An older one than this app needs → red line on the Owner's Home and
      in Data health, with the steps. (Real case: the company gateway ran Version 1 from 20 Nov to 4 Dec and nobody could tell.)
   2. More rules in Data health (which runs on open, after changes and once a day, and gives Home its "all checks" line):
      same file on two unrelated records · a supplier's payment on another supplier's order · a shipment still "on the way" long
      after its ETA · people switched on without an email.
   3. Home: one line "Data check: all n rules hold ✓" or "n things to look at" → opens Data health. */
const GW_NEED="2026-12-10b";
function scGwOld(){const v=window.__gwv;return!!(v&&v<GW_NEED&&!(window.MYTOOL&&MYTOOL.demo&&!window.__SC_TEST))}
const SC_RULES=[["gwver","The data gateway is up to date"],["docdup","A file sits on one record (or on records that belong together)"],["payorder","A supplier's payment is only on that supplier's orders"],["etaold","Shipments past their ETA are marked arrived"],["usermail","Every switched-on person has an email"]];
SC_RULES.forEach(r=>{if(!HEALTH_RULES.some(x=>x[0]===r[0]))HEALTH_RULES.push(r)});
/* the orders a record stands for: its own number, a shipment's / payment's orders (a payment on a shipment counts that shipment's orders) */
function scOrders(col,id){const x=docOf(col,id);if(!x)return[];let o=[];try{o=dbOrderOf(col,x)||[]}catch(_){}const out=new Set();o.forEach(r=>{if(String(r).startsWith("SH-")){const s=docOf("shipments",r);if(s)(dbOrderOf("shipments",s)||[]).forEach(p=>out.add(p));out.add(r)}else out.add(r)});if(col==="shipments")out.add(id);return[...out]}
/* records belong together when they share an order, an order family (parts of one split PI), or the same supplier PI number */
function scRelated(a,b){if(a.col===b.col&&a.id===b.id)return true;const fam=x=>{const p=docOf("purchases",x);return p&&p.partOf?p.partOf:x};const pi=x=>{const p=docOf("purchases",x);return p&&p.piNo?String(p.piNo).trim().toUpperCase():null};
 const A=scOrders(a.col,a.id),B=scOrders(b.col,b.id);if(!A.length||!B.length)return true; /* nothing to compare → no alarm */
 const fa=new Set(A.map(fam)),pa=new Set(A.map(pi).filter(Boolean));return B.some(x=>fa.has(fam(x))||(pi(x)&&pa.has(pi(x))))}
function scHist(col,id){const x=docOf(col,id);return!x||!!x.historic||x.legacy===true}
HEALTH_EXTRA.push((add,T)=>{
 if(S.isOwner&&scGwOld())add("gwver",2,`The data gateway is an older version (${window.__gwv==="0000-00-00"?"before 10 Dec 2026":window.__gwv}) — this app needs ${GW_NEED}. Until it is updated some protections do not run at the data.`,null,null,{k:"scgw"});
 /* same file on two records that do not belong together */
 try{const by={};dbAllDocs().forEach(d=>{if(!d.url||/old version/i.test(d.label||"")||/folders\//.test(d.url))return;const k=dbUrlKey(d.url);if(!k)return;(by[k]=by[k]||[]).push(d)});
  Object.values(by).forEach(L=>{const recs=[];L.forEach(d=>{if(scHist(d.col,d.id))return;if(!recs.some(r=>r.col===d.col&&r.id===d.id))recs.push(d)});if(recs.length<2)return;const a=recs[0];const bad=recs.slice(1).filter(b=>!scRelated(a,b));if(bad.length)add("docdup",1,`“${String(a.label||"file").slice(0,60)}” is on ${[a,...bad].map(r=>r.id).join(" and ")} — records that do not belong together. One of them is probably wrong.`,a.col,a.id)})}catch(e){console.warn(e)}
 /* supplier payment on another supplier's order */
 try{live(D.payments).forEach(x=>{if(!x.party||x.status==="void")return;const pt=party(x.party);if(!pt||(pt.type&&pt.type!=="supplier"))return;(x.allocations||[]).forEach(al=>{const o=al.ref&&docOf("purchases",al.ref);if(o&&o.party&&o.party!==x.party)add("payorder",2,`${x.no} (${pname(x.party)}) is put on ${al.ref}, which is ${pname(o.party)}'s order`,"payments",x.no)})})}catch(e){console.warn(e)}
 /* on the way long after ETA */
 try{const lim=+(DEF().etaGraceDays||7);live(D.shipments).forEach(s=>{if(!["in_transit","shipped","booked","customs"].includes(s.status)||!s.eta||s.historic)return;if(s.eta<addDays(T,-lim))add("etaold",1,`${s.no} was due ${fmtD(s.eta)} and is still “${L("shipStatus",s.status)||s.status}” — has it arrived?`,"shipments",s.no,{k:"arrive",sh:s.no})})}catch(e){console.warn(e)}
 /* people switched on without an email */
 try{(SET().users||[]).forEach(u=>{if(u.active===false)return;const em=String(u.email||u.uid||"");if(!/@/.test(em))add("usermail",1,`“${u.name||u.uid||"(no name)"}” is switched on but has no email — nobody can sign in with it. Switch it off in People & Access.`,null,null,{k:"people"})})}catch(e){console.warn(e)}
});
/* Home line: the result of all checks in one sentence */
function scLine(){try{if(!can("create")&&!S.isOwner)return"";const h=healthRun();const n=h.issues.length,bad=h.rules.filter(r=>!r.ok).length,all=h.rules.length;const red=h.issues.filter(i=>i.sev>=2).length;
 return`<div class="scline ${n?(red?"bad":"warn"):"ok"}" role="status"><span aria-hidden="true">${n?(red?"!":"•"):"✔"}</span><div><b>Data check:</b> ${n?`${all-bad} of ${all} rules hold — ${n} thing${n===1?"":"s"} to look at${red?` (${red} important)`:""}`:`all ${all} rules hold`}${scGwOld()&&S.isOwner?" · <b>gateway needs updating</b>":""}</div><button type="button" class="btn sm" data-view="health">${n?"Look":"Open"}</button></div>`}catch(e){return""}}
vHome=(function(orig){return function(v){orig.apply(this,arguments);try{if(!v||v.querySelector(".scline"))return;const h=scLine();if(!h)return;const top=v.querySelector(".d2cols")||v.firstElementChild;if(top)top.insertAdjacentHTML("beforebegin",h);else v.insertAdjacentHTML("afterbegin",h)}catch(e){console.warn("scLine",e)}}})(vHome);
/* the gateway steps window */
function scGwOpen(){document.getElementById("scgw")?.remove();const w=document.createElement("div");w.id="scgw";w.className="dbwin";w.style.zIndex="67";w.setAttribute("role","dialog");w.setAttribute("aria-modal","true");w.setAttribute("aria-label","Update the data gateway");
 w.innerHTML=`<div class="ppbody" style="width:min(720px,100%)"><div class="pphead"><h2>Update the data gateway</h2><button type="button" class="btn" data-scx>✕ Close</button></div>
 <p>The gateway answers as version <b>${esc(window.__gwv||"?")}</b>; this app needs <b>${GW_NEED}</b>.</p>
 <ol class="scsteps"><li>Open <b>script.google.com</b> signed in as <b>vartleaves.data@gmail.com</b> → project <b>MY TOOL gateway</b>.</li>
 <li>Replace all of Code.gs with the newest <a href="https://github.com/aemporio6/nexus-sourcing/blob/main/tools/gateway.gs" target="_blank" rel="noopener">tools/gateway.gs</a> → Save.</li>
 <li>Deploy → Manage deployments → ✎ → Version: <b>New version</b> → Deploy. (Do not make a NEW deployment — the address must stay the same.)</li>
 <li>Come back and refresh MY TOOL: this line goes away by itself.</li></ol></div>`;document.body.appendChild(w)}
document.addEventListener("click",e=>{if(e.target.closest("[data-scx]")){document.getElementById("scgw")?.remove();return}const b=e.target.closest('[data-scact]');if(!b)return;e.preventDefault();const k=b.dataset.scact;if(k==="scgw")scGwOpen();else if(k==="people"&&typeof ppOpen==="function")ppOpen();else if(k==="people")go("setup",{tab:"users"})});
attAct=(function(orig){return function(a){const k=a&&a.act&&a.act.k;if(k==="scgw")return`<button type="button" class="btn sm pri" data-scact="scgw">How to update</button>`;if(k==="people")return`<button type="button" class="btn sm" data-scact="people">People & Access</button>`;return orig.apply(this,arguments)}})(attAct);
attention=(function(orig){return function(){const a=orig.apply(this,arguments);try{if(S.isOwner&&scGwOld())a.unshift({sev:2,text:`Data gateway is an older version — update it (Version ${GW_NEED})`,act:{k:"scgw"},d:today()})}catch(_){}return a}})(attention);
(function(){try{const st=document.createElement("style");st.textContent=`.scline{display:flex;gap:10px;align-items:center;border-radius:12px;padding:10px 14px;margin:0 0 12px;border:1px solid var(--line);background:var(--panel)}.scline>span{font-weight:700;width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex:none}.scline>div{flex:1}.scline.ok>span{background:var(--okbg);color:var(--ok)}.scline.warn>span{background:var(--warn);color:#fff}.scline.bad{border-color:var(--bad)}.scline.bad>span{background:var(--bad);color:#fff}.scsteps li{margin:6px 0}`;document.head.appendChild(st)}catch(_){}})();
chRegister({k:"gwupdate",title:"Update the data gateway (steps)",hint:"When MY TOOL says the gateway is older than the app",page:"setup",words:"gateway update version deploy apps script data protection",when:()=>S.isOwner,run:()=>scGwOpen()});
