/* ---------- The look the owner chose on 3 Dec 2026 (mock-ups "Home + Order") ----------
   1. MENU IN THE ORDER OF THE WORK: Home · 1 Buy · 2 Pay · 3 Ship · 4 Receive · 5 Stock · 6 Sell · 7 Accounts, then what is
      always at hand: Documents · Suppliers · Products · Diary · Settings. The same pages as before — only their place and name.
   2. HOME = "Today's work": what needs a person, grouped by the same steps, each with the button that settles it; beside it the
      money going out, what the tool did today and whether everything is saved.
   3. More room: bigger text and buttons, rounder cards, wider rows — on the phone as well.
   Nothing is stored for this and no record changes. */
/* create: no entry of its own — it is the look of every page; "Today's work" is Home */
(function(){try{const M=k=>NAV_MODULES.find(m=>m.k===k);const ren=(k,l)=>{const m=M(k);if(m)m.l=l};
 ren("purchases","Buy");ren("payments","Pay");ren("shipments","Ship");ren("reports","Accounts");
 /* 4 Receive: arrived shipments + "Receive goods" (it sat under Stock) */
 const stock=M("stock");const recNew=stock?stock.items.filter(i=>i[3]==="receive"):[];if(stock)stock.items=stock.items.filter(i=>i[3]!=="receive");
 const receive={k:"receive",l:"Receive",ic:"stock",items:[["Arrived — to receive","shipments",{status:"arrived"}],["On the way","shipments",{open:1}],...recNew]};
 /* 6 Sell: the marketplace pages (they sat under Money) */
 const pay=M("payments");const sellItems=pay?pay.items.filter(i=>i[1]==="mkt"||/ebay|amazon|marketplace|sales/i.test(i[0])&&!i[3]):[];if(pay)pay.items=pay.items.filter(i=>!sellItems.includes(i));
 const sell=sellItems.length?{k:"sell",l:"Sell",ic:"trend",items:sellItems}:null;
 const order=["home","purchases","payments","shipments","receive","stock","sell","reports","parties","products","setup"];const all=[...NAV_MODULES,receive,...(sell?[sell]:[])];
 const sorted=order.map(k=>all.find(m=>m.k===k)).filter(Boolean).concat(all.filter(m=>!order.includes(m.k)));NAV_MODULES.splice(0,NAV_MODULES.length,...sorted);
 if(sell)sellItems.forEach(i=>{if(i[1])NAV_OF_PAGE[i[1]]="sell"});
 CREATE_REG.forEach(c=>{if(c.k==="receive")c.mod="receive"})}catch(e){console.warn("design2 menu",e)}})();
const D2_STEPS=[["purchases",1],["payments",2],["shipments",3],["receive",4],["stock",5],["sell",6],["reports",7]];
nav=(function(orig){return function(){orig.apply(this,arguments);try{const rail=document.getElementById("rail");if(rail&&!rail.querySelector(".d2cap")){
   const modOf=k=>rail.querySelector(`[data-navfly="${k}"]`)?.closest(".nmod");
   D2_STEPS.forEach(([k,n])=>{const m=modOf(k);const a=m&&m.querySelector("a.nav");if(!a)return;const svg=a.querySelector("svg");const s=document.createElement("span");s.className="d2n";s.textContent=n;s.setAttribute("aria-hidden","true");if(svg)svg.replaceWith(s);else a.prepend(s)});
   const cap=(t,before)=>{if(!before)return;const c=document.createElement("div");c.className="d2cap";c.textContent=t;before.parentNode.insertBefore(c,before)};
   cap("The work, in order",modOf("purchases"));cap("Always at hand",modOf("parties")||modOf("setup"));
   const act=(k,l,ic,before)=>{if(!before)return;const d=document.createElement("div");d.className="nmod";d.innerHTML=`<div class="nhead"><button type="button" class="nav d2act" data-d2="${k}">${IC(ic)}<span>${l}</span></button></div>`;before.parentNode.insertBefore(d,before)};
   const setup=modOf("setup");if(typeof dcOpen==="function")act("docs","Documents","import",modOf("parties")||setup);if(typeof dyOpen==="function")act("diary","Diary","cal",setup)}
  /* phone: the first steps of the work are one tap away */
  const tb=document.getElementById("tabbar");if(tb&&!tb.dataset.d2){const more=[...tb.querySelectorAll("button")].find(b=>b.dataset.view==="more"||/more/i.test(b.textContent));const k=S.view.k;const b=S.badges||{};
   const one=(v,l)=>`<button class="${k===v?"on":""}" data-view="${v}" ${k===v?'aria-current="page"':""}>${IC(v)}<span>${l}${b[v]?" · "+b[v]:""}</span></button>`;
   if(more){tb.innerHTML=one("home","Home")+one("purchases","Buy")+one("payments","Pay")+one("shipments","Ship")+more.outerHTML}}}catch(e){console.warn("design2 nav",e)}}})(nav);
document.addEventListener("click",e=>{const b=e.target.closest("[data-d2]");if(!b)return;const k=b.dataset.d2;e.preventDefault();try{if(k==="docs")dcOpen();else if(k==="diary")dyOpen();else if(k==="more"){S.d2All=!S.d2All;render()}}catch(err){console.warn(err)}});
/* ---------- Home: Today's work ---------- */
const D2_GROUPS=[["buy","Buy",1],["pay","Pay",2],["ship","Ship",3],["receive","Receive",4],["stock","Stock",5],["other","Tidy up",null]];
function d2Stage(a){const k=a.act&&a.act.k;const t=String(a.text||"");if(k==="receive"||k==="receivepo"||/receive stock/i.test(t))return"receive";if(k==="pay"||a.col==="payments"||/still to pay|owes us|is owed|pending approval|\d% · /i.test(t))return"pay";if(a.col==="shipments"||/not shipped yet/i.test(t))return"ship";if(a.col==="products"||k==="reorder")return"stock";if(a.col==="purchases"||a.col==="inspections")return"buy";return"other"}
function d2Today(){const att=attn();const by={};att.forEach(a=>{(by[d2Stage(a)]=by[d2Stage(a)]||[]).push(a)});const need=att.filter(a=>(a.sev||0)>=1).length;
 const groups=D2_GROUPS.filter(([k])=>(by[k]||[]).length).map(([k,l,n])=>{const rows=by[k];const show=S.d2All?rows:rows.slice(0,4);return`<section class="d2g" aria-label="${l}"><div class="d2gh">${n?`<span class="d2n on" aria-hidden="true">${n}</span>`:`<span class="d2n" aria-hidden="true">·</span>`}<h2>${l}</h2><span class="status">${rows.length} thing${rows.length===1?"":"s"}</span></div>${show.map(attRow).join("")}${rows.length>show.length?`<div class="d2more"><button type="button" class="lnk" data-d2="more">${rows.length-show.length} more in ${l}…</button></div>`:""}</section>`}).join("");
 return{need,total:att.length,html:groups||'<div class="card"><div class="empty">Nothing is waiting for you — everything is in order.</div></div>'}}
function d2Diary(){const t=today();const rows=(D.log||[]).filter(e=>{const dl=new Date(e.at);if(isNaN(dl))return false;const loc=new Date(dl.getTime()-dl.getTimezoneOffset()*60000).toISOString().slice(0,10);return loc===t&&!["seen","slip"].includes(e.kind)}).sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,4);
 return`<div class="card d2side"><div class="card-h"><h2>What happened today</h2>${typeof dyOpen==="function"?`<button type="button" class="btn sm" data-d2="diary">Open diary</button>`:""}</div>${rows.length?rows.map(e=>`<div class="d2d"><span class="d2t">${esc(new Date(e.at).toTimeString().slice(0,5))}</span><div><div>${esc(e.text||e.kind)}</div><div class="status">${esc(e.byName||e.by||"")}</div></div></div>`).join(""):'<div class="empty">Nothing saved yet today.</div>'}</div>`}
function d2Saved(){const st=window.MYTOOL&&MYTOOL.st;const bad=st&&st.k&&!["ok","live","saved"].includes(st.k);return`<div class="d2saved ${bad?"warn":""}">${bad?"!":"✔"} <div><b>${bad?"Check the save line":"Saved"}</b> ${esc((st&&st.t)||(S.ready?"Everything is saved":"Connecting…")).replace(/^[●✔\s]+/,"")}</div></div>`}
vHome=(function(orig){return function(v){orig.apply(this,arguments);try{if(!v||v.querySelector(".d2cols"))return;const T=d2Today();
  const h1=v.querySelector(".hdr h1");if(h1)h1.textContent="Today's work";const sub=v.querySelector(".hdr .sub");if(sub&&!sub.querySelector(".d2need")){const s=document.createElement("b");s.className="d2need";s.textContent=T.need?`${T.need} thing${T.need===1?"":"s"} need${T.need===1?"s":""} you`:"Nothing is waiting";sub.prepend(s,document.createTextNode(" · "))}
  const cardOf=t=>[...v.querySelectorAll(".card")].find(c=>{const h=c.querySelector(":scope > .card-h h2");return h&&h.textContent.trim()===t});
  const need=cardOf("Needs attention"),cash=cardOf("Cash needed");if(!need)return;
  const cols=document.createElement("div");cols.className="d2cols";const left=document.createElement("div");left.className="d2left";const right=document.createElement("aside");right.className="d2right";
  left.innerHTML=T.html+(T.total?`<div class="d2all"><button type="button" class="btn sm" data-view="attention">See all ${T.total} in one list</button></div>`:"");
  need.parentNode.insertBefore(cols,need);need.remove();/* on the phone the work comes before the overview */try{if(matchMedia("(max-width:760px)").matches){const wo=[...v.querySelectorAll("h2")].find(h=>h.textContent.trim()==="Work in order");const box=wo&&(wo.closest(".card")||wo.parentNode);const top=box&&[...v.children].find(c=>c===box||c.contains(box));if(top)v.insertBefore(cols,top)}}catch(_){}cols.append(left,right);if(cash){const g=cash.parentNode;right.appendChild(cash);const h=cash.querySelector(".card-h h2");if(h)h.textContent="Money going out";if(g&&g.classList.contains("grid2")&&g.children.length===1)g.classList.add("d2one")}
  right.insertAdjacentHTML("beforeend",d2Diary()+d2Saved())}catch(e){console.warn("design2 home",e)}}})(vHome);
(function(){try{const st=document.createElement("style");st.textContent=`
/* room to breathe */
h1{font-size:28px;font-weight:700;letter-spacing:-.02em}.hdr .sub{font-size:15px;margin-top:4px}.d2need{color:var(--fg)}
.card{border-radius:16px}.card-h{padding:15px 20px}.card-h h2{font-size:17px}.att{padding:14px 20px;gap:14px}.att .t b{font-size:15.5px}
.btn{padding:10px 16px;border-radius:10px;min-height:42px}.btn.sm{padding:7px 12px;font-size:13.5px;min-height:36px;border-radius:9px}
.tile{border-radius:14px;padding:16px 18px}
/* menu */
#rail .nav{padding:11px 12px;border-radius:10px;font-size:15px}#rail .nmod{margin-bottom:2px}
.d2cap{font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding:16px 12px 6px}
.d2n{width:22px;height:22px;flex:none;border-radius:50%;border:1.5px solid var(--line);color:var(--muted);font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;line-height:1}
.nav.on .d2n,.d2n.on{background:var(--accent);border-color:var(--accent);color:var(--panel)}
.d2act{cursor:pointer}.d2act svg{width:20px;height:20px}
/* home */
.d2cols{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start;margin-bottom:18px}.d2left{flex:3 1 460px;min-width:0;display:flex;flex-direction:column;gap:18px}.d2right{flex:2 1 300px;min-width:0;display:flex;flex-direction:column;gap:18px}
.d2g{background:var(--panel);border:1px solid var(--line);border-radius:16px;overflow:hidden}.d2g .att:last-child{border-bottom:0}
.d2gh{display:flex;align-items:center;gap:10px;padding:15px 20px;border-bottom:1px solid var(--line)}.d2gh h2{margin:0;font-size:17px;flex:1}
.d2more{padding:12px 20px}.d2all{display:flex;justify-content:flex-end}
.d2side .d2d{display:flex;gap:12px;padding:12px 20px;border-bottom:1px solid var(--line);font-size:14.5px}.d2side .d2d:last-child{border-bottom:0}.d2t{color:var(--muted);font-size:13px;width:42px;flex:none;padding-top:1px}
.d2saved{display:flex;gap:10px;align-items:center;padding:16px 20px;border-radius:16px;background:var(--ok-bg);color:var(--ok);font-weight:700}.d2saved div{color:var(--fg);font-weight:400}.d2saved.warn{background:var(--warn-bg);color:var(--warn)}
.grid2.d2one{grid-template-columns:1fr}
.ofwrap .ofh{margin-top:18px}
@media(max-width:760px){h1{font-size:25px}.att{padding:14px 16px;flex-wrap:wrap}.att .t{flex:1 1 220px}.att .btn{min-height:44px;padding:10px 16px;font-size:14.5px}.d2gh,.card-h{padding:14px 16px}.d2cols{gap:16px}}`;document.head.appendChild(st)}catch(_){}})();
