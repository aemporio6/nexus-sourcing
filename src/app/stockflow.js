/* ---------- 6 · Stock Flow — where every unit went (owner 11 Dec 2026) ----------
   The sourcing tool's own stock structure, as multi-company / multi-warehouse / multi-country businesses keep it:
   PLACES (country → warehouse → bin, each owned by a company; "In transit" is a place of its own so nothing disappears),
   SHOPS (marketplace accounts: Amazon US / CA / EU, eBay shops, TikTok shops, Temu …, each sells from one place),
   and ONE STOCK LEDGER: every unit that moves is a line (product · batch · qty · from → to · paper · date · landed cost).
   Papers (collection "flows"): Transfer (UK → FBA US …, Draft → Packed → On the way → Received, short lines resolved),
   Removal (back from FBA / 3PL), Sales for a month (per shop), Set aside for a shop, Returns in, Damaged, Lost, Samples,
   Write-off, Stock count, Opening stock. A paper never edits stock by hand: its lines are worked out when it is read, and
   a posted paper is reversed, never changed. Owner's choices (11 Dec): a transfer between companies only changes the place
   (unit cost travels with it); sales come first as one summary per shop and month, reports can be imported later. */
if(!COLS.includes("flows"))COLS.push("flows");if(!D.flows)D.flows=[];if(!PAGES.includes("flow"))PAGES.push("flow");
COL_LABEL.flows="Stock Flow papers";PAGE_TITLE.flow="Stock Flow";
const SF_KIND={
 transfer:{l:"Transfer",p:"TR",ic:"🚚",cls:"sfk-tr",from:1,to:1,hint:"From one place to another — UK → FBA US, Unit 112 → 3PL …"},
 removal:{l:"Removal (back from FBA / 3PL)",p:"RM",ic:"↩️",cls:"sfk-tr",from:1,to:1,hint:"Units coming back from Amazon or a 3PL"},
 sale:{l:"Sales for a month",p:"SL",ic:"🛒",cls:"sfk-sale",shop:1,hint:"How many of each product one shop sold in a month"},
 allocate:{l:"Set aside for a shop",p:"AL",ic:"📌",cls:"sfk-al",shop:1,hint:"Units kept for one shop out of a shared place (they do not move)"},
 return:{l:"Returns in",p:"RT",ic:"📥",cls:"sfk-in",to:1,shop:2,hint:"Units sent back by buyers — good ones to a place, broken ones to Damaged"},
 damage:{l:"Damaged",p:"DM",ic:"⚠️",cls:"sfk-bad",from:1,hint:"Moves units to the Damaged / quarantine place (kept, not sellable)"},
 lost:{l:"Lost / missing",p:"LS",ic:"❓",cls:"sfk-bad",from:1,hint:"Units that are gone"},
 sample:{l:"Samples given",p:"SM",ic:"🎁",cls:"sfk-out",from:1,hint:"Units given away as samples"},
 writeoff:{l:"Write-off",p:"WO",ic:"🗑",cls:"sfk-bad",from:1,hint:"Units thrown away"},
 count:{l:"Stock count",p:"CT",ic:"🔢",cls:"sfk-cnt",from:1,hint:"Count a place; the difference is booked by itself"},
 opening:{l:"Opening stock",p:"OB",ic:"🏁",cls:"sfk-in",to:1,hint:"What a place already had before MY TOOL (with £ cost per unit)"}};
const SF_ST={draft:["Draft","p-mute"],packed:["Packed","p-info"],shipped:["On the way","p-info"],received:["Received","p-ok"],posted:["Done","p-ok"],reversed:["Reversed","p-mute"]};
const SF_FLAG={united_kingdom:"🇬🇧",usa:"🇺🇸",canada:"🇨🇦",germany:"🇩🇪",france:"🇫🇷",italy:"🇮🇹",spain:"🇪🇸",china:"🇨🇳",pakistan:"🇵🇰",india:"🇮🇳",bangladesh:"🇧🇩",hong_kong:"🇭🇰",netherlands:"🇳🇱",ireland:"🇮🇪",poland:"🇵🇱",uae:"🇦🇪",australia:"🇦🇺",japan:"🇯🇵",mexico:"🇲🇽"};
const SF_CFG=()=>({transitDays:14,coverDays:45,lowDays:21,allowMinus:false,...(SET().stockFlow||{})});
const sfFlag=c=>SF_FLAG[c]||"🌐";
const sfShops=(o={})=>(SET().shops||[]).filter(s=>o.all||s.active!==false);
const sfShop=id=>(SET().shops||[]).find(s=>s.id===id);
const sfPlaces=(o={})=>(SET().locations||[]).filter(l=>o.all||!l.archived);
/* a place's country: its own, else its parent's, else none */
function sfCountry(id){if(id==="TRANSIT")return"";let l=loc(id),n=0;while(l&&n++<5){if(l.country)return l.country;l=l.parent?loc(l.parent):null}return""}
function sfCompany(id){let l=loc(id),n=0;while(l&&n++<5){if(l.company)return l.company;l=l.parent?loc(l.parent):null}return""}
const sfPlaceName=id=>id==="TRANSIT"?"In transit":(loc(id)?.name||id||"—");
const sfPlaceLabel=id=>id==="TRANSIT"?"🚚 In transit":`${sfFlag(sfCountry(id))} ${loc(id)?.name||id||"—"}`;
const sfDmg=()=>(sfPlaces().find(l=>isQuarLoc(l.id))||{}).id||"DMG";
const sfCoName=id=>((SET().companies||[]).find(c=>c.id===id)||{}).name||"";
const sfShopName=id=>{const s=sfShop(id);return s?s.name:(id?(L("marketplace",id)||id):"")};
const sfPosted=d=>d&&!d.deletedAt&&["posted","shipped","received"].includes(d.status);
const sfQ=v=>{const n=+String(v??"").replace(/,/g,"");return isFinite(n)?n:0};

/* ---------- the ledger: lines worked out from the papers ---------- */
let _sfM=null,_sfMk="";
function sfMoves(){const key=(D.flows||[]).length+"|"+(D.flows||[]).map(d=>d.updatedAt||d.at||"").join("").length+"|"+((D.flows||[])[0]||{}).updatedAt;if(_sfM&&_sfMk===key&&Date.now()-(_sfM.t||0)<1500)return _sfM.list;
 const out=[];live(D.flows||[]).forEach(d=>{if(!sfPosted(d))return;(d.lines||[]).forEach((l,i)=>{const q=sfQ(l.q);if(!l.sku)return;const m=o=>out.push({no:d.no,flow:d.no,kind:d.kind,company:d.company,date:d.date,id:d.no+"#"+i+o.s,sku:l.sku,...o});
  switch(d.kind){
   case"transfer":case"removal":{if(!q)break;const sd=d.shippedAt||d.date;m({s:"a",type:"transfer",from:d.from,to:"TRANSIT",qty:q,date:sd});
    if(d.status==="received"){const r=l.qRecv==null||l.qRecv===""?q:sfQ(l.qRecv);const rd=d.receivedAt||sd;if(r>0)m({s:"b",type:"transfer",from:"TRANSIT",to:d.to,qty:r,date:rd});const sh=q-r;if(sh>0&&(l.short==="lost"||l.short==="claim"))m({s:"c",type:"lost",from:"TRANSIT",qty:sh,date:rd})}break}
   case"sale":if(q)m({s:"a",type:"sold",from:d.from||sfShop(d.shop)?.loc||"",qty:q,channel:d.shop});break;
   case"allocate":if(q)m({s:"a",type:"allocate",channel:d.shop,qty:q});break;
   case"return":if(q)m({s:"a",type:"return",to:l.cond==="damaged"?sfDmg():d.to,qty:q,channel:d.shop});break;
   case"damage":if(q)m({s:"a",type:"transfer",from:d.from,to:sfDmg(),qty:q});break;
   case"lost":case"sample":case"writeoff":if(q)m({s:"a",type:d.kind,from:d.from,qty:q});break;
   case"count":{const df=sfQ(l.diff);if(df)m({s:"a",type:"count",from:d.from,to:d.from,qty:df});break}
   case"opening":if(q)m({s:"a",type:"opening",to:d.to,qty:q,costGbp:sfQ(l.cost)||undefined});break}})});
 _sfM={list:out,t:Date.now()};_sfMk=key;return out}
stockMoves=function(){return live(D.moves).concat(sfMoves())};
/* every line of the ledger, receipts included, in one shape (the Movements list and the checks read this) */
function sfLedger(){const out=[];
 live(D.receipts).forEach(r=>(r.lines||[]).forEach((l,i)=>{if(!l.sku||!sfQ(l.q))return;out.push({date:r.date,no:r.no,col:"receipts",kind:"receive",sku:l.sku,qty:sfQ(l.q),from:"",to:l.loc||r.loc||"",company:r.company||sfCompany(l.loc||r.loc),po:l.po,cost:+l.landed||0})}));
 live(D.moves).forEach(m=>out.push({date:m.date,no:m.no,col:"moves",kind:m.type,sku:m.sku,qty:sfQ(m.qty),from:m.from||"",to:m.to||"",shop:m.channel||"",company:m.company||""}));
 sfMoves().forEach(m=>out.push({date:m.date,no:m.no,col:"flows",kind:m.type,paper:m.kind,sku:m.sku,qty:sfQ(m.qty),from:m.from||"",to:m.to||"",shop:m.channel||"",company:m.company||""}));
 return out.sort((a,b)=>(b.date||"").localeCompare(a.date||""))}
const SF_MOVE_L={receive:"Received from supplier",transfer:"Moved",sold:"Sold",allocate:"Set aside",return:"Returned in",opening:"Opening",lost:"Lost",sample:"Sample",writeoff:"Write-off",count:"Count difference",adjust:"Adjustment",damaged:"Damaged",quarantine:"To quarantine"};
const sfSign=(m,place)=>{const e=m.kind==="receive"?"in":moveEffect({type:m.kind});if(place){if(m.to===place&&m.from!==place)return 1;if(m.from===place&&m.to!==place)return -1;if(m.kind==="count")return Math.sign(m.qty);return 0}return e==="in"?1:e==="out"?-1:e==="adjust"?Math.sign(m.qty):0};

/* ---------- stock per product per place (from the one engine) ---------- */
let _sfS=null,_sfSt=0;
function sfStock(){if(_sfS&&Date.now()-_sfSt<1200)return _sfS;const m={};stockProducts().forEach(p=>{try{m[p.sku]=stockOf(p.sku)}catch(_){}});_sfS=m;_sfSt=Date.now();return m}
const sfAvail=(sku,place)=>{const st=sfStock()[sku]||(()=>{try{return stockOf(sku)}catch(_){return null}})();return st?Math.max(0,st.byLoc[place]||0):0};
function sfSold(sku,shop,days){const since=addDays(today(),-days);return stockMoves().filter(m=>m.sku===sku&&m.type==="sold"&&(m.date||"")>=since&&(!shop||m.channel===shop)).reduce((a,m)=>a+sfQ(m.qty),0)}
/* sold per day at a place = sales of every shop that sells from it */
function sfRate(sku,place){const shops=sfShops().filter(s=>s.loc===place).map(s=>s.id);const since=addDays(today(),-90);const q=stockMoves().filter(m=>m.sku===sku&&m.type==="sold"&&(m.date||"")>=since&&(shops.includes(m.channel)||m.from===place)).reduce((a,m)=>a+sfQ(m.qty),0);return q/90}

/* ---------- what needs the owner (each with the press that settles it) ---------- */
function sfNeeds(){const C=SF_CFG(),T=today(),out=[];const add=(sev,txt,btn,act,extra)=>out.push({sev,txt,btn,act,extra});
 live(D.flows||[]).forEach(d=>{const k=SF_KIND[d.kind]||{};
  if(d.status==="shipped"){const days=Math.round((Date.parse(T)-Date.parse(d.shippedAt||d.date))/864e5);if(days>C.transitDays)add(2,`${d.no} ${sfPlaceName(d.from)} → ${sfPlaceName(d.to)} is on the way for ${days} days`,"Receive it",{open:d.no})}
  if(d.status==="received"&&(d.lines||[]).some(l=>l.qRecv!==""&&l.qRecv!=null&&sfQ(l.qRecv)<sfQ(l.q)&&!l.short))add(3,`${d.no} arrived short — say what happened to the missing units`,"Settle the short",{open:d.no});
  if(d.status==="draft"&&(Date.parse(T)-Date.parse(d.date||T))/864e5>3)add(1,`${d.no} ${k.l||d.kind} is still a draft (${fmtD(d.date)})`,"Finish it",{open:d.no})});
 const noC=sfPlaces().filter(l=>!sfCountry(l.id));if(noC.length)add(1,`${noC.length} place${noC.length>1?"s have":" has"} no country: ${noC.slice(0,4).map(l=>l.name).join(", ")}${noC.length>4?" …":""}`,"Fill what I can guess",{guess:1});
 const noL=sfShops().filter(s=>!s.loc);if(noL.length)add(2,`${noL.length} shop${noL.length>1?"s do":" does"} not say which place it sells from: ${noL.slice(0,4).map(s=>s.name).join(", ")}`,"Set the place",{tab:"setup"});
 if(!sfShops().length)add(2,"No shops yet — add your marketplace accounts (Amazon US / CA / EU, eBay shops, TikTok shops, Temu …)","Add shops",{tab:"setup"});
 const miss=sfMissingMarkets();if(miss.length)add(1,`Marketplaces you sell on that are not in the list yet: ${miss.join(", ")}`,"Add them",{addmk:1});
 const lm=addMonths(T,-1).slice(0,7);sfShops().forEach(s=>{if(!live(D.flows||[]).some(d=>d.kind==="sale"&&d.shop===s.id&&(d.month||"").slice(0,7)===lm&&d.status!=="reversed"))add(1,`${s.name}: sales of ${sfMonthL(lm)} not entered`,`+ Sales ${sfMonthL(lm)}`,{newk:"sale",shop:s.id,month:lm})});
 const st=sfStock();Object.entries(st).forEach(([sku,x])=>Object.entries(x.byLoc||{}).forEach(([pl,q])=>{if(q<0)add(3,`${sku} is below zero at ${sfPlaceName(pl)} (${num(q)})`,"See its movements",{tab:"journal",sku,place:pl})}));
 const chk=sfCheck().filter(r=>Math.abs(r.diff)>0);if(chk.length)add(3,`${chk.length} product${chk.length>1?"s do":" does"} not add up (more went out than came in)`,"Open the check",{tab:"check"});
 sfLow().slice(0,6).forEach(r=>add(2,`${r.sku} at ${sfPlaceName(r.place)}: ${num(r.q)} left ≈ ${Math.round(r.days)} days of sales`,"Suggest a transfer",{newk:"transfer",to:r.place,suggest:1}));
 return out.sort((a,b)=>b.sev-a.sev)}
function sfLow(){const C=SF_CFG(),out=[];const places=[...new Set(sfShops().map(s=>s.loc).filter(Boolean))];const st=sfStock();
 places.forEach(pl=>Object.entries(st).forEach(([sku,x])=>{const r=sfRate(sku,pl);if(!(r>0))return;const q=(x.byLoc||{})[pl]||0;const inbound=live(D.flows||[]).filter(d=>d.status==="shipped"&&d.to===pl).reduce((a,d)=>a+(d.lines||[]).filter(l=>l.sku===sku).reduce((b,l)=>b+sfQ(l.q),0),0);const days=(q+inbound)/r;if(days<C.lowDays)out.push({sku,place:pl,q,inbound,days,rate:r})}));return out.sort((a,b)=>a.days-b.days)}
const sfMonthL=ym=>{if(!ym)return"—";const[y,m]=ym.split("-");return`${MONTHS[+m-1]} ${y}`};
function sfMissingMarkets(){const have=items("marketplace",{all:true}).map(i=>norm(i.label));const want=["Temu","Amazon DE","Amazon FR"];return want.filter(w=>!have.includes(norm(w)))}

/* ---------- "Every unit accounted" ---------- */
function sfCheck(){const led=sfLedger();const st=sfStock();const by={};const g=s=>by[s]=by[s]||{sku:s,inn:0,out:0,sold:0,gone:0};
 led.forEach(m=>{const r=g(m.sku);const e=m.kind==="receive"?"in":moveEffect({type:m.kind});if(e==="in")r.inn+=m.qty;else if(e==="out"){r.out+=m.qty;if(m.kind==="sold")r.sold+=m.qty;else r.gone+=m.qty}else if(e==="adjust"){if(m.qty>0)r.inn+=m.qty;else r.out+=-m.qty}});
 return Object.values(by).filter(r=>r.inn||r.out).map(r=>{const x=st[r.sku]||{};const now=(x.onHand||0)+(x.quarantine||0)+(x.moving||0);const expect=r.inn-r.out;return{...r,now,expect,diff:r2(now-expect),onHand:x.onHand||0,moving:x.moving||0,quar:x.quarantine||0}}).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff)||a.sku.localeCompare(b.sku))}

/* ---------- page ---------- */
const SF_TABS=[["overview","Overview"],["where","Stock by place"],["journal","Movements"],["transfers","Transfers"],["shops","Shops"],["journey","Product journey"],["check","Every unit check"],["value","Value"],["setup","Places & shops"]];
VIEWS=(function(o){return function(){return{...o(),flow:vFlow}}})(VIEWS);
function sfTabs(cur){return`<div class="sftabs" role="tablist">${SF_TABS.map(([k,l])=>`<button type="button" role="tab" class="sftab ${cur===k?"on":""}" aria-selected="${cur===k}" data-sf="tab" data-v="${k}">${l}</button>`).join("")}</div>`}
function vFlow(v){const f=F("flow");if(f.open){const d=(S.sfEdit&&S.sfEdit.no===f.open)?S.sfEdit:(docOf("flows",f.open)||S.sfNew);if(d){v.innerHTML=sfEditor(d);sfAfter(v);return}}
 const tab=f.tab||"overview";const st=sfStock();const tot=Object.values(st).reduce((a,x)=>a+(x.onHand||0),0),mov=Object.values(st).reduce((a,x)=>a+(x.moving||0),0),inb=Object.values(st).reduce((a,x)=>a+(x.transit||0),0),val=Object.values(st).reduce((a,x)=>a+(x.value||0),0);
 const acts=can("create")?`<div class="sfnew"><button type="button" class="btn pri" data-sf="new" data-k="transfer">🚚 New transfer</button><button type="button" class="btn" data-sf="new" data-k="sale">🛒 Sales for a month</button><label class="sfmore"><select data-sf-new data-fixed="the kinds of Stock Flow paper" aria-label="Another kind of paper"><option value="">＋ Other paper…</option>${Object.entries(SF_KIND).filter(([k])=>k!=="transfer"&&k!=="sale").map(([k,x])=>`<option value="${k}">${x.ic} ${esc(x.l)}</option>`).join("")}</select></label></div>`:"";
 v.innerHTML=`${crumb([["Home","home"],["Stock Flow"]])}<div class="hdr"><div><h1>Stock Flow</h1><p class="sub">Where every unit is and where it went — every place, every country, every shop. Built only from papers; nothing is typed into stock.</p></div>${acts}</div>
 <div class="sfkpi">${sfKpi("Units in places",num(tot),"sellable, all places","ok")}${sfKpi("Moving between places",num(mov),"sent, not received yet",mov?"info":"mute")}${sfKpi("On the way from suppliers",num(inb),"shipped by suppliers","info")}${sfKpi("Stock value",gbp(val),"landed cost of the units in places","ok")}${sfKpi("Places / shops",`${sfPlaces().length} / ${sfShops().length}`,"in "+new Set(sfPlaces().map(l=>sfCountry(l.id)).filter(Boolean)).size+" countries","mute")}</div>
 ${sfTabs(tab)}<div class="sfbody">${({overview:sfOverview,where:sfWhere,journal:sfJournal,transfers:sfTransfers,shops:sfShopsTab,journey:sfJourney,check:sfCheckTab,value:sfValue,setup:sfSetupTab}[tab]||sfOverview)()}</div>`;sfAfter(v)}
const sfKpi=(l,v,s,c)=>`<div class="sfk sfk-${c}"><span>${esc(l)}</span><b>${v}</b><small>${esc(s)}</small></div>`;
function sfAfter(v){try{v.querySelectorAll("[data-sf-focus]").forEach(x=>x.focus())}catch(_){}}

function sfOverview(){const needs=sfNeeds();const st=sfStock();
 const byC={};sfPlaces().forEach(l=>{const c=sfCountry(l.id)||"";(byC[c]=byC[c]||[]).push(l)});
 const units=pl=>Object.values(st).reduce((a,x)=>a+((x.byLoc||{})[pl]||0),0);const valOf=pl=>Object.values(st).reduce((a,x)=>a+(x.batches||[]).filter(b=>b.left>0&&b.loc===pl).reduce((s,b)=>s+b.left*b.cost,0),0);
 const sev=s=>s>=3?"bad":s===2?"warn":"info";
 return`<div class="sfgrid2"><section class="card"><div class="card-h"><h2>Needs you</h2><span class="status">${needs.length?needs.length+" things":"all clear"}</span></div>
 ${needs.length?`<ul class="sfneeds">${needs.slice(0,18).map(n=>`<li class="sfn sfn-${sev(n.sev)}"><span>${esc(n.txt)}</span><button type="button" class="btn sm" data-sf="do" data-a='${esc(JSON.stringify(n.act))}'>${esc(n.btn)}</button></li>`).join("")}</ul>${needs.length>18?`<p class="status">${needs.length-18} more — they show as you settle these.</p>`:""}`:`<div class="empty">Nothing waits. Every transfer arrived, every unit adds up.</div>`}</section>
 <section class="card"><div class="card-h"><h2>Countries and places</h2><button type="button" class="btn sm" data-sf="tab" data-v="setup">Places & shops ›</button></div>
 ${Object.entries(byC).sort((a,b)=>(a[0]==="united_kingdom"?-1:b[0]==="united_kingdom"?1:a[0].localeCompare(b[0]))).map(([c,ls])=>{const u=ls.reduce((a,l)=>a+units(l.id),0);return`<div class="sfcty"><div class="sfcty-h"><b>${sfFlag(c)} ${esc(c?L("country",c)||c:"Country not set")}</b><span>${num(u)} units · ${gbp(ls.reduce((a,l)=>a+valOf(l.id),0))}</span></div>
  ${ls.map(l=>{const n=units(l.id);const shops=sfShops().filter(s=>s.loc===l.id);return`<button type="button" class="sfpl" data-sf="go" data-tab="where" data-place="${esc(l.id)}"><span>${esc(l.name)}${l.parent?` <small>in ${esc(loc(l.parent)?.name||"")}</small>`:""}${isQuarLoc(l.id)?` <small class="pill p-bad">not sellable</small>`:""}</span><span>${shops.length?`<small>${shops.map(s=>esc(s.name)).join(", ")}</small>`:""}<b class="${n<0?"neg":""}">${num(n)}</b></span></button>`}).join("")}</div>`}).join("")}
 ${(()=>{const t=live(D.flows||[]).filter(d=>d.status==="shipped");return t.length?`<div class="sfcty"><div class="sfcty-h"><b>🚚 In transit</b><span>${num(t.reduce((a,d)=>a+(d.lines||[]).reduce((b,l)=>b+sfQ(l.q),0),0))} units on ${t.length} transfer${t.length>1?"s":""}</span></div>${t.map(d=>`<button type="button" class="sfpl" data-sf="open" data-no="${esc(d.no)}"><span>${esc(d.no)} · ${sfPlaceLabel(d.from)} → ${sfPlaceLabel(d.to)}</span><b>${num((d.lines||[]).reduce((b,l)=>b+sfQ(l.q),0))}</b></button>`).join("")}</div>`:""})()}</section></div>
 <section class="card"><div class="card-h"><h2>Latest papers</h2><button type="button" class="btn sm" data-sf="tab" data-v="journal">All movements ›</button></div>${sfPaperTable(live(D.flows||[]).slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).slice(0,12))}</section>`}
function sfPaperTable(list){if(!list.length)return`<div class="empty">No papers yet. Start with <b>🚚 New transfer</b> or <b>🛒 Sales for a month</b> — or <b>🏁 Opening stock</b> for what a place already holds.</div>`;
 return`<div class="tbl"><table><tr><th>Paper</th><th>What</th><th>From → To / Shop</th><th class="n">Units</th><th>Date</th><th>State</th></tr>${list.map(d=>{const k=SF_KIND[d.kind]||{};const s=SF_ST[d.status]||[d.status,"p-mute"];const u=(d.lines||[]).reduce((a,l)=>a+(d.kind==="count"?Math.abs(sfQ(l.diff)):sfQ(l.q)),0);
  return`<tr class="sfrow" data-sf="open" data-no="${esc(d.no)}"><td><b>${esc(d.no)}</b></td><td><span class="sfkind ${k.cls||""}">${k.ic||""} ${esc(k.l||d.kind)}</span>${d.month?` <small>${sfMonthL(d.month)}</small>`:""}</td><td>${d.from?sfPlaceLabel(d.from):""}${d.from&&d.to?" → ":""}${d.to?sfPlaceLabel(d.to):""}${d.shop?` <small>${esc(sfShopName(d.shop))}</small>`:""}</td><td class="n">${num(u)}</td><td>${fmtD(d.date)}</td><td>${pill(s[0],s[1])}${sfDocState(d)}</td></tr>`}).join("")}</table></div>`}
/* red = something wrong · amber = not complete · green = complete (legend on every tab) */
function sfDocState(d){const p=sfProblems(d);if(d.status==="reversed")return"";if(p.bad.length)return` <span class="sfdot bad" title="${esc(p.bad.join(" · "))}">✕</span>`;if(p.warn.length)return` <span class="sfdot warn" title="${esc(p.warn.join(" · "))}">●</span>`;return` <span class="sfdot ok" title="Complete">✓</span>`}
const sfLegend=()=>`<p class="sflegend"><span class="sfdot ok">✓</span> complete <span class="sfdot warn">●</span> not complete <span class="sfdot bad">✕</span> something is wrong</p>`;

/* ---------- Stock by place (product × place) ---------- */
function sfWhere(){const f=F("flow");const st=sfStock();let places=sfPlaces().filter(l=>(!f.country||fIn(f.country,sfCountry(l.id)))&&(!f.company||fIn(f.company,sfCompany(l.id)))&&(!f.place||fIn(f.place,l.id)));
 const prods=stockProducts().filter(p=>(!f.brand||fIn(f.brand,p.brand))&&(!f.category||fIn(f.category,p.category))&&(!f.sku||fIn(f.sku,p.sku))&&hasQ("products",p,f.q));
 const rows=prods.map(p=>{const x=st[p.sku]||{byLoc:{}};const cells=places.map(l=>x.byLoc[l.id]||0);return{p,x,cells,sum:cells.reduce((a,b)=>a+b,0),moving:x.moving||0}}).filter(r=>f.all||r.sum||r.moving||r.cells.some(c=>c));
 if(!f.all)places=places.filter((l,i)=>rows.some(r=>r.cells[i]))||places;const idx=places.map(l=>sfPlaces().indexOf(l));
 const rows2=rows.map(r=>({...r,cells:places.map(l=>r.x.byLoc[l.id]||0)}));
 const grpC=[];places.forEach(l=>{const c=sfCountry(l.id);const g=grpC[grpC.length-1];if(g&&g.c===c)g.n++;else grpC.push({c,n:1})});
 const cell=(q,sku,pl)=>{const r=sfRate(sku,pl);const days=r>0?q/r:null;const cls=q<0?"neg":q===0?"zero":days!=null&&days<SF_CFG().lowDays?"low":"okc";return`<td class="n sfc ${cls}" data-sf="go" data-tab="journal" data-sku="${esc(sku)}" data-place="${esc(pl)}" title="${days!=null?`≈ ${Math.round(days)} days of sales`:""}">${q?num(q):"·"}</td>`};
 return`${sfFilters(["country","company","place","brand","category","sku"],{all:"Show empty rows and places"})}
 <div class="card"><div class="tbl sfmatrix"><table><tr><th rowspan="2">Product</th>${grpC.map(g=>`<th colspan="${g.n}" class="sfch">${sfFlag(g.c)} ${esc(g.c?L("country",g.c)||g.c:"—")}</th>`).join("")}<th rowspan="2" class="n">All places</th><th rowspan="2" class="n">Moving</th></tr>
 <tr>${places.map(l=>`<th class="n sfph">${esc(l.name)}</th>`).join("")}</tr>
 ${rows2.length?rows2.map(r=>`<tr><td><button type="button" class="lnk" data-sf="go" data-tab="journey" data-sku="${esc(r.p.sku)}">${esc(r.p.sku)}</button><small> ${esc((r.p.name||"").slice(0,40))}</small></td>${r.cells.map((q,i)=>cell(q,r.p.sku,places[i].id)).join("")}<td class="n"><b>${num(r.sum)}</b></td><td class="n">${r.moving?num(r.moving):"·"}</td></tr>`).join("")+`<tr class="sftot"><td>All products</td>${places.map((l,i)=>`<td class="n">${num(rows2.reduce((a,r)=>a+r.cells[i],0))}</td>`).join("")}<td class="n">${num(rows2.reduce((a,r)=>a+r.sum,0))}</td><td class="n">${num(rows2.reduce((a,r)=>a+r.moving,0))}</td></tr>`:`<tr><td colspan="${places.length+3}" class="empty">No stock in these places yet. Receive goods (4 · Receive) or enter 🏁 Opening stock.</td></tr>`}</table></div>
 <p class="sflegend"><span class="sfc okc">12</span> enough · <span class="sfc low">5</span> less than ${SF_CFG().lowDays} days of sales · <span class="sfc zero">·</span> none · <span class="sfc neg">−3</span> below zero (wrong) — press a number to see its movements</p></div>`}

/* ---------- filters (the same engine as every list: one dropdown each, Period is one dropdown) ---------- */
function sfFilters(keys,o={}){const st=sfStock();const opts={
 country:()=>[...new Set(sfPlaces().map(l=>sfCountry(l.id)).filter(Boolean))].map(c=>[c,`${sfFlag(c)} ${L("country",c)||c}`]),
 company:()=>(SET().companies||[]).filter(c=>!c.archived).map(c=>[c.id,c.name]),
 place:()=>sfPlaces().map(l=>[l.id,`${sfFlag(sfCountry(l.id))} ${l.name}`]).concat([["TRANSIT","🚚 In transit"]]),
 shop:()=>sfShops({all:true}).map(s=>[s.id,s.name]),
 kind:()=>Object.entries(SF_MOVE_L).map(([k,l])=>[k,l]),
 paper:()=>Object.entries(SF_KIND).map(([k,x])=>[k,x.ic+" "+x.l]),
 status:()=>Object.entries(SF_ST).map(([k,x])=>[k,x[0]]),
 brand:()=>items("brand").map(i=>[i.id,i.label]),
 category:()=>items("category").map(i=>[i.id,L("category",i.id)]),
 sku:()=>stockProducts().map(p=>[p.sku,`${p.sku} · ${(p.name||"").slice(0,30)}`]),
 date:()=>DATE_PRESETS};
 const lab={country:"Country",company:"Company",place:"Place",shop:"Shop",kind:"Movement",paper:"Paper",status:"State",brand:"Brand",category:"Category",sku:"Product",date:"Period"};
 const f=F("flow");const c=keys.map(k=>sel("flow",k,lab[k],opts[k]())).join("")+(keys.includes("date")&&f.date==="custom"?`<input data-f="from" type="date" value="${esc(f.from||"")}" aria-label="From"><input data-f="to" type="date" value="${esc(f.to||"")}" aria-label="To">`:"");
 return`<div class="filters sffil">${c}<input data-f="q" type="search" placeholder="Search…" aria-label="Search" value="${esc(f.q||"")}">${o.all?tog("flow","all",o.all):""}${activeCount("flow")>(f.tab?1:0)+(f.open?1:0)?`<button type="button" class="btn sm" data-sf="clear">Clear filters</button>`:""}</div>`}

/* ---------- Movements (the ledger) ---------- */
function sfJournal(){const f=F("flow");let rows=sfLedger().filter(m=>(!f.kind||fIn(f.kind,m.kind))&&(!f.place||fIn(f.place,m.from)||fIn(f.place,m.to))&&(!f.shop||fIn(f.shop,m.shop))&&(!f.sku||fIn(f.sku,m.sku))&&(!f.company||fIn(f.company,m.company||sfCompany(m.to||m.from)))&&(!f.country||fIn(f.country,sfCountry(m.to))||fIn(f.country,sfCountry(m.from)))&&inDate(m.date,f)&&(!f.q||norm([m.no,m.sku,product(m.sku)?.name,sfPlaceName(m.from),sfPlaceName(m.to),sfShopName(m.shop)].join(" ")).includes(norm(f.q))));
 const pl=f.place&&!String(f.place).includes("|")?f.place:"";const inn=rows.reduce((a,m)=>a+Math.max(0,sfSign(m,pl)*m.qty),0),out=rows.reduce((a,m)=>a+Math.max(0,-sfSign(m,pl)*m.qty),0);const shown=rows.slice(0,600);
 return`${sfFilters(["date","kind","place","country","shop","company","sku"])}
 <div class="card"><div class="card-h"><h2>${num(rows.length)} movements</h2><span class="status">in ${num(inn)} · out ${num(out)}${pl?` · at ${esc(sfPlaceName(pl))}`:""}${rows.length>600?" · showing the newest 600":""}</span></div>
 <div class="tbl"><table><tr><th>Date</th><th>Paper</th><th>Movement</th><th>Product</th><th class="n">Units</th><th>From</th><th>To</th><th>Shop</th><th>Company</th></tr>
 ${shown.map(m=>{const s=sfSign(m,pl);return`<tr><td>${fmtD(m.date)}</td><td>${m.col==="flows"?`<button type="button" class="lnk" data-sf="open" data-no="${esc(m.no)}">${esc(m.no)}</button>`:`<button type="button" class="lnk" data-open="${esc(m.col)}" data-id="${esc(m.no)}">${esc(m.no)}</button>`}</td><td><span class="sfmv sfmv-${esc(m.kind)}">${esc(SF_MOVE_L[m.kind]||L("moveType",m.kind)||m.kind)}</span></td><td>${esc(m.sku)}</td><td class="n ${s<0?"neg":s>0?"pos":""}">${s>0?"+":s<0?"−":""}${num(Math.abs(m.qty))}</td><td>${m.from?sfPlaceLabel(m.from):"—"}</td><td>${m.to?sfPlaceLabel(m.to):"—"}</td><td>${esc(sfShopName(m.shop))}</td><td>${esc(sfCoName(m.company||sfCompany(m.to||m.from)))}</td></tr>`}).join("")||`<tr><td colspan="9" class="empty">Nothing matches these filters.</td></tr>`}</table></div></div>`}

/* ---------- Transfers board ---------- */
function sfTransfers(){const f=F("flow");const list=live(D.flows||[]).filter(d=>(d.kind==="transfer"||d.kind==="removal")&&(!f.place||fIn(f.place,d.from)||fIn(f.place,d.to))&&(!f.country||fIn(f.country,sfCountry(d.to))||fIn(f.country,sfCountry(d.from)))&&inDate(d.date,f));
 const cols=[["draft","Draft"],["packed","Packed"],["shipped","On the way"],["short","Arrived short — settle"],["received","Received"]];const T=today();
 const colOf=d=>d.status==="received"&&(d.lines||[]).some(l=>l.qRecv!==""&&l.qRecv!=null&&sfQ(l.qRecv)<sfQ(l.q)&&!l.short)?"short":d.status;
 return`${sfFilters(["date","place","country"])}<div class="sfboard">${cols.map(([k,l])=>{const ds=list.filter(d=>colOf(d)===k).sort((a,b)=>(b.date||"").localeCompare(a.date||""));return`<div class="sfcol sfcol-${k}"><div class="sfcol-h"><b>${l}</b><span>${ds.length}</span></div>
  ${ds.slice(0,k==="received"?15:60).map(d=>{const u=(d.lines||[]).reduce((a,x)=>a+sfQ(x.q),0);const days=d.status==="shipped"?Math.round((Date.parse(T)-Date.parse(d.shippedAt||d.date))/864e5):null;return`<button type="button" class="sfcard ${days!=null&&days>SF_CFG().transitDays?"late":""}" data-sf="open" data-no="${esc(d.no)}"><b>${esc(d.no)}</b><span>${sfPlaceLabel(d.from)}<br>→ ${sfPlaceLabel(d.to)}</span><small>${num(u)} units · ${(d.lines||[]).length} products${d.ref?` · ${esc(d.ref)}`:""}${days!=null?` · ${days} days on the way`:""}</small></button>`}).join("")||`<div class="empty sm">—</div>`}</div>`}).join("")}</div>`}

/* ---------- Shops ---------- */
function sfShopsTab(){const f=F("flow");const st=sfStock();const T=today();
 const list=sfShops({all:!!f.all}).filter(s=>(!f.company||fIn(f.company,s.company))&&(!f.country||fIn(f.country,s.country||sfCountry(s.loc)))&&(!f.shop||fIn(f.shop,s.id)));
 const row=s=>{const avail=Object.values(st).reduce((a,x)=>a+Math.max(0,(x.byLoc||{})[s.loc]||0),0);const al=Object.values(st).reduce((a,x)=>a+((x.alloc||{})[s.id]||0),0);const s30=stockMoves().filter(m=>m.type==="sold"&&m.channel===s.id&&(m.date||"")>=addDays(T,-30)).reduce((a,m)=>a+sfQ(m.qty),0),s90=stockMoves().filter(m=>m.type==="sold"&&m.channel===s.id&&(m.date||"")>=addDays(T,-90)).reduce((a,m)=>a+sfQ(m.qty),0);
  const last=live(D.flows||[]).filter(d=>d.kind==="sale"&&d.shop===s.id&&d.status!=="reversed").map(d=>d.month||"").sort().pop();const cover=s90?Math.round(avail/(s90/90)):null;const lm=addMonths(T,-1).slice(0,7);
  return`<tr><td><b>${esc(s.name)}</b>${s.active===false?` <small class="pill p-mute">off</small>`:""}<br><small>${esc(L("marketplace",s.mp)||s.mp||"—")}</small></td><td>${sfFlag(s.country||sfCountry(s.loc))} ${esc(L("country",s.country||sfCountry(s.loc))||"—")}</td><td>${esc(sfCoName(s.company))||`<span class="sfdot warn">●</span> not set`}</td><td>${s.loc?sfPlaceLabel(s.loc):`<span class="sfdot bad">✕</span> not set`}</td><td class="n">${num(avail)}</td><td class="n">${al?num(al):"·"}</td><td class="n">${num(s30)}</td><td class="n">${num(s90)}</td><td class="n ${cover!=null&&cover<SF_CFG().lowDays?"neg":""}">${cover==null?"—":cover+" d"}</td><td>${last?sfMonthL(last):`<span class="sfdot warn">●</span> none`}${last&&last<lm?` <span class="sfdot warn" title="${esc(sfMonthL(lm))} not entered">●</span>`:""}</td><td><button type="button" class="btn sm" data-sf="new" data-k="sale" data-shop="${esc(s.id)}">+ Sales</button></td></tr>`};
 return`${sfFilters(["country","company","shop"],{all:"Show shops that are off"})}<div class="card"><div class="card-h"><h2>${list.length} shops</h2><button type="button" class="btn sm" data-sf="tab" data-v="setup">Add / change shops ›</button></div>
 ${list.length?`<div class="tbl"><table><tr><th>Shop</th><th>Country</th><th>Company</th><th>Sells from</th><th class="n">Units there</th><th class="n">Set aside</th><th class="n">Sold 30 d</th><th class="n">Sold 90 d</th><th class="n">Cover</th><th>Last sales entered</th><th></th></tr>${list.map(row).join("")}</table></div>${sfLegend()}<p class="status">Several shops can sell from the same place (e.g. eBay shops from Unit 112) — "Units there" is the shared stock; "Set aside" is what you kept for that shop.</p>`:`<div class="empty">No shops yet — add them in <b>Places & shops</b>.</div>`}</div>`}

/* ---------- Product journey ---------- */
function sfJourney(){const f=F("flow");const sku=f.sku&&!String(f.sku).includes("|")?f.sku:"";const p=sku&&product(sku);
 const pick=`<div class="filters sffil">${sel("flow","sku","Product",stockProducts().map(p=>[p.sku,`${p.sku} · ${(p.name||"").slice(0,40)}`]))}</div>`;
 if(!p)return pick+`<div class="card empty">Choose a product to see its whole way: ordered → shipped → received → moved → sold.</div>`;
 const st=sfStock()[sku]||stockOf(sku);const ev=[];
 live(D.purchases).forEach(po=>(po.lines||[]).filter(l=>l.sku===sku).forEach(l=>ev.push({d:po.date,t:"Ordered",x:`${sfQ(l.q)} on ${po.no} from ${pname(po.party)}`,c:"purchases",no:po.no,cls:"buy"})));
 live(D.shipments).forEach(sh=>{let q=0;try{q=shipLinesExpanded(sh).filter(l=>l.sku===sku).reduce((a,l)=>a+sfQ(l.q),0)}catch(_){}if(q)ev.push({d:sh.dispatch||sh.eta||sh.date,t:"Shipped by supplier",x:`${q} on ${sh.no} (${L("shipStatus",sh.status)||sh.status})`,c:"shipments",no:sh.no,cls:"ship"})});
 sfLedger().filter(m=>m.sku===sku).forEach(m=>ev.push({d:m.date,t:SF_MOVE_L[m.kind]||m.kind,x:`${num(m.qty)}${m.from?" from "+sfPlaceName(m.from):""}${m.to?" to "+sfPlaceName(m.to):""}${m.shop?" · "+sfShopName(m.shop):""}`,c:m.col==="flows"?"":m.col,no:m.no,cls:m.kind}));
 ev.sort((a,b)=>(a.d||"").localeCompare(b.d||""));const places=Object.entries(st.byLoc||{}).filter(([,q])=>q);const max=Math.max(1,...places.map(([,q])=>Math.abs(q)));
 return pick+`<div class="sfgrid2"><section class="card"><div class="card-h"><h2>${esc(sku)} · ${esc(p.name||"")}</h2></div>
 <div class="sfkpi sm">${sfKpi("In places",num(st.onHand),"sellable","ok")}${sfKpi("Moving",num(st.moving||0),"between places","info")}${sfKpi("From suppliers",num(st.transit),"on the way","info")}${sfKpi("On order",num(st.onOrder),"not shipped yet","mute")}${sfKpi("Sold 90 d",num(st.sold90),"all shops","mute")}</div>
 <h3>Where it is now</h3>${places.length?places.map(([pl,q])=>`<div class="sfbar"><span>${sfPlaceLabel(pl)}</span><i style="width:${Math.max(2,Math.abs(q)/max*100)}%" class="${q<0?"neg":""}"></i><b>${num(q)}</b></div>`).join(""):`<p class="status">Nowhere yet.</p>`}</section>
 <section class="card"><div class="card-h"><h2>Its way, step by step</h2><span class="status">${ev.length} steps</span></div><ol class="sftl">${ev.map(e=>`<li class="sftl-${esc(e.cls)}"><span class="sftl-d">${fmtD(e.d)}</span><b>${esc(e.t)}</b> ${esc(e.x)} ${e.no?(e.c?`<button type="button" class="lnk" data-open="${esc(e.c)}" data-id="${esc(e.no)}">${esc(e.no)}</button>`:`<button type="button" class="lnk" data-sf="open" data-no="${esc(e.no)}">${esc(e.no)}</button>`):""}</li>`).join("")||"<li>Nothing yet.</li>"}</ol></section></div>`}

/* ---------- Every unit check ---------- */
function sfCheckTab(){const f=F("flow");const rows=sfCheck().filter(r=>(!f.sku||fIn(f.sku,r.sku))&&(f.all||r.diff||r.moving));const bad=rows.filter(r=>r.diff).length;
 /* supplier side: units shipped by suppliers on delivered shipments vs units received from those shipments */
 const sup=[];live(D.shipments).filter(s=>s.status==="delivered"&&!s.historic).forEach(sh=>{let ls=[];try{ls=shipLinesExpanded(sh)}catch(_){}const by={};ls.forEach(l=>{if(l.sku)by[l.sku]=(by[l.sku]||0)+sfQ(l.q)});Object.entries(by).forEach(([sku,q])=>{const r=live(D.receipts).filter(x=>x.src===sh.no).reduce((a,x)=>a+(x.lines||[]).filter(l=>l.sku===sku).reduce((b,l)=>b+sfQ(l.q),0),0);if(r!==q)sup.push({sh:sh.no,sku,q,r})})});
 return`${sfFilters(["sku"],{all:"Show every product"})}<div class="card"><div class="card-h"><h2>Every unit accounted</h2><span class="status">${bad?`<span class="sfdot bad">✕</span> ${bad} product${bad>1?"s do":" does"} not add up`:`<span class="sfdot ok">✓</span> every product adds up`}</span></div>
 <p class="status">Came in (received + opening + returns + count up) − went out (sold + lost + samples + write-off + count down) must equal what is in places + damaged + moving. A difference means more went out of a place than it had — open the product and fix the paper.</p>
 <div class="tbl"><table><tr><th>Product</th><th class="n">Came in</th><th class="n">Went out</th><th class="n">Should be</th><th class="n">In places</th><th class="n">Damaged</th><th class="n">Moving</th><th class="n">Difference</th><th></th></tr>
 ${rows.map(r=>`<tr class="${r.diff?"bad":""}"><td>${esc(r.sku)}</td><td class="n">${num(r.inn)}</td><td class="n">${num(r.out)}</td><td class="n">${num(r.expect)}</td><td class="n">${num(r.onHand)}</td><td class="n">${num(r.quar)}</td><td class="n">${num(r.moving)}</td><td class="n"><b>${r.diff?num(r.diff):"✓"}</b></td><td><button type="button" class="btn sm" data-sf="go" data-tab="journal" data-sku="${esc(r.sku)}">Movements</button></td></tr>`).join("")||`<tr><td colspan="9" class="empty">Nothing to show.</td></tr>`}</table></div></div>
 <div class="card"><div class="card-h"><h2>Supplier shipments vs what was received</h2><span class="status">${sup.length?`<span class="sfdot warn">●</span> ${sup.length} lines differ`:`<span class="sfdot ok">✓</span> all match`}</span></div>${sup.length?`<div class="tbl"><table><tr><th>Shipment</th><th>Product</th><th class="n">Shipped</th><th class="n">Received</th><th class="n">Difference</th></tr>${sup.map(x=>`<tr><td><button type="button" class="lnk" data-open="shipments" data-id="${esc(x.sh)}">${esc(x.sh)}</button></td><td>${esc(x.sku)}</td><td class="n">${num(x.q)}</td><td class="n">${num(x.r)}</td><td class="n ${x.r<x.q?"neg":""}">${num(x.r-x.q)}</td></tr>`).join("")}</table></div>`:""}</div>`}

/* ---------- Value ---------- */
function sfValue(){const st=sfStock();const by={};Object.entries(st).forEach(([sku,x])=>(x.batches||[]).filter(b=>b.left>0).forEach(b=>{const pl=b.loc||"";const k=pl;const o=by[k]=by[k]||{pl,q:0,v:0};o.q+=b.left;o.v+=b.left*b.cost}));
 const rows=Object.values(by);const grp=(fn)=>{const g={};rows.forEach(r=>{const k=fn(r)||"—";const o=g[k]=g[k]||{k,q:0,v:0};o.q+=r.q;o.v+=r.v});return Object.values(g).sort((a,b)=>b.v-a.v)};
 const t=(title,list,lab)=>`<section class="card"><div class="card-h"><h2>${title}</h2></div><div class="tbl"><table><tr><th>${lab}</th><th class="n">Units</th><th class="n">Landed value</th><th class="n">£ / unit</th></tr>${list.map(r=>`<tr><td>${r.k}</td><td class="n">${num(r.q)}</td><td class="n">${gbp(r.v)}</td><td class="n">${r.q?gbp2(r.v/r.q):"—"}</td></tr>`).join("")}<tr class="sftot"><td>All</td><td class="n">${num(list.reduce((a,r)=>a+r.q,0))}</td><td class="n">${gbp(list.reduce((a,r)=>a+r.v,0))}</td><td></td></tr></table></div></section>`;
 return`<div class="sfgrid2">${t("By company",grp(r=>esc(sfCoName(sfCompany(r.pl))||"Company not set")),"Company")}${t("By country",grp(r=>r.pl==="TRANSIT"?"🚚 In transit":sfFlag(sfCountry(r.pl))+" "+esc(L("country",sfCountry(r.pl))||"Country not set")),"Country")}</div>${t("By place",grp(r=>sfPlaceLabel(r.pl)),"Place")}<p class="status">Landed cost travels with each unit (oldest batch first): a transfer between companies only changes the place — your choice of 11 Dec; a transfer price can be switched on later.</p>`}

/* ---------- Places & shops (the centre: everything here feeds every dropdown) ---------- */
function sfSetupTab(){const ro=!(S.isOwner||can("setup"));const C=SF_CFG();const cos=(SET().companies||[]).filter(c=>!c.archived);const st=sfStock();
 const co=(v,attr)=>`<select ${attr} data-src="company" ${ro?"disabled":""}><option value="">—</option>${cos.map(c=>`<option value="${esc(c.id)}" ${v===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select>`;
 const cty=(v,attr)=>`<select ${attr} data-src="list:country" ${ro?"disabled":""}><option value="">—</option>${items("country").map(i=>`<option value="${esc(i.id)}" ${v===i.id?"selected":""}>${sfFlag(i.id)} ${esc(i.label)}</option>`).join("")}</select>`;
 const pls=(v,attr,o={})=>`<select ${attr} data-src="loc" ${ro?"disabled":""}><option value="">${o.none||"—"}</option>${sfPlaces().filter(l=>l.id!==o.not).map(l=>`<option value="${esc(l.id)}" ${v===l.id?"selected":""}>${sfFlag(sfCountry(l.id))} ${esc(l.name)}</option>`).join("")}</select>`;
 const kinds=(v,attr)=>`<select ${attr} data-src="list:locationKind" ${ro?"disabled":""}><option value="">—</option>${items("locationKind").map(i=>`<option value="${esc(i.id)}" ${v===i.id?"selected":""}>${esc(i.label)}</option>`).join("")}</select>`;
 const mks=(v,attr)=>`<select ${attr} data-src="list:marketplace" ${ro?"disabled":""}><option value="">—</option>${items("marketplace").map(i=>`<option value="${esc(i.id)}" ${v===i.id?"selected":""}>${esc(i.label)}</option>`).join("")}</select>`;
 const units=pl=>Object.values(st).reduce((a,x)=>a+((x.byLoc||{})[pl]||0),0);
 const guess=sfGuesses();const miss=sfMissingMarkets();
 return`<div class="card"><div class="card-h"><h2>Places</h2><span class="status">country → place → shelf; each place belongs to a company</span>${ro?"":`<button type="button" class="btn sm" data-sf="addplace">+ Add a place</button>${guess.length?`<button type="button" class="btn sm pri" data-sf="guess">Fill what I can guess (${guess.length})</button>`:""}`}</div>
 <div class="tbl"><table><tr><th>Place</th><th>Inside</th><th>Kind</th><th>Country</th><th>Company</th><th>Sellable</th><th class="n">Units now</th></tr>
 ${sfPlaces({all:true}).map(l=>`<tr class="${l.archived?"mute":""}"><td><input value="${esc(l.name||"")}" data-sf-pl="${esc(l.id)}:name" aria-label="Name of the place" ${ro?"disabled":""}></td><td>${pls(l.parent||"",`data-sf-pl="${esc(l.id)}:parent" aria-label="Inside which place"`,{none:"— (top)",not:l.id})}</td><td>${kinds(l.kind||"",`data-sf-pl="${esc(l.id)}:kind" aria-label="Kind"`)}</td><td>${cty(l.country||"",`data-sf-pl="${esc(l.id)}:country" aria-label="Country"`)}${!l.country&&sfCountry(l.id)?`<small> (from ${esc(loc(l.parent)?.name||"")})</small>`:""}</td><td>${co(l.company||"",`data-sf-pl="${esc(l.id)}:company" aria-label="Company"`)}</td><td>${isQuarLoc(l.id)?`<span class="pill p-bad">no</span>`:`<span class="pill p-ok">yes</span>`}</td><td class="n">${num(units(l.id))}</td></tr>`).join("")}</table></div></div>
 <div class="card"><div class="card-h"><h2>Shops</h2><span class="status">every marketplace account; each sells from one place</span>${ro?"":`<button type="button" class="btn sm pri" data-sf="addshop">+ Add a shop</button><label class="sfmore"><select data-sf-quick data-fixed="quick shop kinds" aria-label="Quick add"><option value="">Quick add…</option>${items("marketplace").map(i=>`<option value="${esc(i.id)}">+ ${esc(i.label)} shop</option>`).join("")}</select></label>${miss.length?`<button type="button" class="btn sm" data-sf="addmk">Add ${esc(miss.join(", "))} to marketplaces</button>`:""}`}</div>
 ${sfShops({all:true}).length?`<div class="tbl"><table><tr><th>Shop name</th><th>Marketplace</th><th>Company</th><th>Country</th><th>Sells from</th><th>On</th></tr>${sfShops({all:true}).map(s=>`<tr><td><input value="${esc(s.name||"")}" data-sf-sh="${esc(s.id)}:name" aria-label="Shop name" ${ro?"disabled":""}></td><td>${mks(s.mp||"",`data-sf-sh="${esc(s.id)}:mp" aria-label="Marketplace"`)}</td><td>${co(s.company||"",`data-sf-sh="${esc(s.id)}:company" aria-label="Company"`)}</td><td>${cty(s.country||"",`data-sf-sh="${esc(s.id)}:country" aria-label="Country"`)}</td><td>${pls(s.loc||"",`data-sf-sh="${esc(s.id)}:loc" aria-label="Sells from"`)}${s.loc?"":` <span class="sfdot bad">✕</span>`}</td><td><input type="checkbox" ${s.active!==false?"checked":""} data-sf-sh="${esc(s.id)}:active" aria-label="Shop is on" ${ro?"disabled":""}></td></tr>`).join("")}</table></div>`:`<div class="empty">No shops yet. Use <b>Quick add</b> (e.g. "+ eBay shop") — name, company and place are filled from the marketplace; change what differs.</div>`}</div>
 <div class="card"><div class="card-h"><h2>How Stock Flow helps</h2><span class="status">your settings — the tool watches these by itself</span></div><div class="sfset">
 <label>A transfer is "late" after <input type="number" min="1" value="${C.transitDays}" data-sf-cfg="transitDays" ${ro?"disabled":""}> days on the way</label>
 <label>Warn when a place has less than <input type="number" min="1" value="${C.lowDays}" data-sf-cfg="lowDays" ${ro?"disabled":""}> days of sales</label>
 <label>"Suggest what to send" fills a place up to <input type="number" min="1" value="${C.coverDays}" data-sf-cfg="coverDays" ${ro?"disabled":""}> days of sales</label>
 <label><input type="checkbox" ${C.allowMinus?"checked":""} data-sf-cfg="allowMinus" ${ro?"disabled":""}> Let a paper send more than a place has (not recommended — the check then shows it red)</label></div></div>`}
/* country / company a place most likely has, from its name and the place it sits in */
function sfGuesses(){const out=[];sfPlaces({all:true}).forEach(l=>{const n=String(l.name||"")+" "+String(l.id||"");let c="";
 if(/\b(US|USA)\b|TMB|united states/i.test(n))c="usa";else if(/\bCA\b|canada|YYZ/i.test(n))c="canada";else if(/\bDE\b|germany/i.test(n))c="germany";else if(/\bFR\b|france/i.test(n))c="france";else if(/\bUK\b|\bGB\b|london|station road|E13|unit\s*\d|shed|stairs|loft|returns|damag|quarant|3pl/i.test(n)||l.parent)c=l.parent?(sfCountry(l.parent)||"united_kingdom"):"united_kingdom";
 if(!l.country&&c&&!(l.parent&&sfCountry(l.parent)===c&&!/\b(US|CA|DE|FR)\b/.test(n)))out.push({id:l.id,k:"country",v:c})});return out.filter(g=>items("country",{all:true}).some(i=>i.id===g.v)||g.v==="france")}

/* ---------- the paper (full page) ---------- */
function sfProblems(d){const k=SF_KIND[d.kind]||{};const bad=[],warn=[];const C=SF_CFG();
 if(k.from&&!d.from)bad.push("From which place?");if(k.to&&!d.to)bad.push("To which place?");if(k.from&&k.to&&d.from&&d.from===d.to)bad.push("From and To are the same place");
 if(k.shop===1&&!d.shop)bad.push("Which shop?");if(d.kind==="sale"&&!d.month)bad.push("Which month?");if(d.kind==="sale"&&d.shop&&!sfShop(d.shop)?.loc&&!d.from)bad.push("The shop does not say which place it sells from");
 const lines=(d.lines||[]).filter(l=>l.sku||sfQ(l.q));if(!lines.length)warn.push("No products yet");
 lines.forEach((l,i)=>{if(!l.sku)bad.push(`Line ${i+1}: which product?`);else if(!product(l.sku))bad.push(`Line ${i+1}: ${l.sku} is not in Products`);if(d.kind!=="count"&&!(sfQ(l.q)>0))bad.push(`Line ${i+1}: how many?`)});
 const from=d.kind==="sale"?(d.from||sfShop(d.shop)?.loc):d.from;
 if(from&&["draft","packed"].includes(d.status||"draft")&&!["count","opening","return","allocate"].includes(d.kind)&&!C.allowMinus){const need={};lines.forEach(l=>{if(l.sku)need[l.sku]=(need[l.sku]||0)+sfQ(l.q)});Object.entries(need).forEach(([sku,q])=>{const a=sfAvail(sku,from);if(q>a)bad.push(`${sku}: ${num(q)} asked, only ${num(a)} at ${sfPlaceName(from)}`)})}
 if(d.status==="received")lines.forEach(l=>{if(l.qRecv!==""&&l.qRecv!=null&&sfQ(l.qRecv)<sfQ(l.q)&&!l.short)warn.push(`${l.sku}: ${num(sfQ(l.q)-sfQ(l.qRecv))} missing — still coming, lost or claim?`)});
 if((d.kind==="transfer")&&d.from&&d.to&&sfCompany(d.from)&&sfCompany(d.to)&&sfCompany(d.from)!==sfCompany(d.to))warn.push(`Between companies (${sfCoName(sfCompany(d.from))} → ${sfCoName(sfCompany(d.to))}) — only the place changes`);
 return{bad,warn:warn.filter(w=>!/^Between companies/.test(w)||d.status==="draft")}}
function sfEditor(d){const k=SF_KIND[d.kind]||{};const isNew=!docOf("flows",d.no);const ro=!(can("edit")||can("create"))||["posted","reversed"].includes(d.status)||(d.status==="received"&&!(d.lines||[]).some(l=>l.qRecv!==""&&l.qRecv!=null&&sfQ(l.qRecv)<sfQ(l.q)));
 const st=d.status||"draft";const s=SF_ST[st]||[st,"p-mute"];const P=sfProblems(d);const edH=["draft"].includes(st)&&!ro;
 const pls=(f,lab)=>`<div class="f"><label for="sf_${f}">${lab}</label><select id="sf_${f}" data-sfk="${f}" data-src="loc" ${edH?"":"disabled"}><option value="">— choose —</option>${sfPlaces().filter(l=>f!=="to"||l.id!==d.from).map(l=>`<option value="${esc(l.id)}" ${d[f]===l.id?"selected":""}>${sfFlag(sfCountry(l.id))} ${esc(l.name)}${f==="from"?` · ${num(Object.values(sfStock()).reduce((a,x)=>a+Math.max(0,(x.byLoc||{})[l.id]||0),0))} units`:""}</option>`).join("")}</select></div>`;
 const shop=`<div class="f"><label for="sf_shop">Shop</label><select id="sf_shop" data-sfk="shop" data-src="shop" ${edH?"":"disabled"}><option value="">— choose —</option>${sfShops().map(x=>`<option value="${esc(x.id)}" ${d.shop===x.id?"selected":""}>${esc(x.name)} · ${esc(L("marketplace",x.mp)||"")}</option>`).join("")}</select></div>`;
 const months=[];for(let i=0;i<14;i++)months.push(addMonths(today(),-i).slice(0,7));
 const month=`<div class="f"><label for="sf_month">Month</label><select id="sf_month" data-sfk="month" data-fixed="the last 14 months" ${edH?"":"disabled"}>${months.map(m=>`<option value="${m}" ${d.month===m?"selected":""}>${sfMonthL(m)}</option>`).join("")}</select></div>`;
 const from=d.kind==="sale"?(d.from||sfShop(d.shop)?.loc):d.from;
 const head=[k.from?pls("from",d.kind==="count"?"Place counted":"From"):"",k.to?pls("to",d.kind==="return"?"Good ones go to":"To"):"",k.shop?shop:"",d.kind==="sale"?month:"",
  `<div class="f"><label for="sf_date">Date</label><input id="sf_date" type="date" data-sfk="date" value="${esc(d.date||today())}" ${edH?"":"disabled"}></div>`,
  d.kind==="transfer"||d.kind==="removal"?`<div class="f"><label for="sf_ref">FBA shipment ID / reference</label><input id="sf_ref" data-sfk="ref" value="${esc(d.ref||"")}" placeholder="e.g. FBA17XYZ123" ${["draft","packed"].includes(st)&&!ro?"":"disabled"}></div><div class="f"><label for="sf_carrier">Courier · tracking</label><input id="sf_carrier" data-sfk="carrier" value="${esc(d.carrier||"")}" placeholder="UPS 1Z999…" ${["draft","packed","shipped"].includes(st)&&!ro?"":"disabled"}></div><div class="f"><label for="sf_ctn">Cartons</label><input id="sf_ctn" type="number" min="0" data-sfk="ctn" value="${esc(d.ctn||"")}" ${["draft","packed"].includes(st)&&!ro?"":"disabled"}></div>`:"",
  `<div class="f w"><label for="sf_notes">Note</label><input id="sf_notes" data-sfk="notes" value="${esc(d.notes||"")}" ${ro?"disabled":""}></div>`].join("");
 const showRecv=["shipped","received"].includes(st)&&(d.kind==="transfer"||d.kind==="removal");
 const prodOpts=sku=>`<option value="">— product —</option>`+stockProducts().filter(p=>p.status!=="archived"||p.sku===sku).map(p=>{const a=from?sfAvail(p.sku,from):null;return`<option value="${esc(p.sku)}" ${sku===p.sku?"selected":""}>${esc(p.sku)} · ${esc((p.name||"").slice(0,38))}${a!=null&&!["opening","return","count"].includes(d.kind)?` · ${num(a)} there`:""}</option>`}).join("");
 const lines=(d.lines&&d.lines.length?d.lines:[{sku:"",q:""}]);
 const lrow=(l,i)=>{const a=l.sku&&from?sfAvail(l.sku,from):null;const over=a!=null&&!["opening","return","count","allocate"].includes(d.kind)&&sfQ(l.q)>a&&edH;const sys=d.kind==="count"&&l.sku&&d.from?sfAvail(l.sku,d.from):null;
  return`<tr class="${over?"bad":""}"><td>${i+1}</td><td><select data-sfl="${i}:sku" data-src="sku" aria-label="Product, line ${i+1}" ${edH?"":"disabled"}>${prodOpts(l.sku)}</select></td>
  ${d.kind==="count"?`<td class="n">${sys==null?"—":num(sys)}</td><td><input type="number" min="0" step="1" data-sfl="${i}:q" value="${esc(l.q??"")}" aria-label="Counted, line ${i+1}" ${edH?"":"disabled"}></td><td class="n ${sfQ(l.diff??(sys!=null&&l.q!==""?sfQ(l.q)-sys:0))<0?"neg":"pos"}">${l.q!==""&&sys!=null?num(st==="posted"?sfQ(l.diff):sfQ(l.q)-sys):"—"}</td>`:
  `<td><input type="number" min="0" step="1" data-sfl="${i}:q" value="${esc(l.q??"")}" aria-label="Units, line ${i+1}" ${edH?"":"disabled"}></td><td class="n ${over?"neg":""}">${a==null||["opening","return"].includes(d.kind)?"":num(a)}${over?` <button type="button" class="btn sm" data-sf="fitline" data-i="${i}">Set to ${num(a)}</button>`:""}</td>`}
  ${d.kind==="opening"?`<td><input type="number" min="0" step="0.01" data-sfl="${i}:cost" value="${esc(l.cost??"")}" aria-label="£ per unit, line ${i+1}" ${edH?"":"disabled"}></td>`:""}
  ${d.kind==="return"?`<td><select data-sfl="${i}:cond" data-fixed="good or damaged" ${edH?"":"disabled"}><option value="">Good — to the place</option><option value="damaged" ${l.cond==="damaged"?"selected":""}>Damaged — to quarantine</option></select></td>`:""}
  ${showRecv?`<td><input type="number" min="0" step="1" data-sfl="${i}:qRecv" value="${esc(l.qRecv??(st==="shipped"?sfQ(l.q):""))}" aria-label="Received, line ${i+1}" ${st==="shipped"&&!ro?"":"disabled"}></td><td>${st==="received"&&l.qRecv!==""&&l.qRecv!=null&&sfQ(l.qRecv)<sfQ(l.q)?`<select data-sfl="${i}:short" data-fixed="what happened to the missing units" ${ro&&l.short?"disabled":""}><option value="">${num(sfQ(l.q)-sfQ(l.qRecv))} missing — choose…</option><option value="coming" ${l.short==="coming"?"selected":""}>Still coming</option><option value="claim" ${l.short==="claim"?"selected":""}>Claim opened (counted as lost)</option><option value="lost" ${l.short==="lost"?"selected":""}>Lost</option></select>`:""}</td>`:""}
  <td>${edH?`<button type="button" class="btn sm" data-sf="delline" data-i="${i}" aria-label="Remove line ${i+1}">✕</button>`:""}</td></tr>`};
 const units=lines.reduce((a,l)=>a+sfQ(l.q),0);
 const next=sfNext(d,P);
 return`${crumb([["Home","home"],["Stock Flow","flow"],[isNew?"New "+k.l.toLowerCase():d.no]])}
 <div class="hdr"><div><h1>${k.ic||""} ${isNew?"New "+esc(k.l.toLowerCase()):esc(d.no)+" · "+esc(k.l)}</h1><p class="sub">${esc(k.hint||"")}</p></div><div class="acts">${pill(s[0],s[1])}<button type="button" class="btn" data-sf="close">← Back to Stock Flow</button></div></div>
 <div class="sfsteps">${sfSteps(d)}</div>
 ${next?`<div class="sfnext sfn-${next.cls}"><b>Next:</b> ${esc(next.t)} ${next.btn?`<button type="button" class="btn pri" data-sf="${next.act}">${esc(next.btn)}</button>`:""}</div>`:""}
 ${P.bad.length?`<div class="sfprob bad"><b>✕ Fix before going on:</b><ul>${P.bad.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}${P.warn.length?`<div class="sfprob warn"><b>● Not complete:</b><ul>${P.warn.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`:""}
 <div class="card"><div class="form sfhead">${head}</div></div>
 <div class="card"><div class="card-h"><h2>Products</h2><span class="status">${lines.filter(l=>l.sku).length} products · ${num(units)} units${from&&!["opening","return"].includes(d.kind)?` · availability at ${esc(sfPlaceName(from))}`:""}</span>
 ${edH?`<button type="button" class="btn sm" data-sf="addline">+ Line</button><button type="button" class="btn sm" data-sf="paste">📋 Paste lines</button>${d.kind==="transfer"&&d.to?`<button type="button" class="btn sm pri" data-sf="suggest">✨ Suggest what to send</button>`:""}${d.kind==="count"&&d.from?`<button type="button" class="btn sm" data-sf="countall">List everything at this place</button>`:""}${d.kind==="sale"?`<button type="button" class="btn sm" data-sf="lastmonth">Same products as last time</button>`:""}`:""}</div>
 <div class="tbl"><table class="sflines"><tr><th>#</th><th>Product</th>${d.kind==="count"?`<th class="n">System</th><th>Counted</th><th class="n">Difference</th>`:`<th>Units</th><th class="n">${["opening","return"].includes(d.kind)?"":"Available"}</th>`}${d.kind==="opening"?"<th>£ per unit</th>":""}${d.kind==="return"?"<th>Condition</th>":""}${showRecv?"<th>Received</th><th>Missing</th>":""}<th></th></tr>${lines.map(lrow).join("")}</table></div></div>
 <div class="sfbtns">${sfButtons(d,P,ro)}</div>${sfLegend()}`}
function sfSteps(d){const st=d.status||"draft";const tr=d.kind==="transfer"||d.kind==="removal";const steps=tr?[["draft","Draft"],["packed","Packed"],["shipped","On the way"],["received","Received"]]:[["draft","Draft"],["posted","Done"]];const i=steps.findIndex(s=>s[0]===st);
 return steps.map((s,n)=>`<span class="sfstep ${n<i?"done":n===i?"cur":""}">${n<i?"✓ ":""}${s[1]}</span>`).join('<span class="sfarrow">›</span>')+(st==="reversed"?` <span class="pill p-mute">Reversed</span>`:"")}
function sfNext(d,P){const st=d.status||"draft";const tr=d.kind==="transfer"||d.kind==="removal";
 if(st==="reversed")return null;if(P.bad.length)return{t:"put right what is marked ✕ below",cls:"bad"};
 if(st==="draft"){if(!(d.lines||[]).some(l=>l.sku))return{t:tr&&d.to?"add the products — or let MY TOOL suggest what to send":"add the products",cls:"warn",btn:tr&&d.to?"✨ Suggest what to send":"",act:"suggest"};return tr?{t:"pack it, then mark it packed (or straight on the way)",cls:"info",btn:"📦 Mark packed",act:"pack"}:{t:"post it — stock changes only when you post",cls:"info",btn:"✔ Post",act:"post"}}
 if(st==="packed")return{t:"when the courier collects, mark it on the way",cls:"info",btn:"🚚 Mark on the way",act:"ship"};
 if(st==="shipped")return{t:`when it arrives at ${sfPlaceName(d.to)}, check the units and receive`,cls:"info",btn:"📥 Receive",act:"receive"};
 if(st==="received"&&P.warn.some(w=>/missing/.test(w)))return{t:"say what happened to the missing units (each line)",cls:"warn"};
 return null}
function sfButtons(d,P,ro){if(!(can("edit")||can("create")))return"";const st=d.status||"draft";const tr=d.kind==="transfer"||d.kind==="removal";const b=[];const isNew=!docOf("flows",d.no);
 if(st==="draft"){b.push(`<button type="button" class="btn" data-sf="save">💾 Save draft</button>`);if(tr){b.push(`<button type="button" class="btn" data-sf="pack" ${P.bad.length?"disabled":""}>📦 Mark packed</button><button type="button" class="btn pri" data-sf="ship" ${P.bad.length?"disabled":""}>🚚 Mark on the way</button>`)}else b.push(`<button type="button" class="btn pri" data-sf="post" ${P.bad.length?"disabled":""}>✔ Post</button>`);if(!isNew)b.push(`<button type="button" class="btn danger" data-sf="deldraft">Delete draft</button>`)}
 if(st==="packed")b.push(`<button type="button" class="btn" data-sf="todraft">← Back to draft</button><button type="button" class="btn" data-sf="save">💾 Save</button><button type="button" class="btn pri" data-sf="ship" ${P.bad.length?"disabled":""}>🚚 Mark on the way</button>`);
 if(st==="shipped")b.push(`<button type="button" class="btn" data-sf="save">💾 Save</button><button type="button" class="btn pri" data-sf="receive">📥 Receive</button>`);
 if(st==="received")b.push(`<button type="button" class="btn" data-sf="save">💾 Save</button>`);
 if(["posted","shipped","received","packed"].includes(st))b.push(`<button type="button" class="btn danger" data-sf="reverse">↩ Reverse this paper</button>`);
 return b.join("")}

/* ---------- actions ---------- */
function sfDraft(){const f=F("flow");return S.sfEdit&&S.sfEdit.no===f.open?S.sfEdit:(S.sfEdit=JSON.parse(JSON.stringify(docOf("flows",f.open)||S.sfNew||{})))}
function sfNo(kind){const p=(SF_KIND[kind]||{}).p||"SF";const yy=today().slice(2,4);const nums=(D.flows||[]).map(d=>String(d.no||"")).filter(n=>n.startsWith(p+"-"+yy+"-")).map(n=>+n.split("-")[2]||0);return`${p}-${yy}-${String((nums.length?Math.max(...nums):0)+1).padStart(4,"0")}`}
function sfNew(kind,o={}){if(!can("create")){toast("Your role cannot create papers");return}const k=SF_KIND[kind];if(!k)return;const d={no:sfNo(kind),id:"",kind,status:"draft",date:today(),lines:[],company:"",...o};
 if(kind==="sale"){d.month=o.month||addMonths(today(),-1).slice(0,7);if(d.shop)d.from=sfShop(d.shop)?.loc||""}
 if(k.from&&!d.from){const def=sfPlaces().find(l=>l.default&&l.default.sell)||sfPlaces()[0];if(def&&kind!=="opening")d.from=def.id}
 if(kind==="damage"||kind==="lost"||kind==="sample"||kind==="writeoff"){}
 if(kind==="return"&&!d.to){const r=sfPlaces().find(l=>/return/i.test(l.name))||sfPlaces()[0];d.to=r&&r.id}
 d.id=d.no;S.sfNew=d;S.sfEdit=JSON.parse(JSON.stringify(d));S.f.flow={...(S.f.flow||{}),open:d.no};
 if(o.suggest)setTimeout(()=>sfSuggest(),50);go("flow",{},{force:true})}
async function sfSave(status,extra={},label){const d=sfDraft();if(!d||!d.no)return false;const was=docOf("flows",d.no);
 d.lines=(d.lines||[]).filter(l=>l.sku||sfQ(l.q));if(status)d.status=status;Object.assign(d,extra);d.company=d.company||sfCompany(d.from||d.to)||(sfShop(d.shop)||{}).company||"";
 const k=SF_KIND[d.kind]||{};const txt=label||`${d.no} ${k.l||d.kind} ${status?"→ "+(SF_ST[status]||[status])[0]:"saved"}`;
 const ok=await writeDoc("flows",d.no,{...d,id:d.no,updatedAt:nowIso(),by:uid||"local"},txt);if(ok===false)return false;
 S.sfNew=null;S.sfEdit=null;_sfM=null;_sfS=null;if(!was)toast(`${d.no} saved`);return true}
function sfGo(o){const f={...(S.f.flow||{})};delete f.open;["sku","place","kind","shop"].forEach(k=>delete f[k]);Object.assign(f,o);S.f.flow=f;S.sfEdit=null;S.sfNew=null;go("flow",{},{force:true})}
function sfSuggest(){const d=sfDraft();if(!d.to){toast("Choose where it goes first");return}const C=SF_CFG();const st=sfStock();const out=[];
 Object.entries(st).forEach(([sku,x])=>{const r=sfRate(sku,d.to);const have=(x.byLoc||{})[d.to]||0;const inbound=live(D.flows||[]).filter(t=>t.status==="shipped"&&t.to===d.to&&t.no!==d.no).reduce((a,t)=>a+(t.lines||[]).filter(l=>l.sku===sku).reduce((b,l)=>b+sfQ(l.q),0),0);
  const want=r>0?Math.ceil(r*C.coverDays-have-inbound):0;const avail=d.from?sfAvail(sku,d.from):0;const q=Math.min(want,avail);if(q>0)out.push({sku,q,why:`${num(have+inbound)} there/coming, sells ≈ ${num(r*30)}/month`})});
 if(!out.length){toast(d.from?"Nothing needs sending: the place has enough for "+C.coverDays+" days, or there is no sales history for it yet":"Choose From as well");return}
 d.lines=(d.lines||[]).filter(l=>l.sku).concat(out.filter(o=>!(d.lines||[]).some(l=>l.sku===o.sku)).map(o=>({sku:o.sku,q:o.q,why:o.why})));toast(`${out.length} products suggested for ${C.coverDays} days of sales — change any number`);render()}
function sfPaste(){const txt=prompt("Paste lines: one product per line — SKU and units (e.g. LMN-WH-06  120). EAN or product name also work.");if(!txt)return;const d=sfDraft();let n=0,miss=[];
 txt.split(/\r?\n/).forEach(line=>{const t=line.trim();if(!t)return;const m=t.match(/(-?\d[\d,]*)\s*$/)||t.match(/^(-?\d[\d,]*)\s+/);const q=m?sfQ(m[1]):0;const key=(m?t.replace(m[0],""):t).trim().replace(/[\t,;]+$/,"");
  const p=product(key)||stockProducts().find(p=>norm(p.sku)===norm(key)||(p.ean||[]).includes(key)||norm(p.name)===norm(key))||stockProducts().find(p=>norm(key).length>3&&norm(p.name).includes(norm(key)));
  if(p&&q){const ex=(d.lines||[]).find(l=>l.sku===p.sku);if(ex)ex.q=q;else(d.lines=d.lines||[]).push({sku:p.sku,q});n++}else miss.push(key||t)});
 toast(`${n} lines added${miss.length?` · not found: ${miss.slice(0,3).join(", ")}`:""}`,{ms:6000});render()}
async function sfApplyGuess(){if(!(S.isOwner||can("setup")))return;const g=sfGuesses();if(!g.length){toast("Nothing more to guess");return}if(!items("country",{all:true}).some(i=>i.id==="france")&&g.some(x=>x.v==="france"))await sfAddList("country",[{id:"france",label:"France"}]);
 const ls=(SET().locations||[]).map(l=>{const x=g.find(y=>y.id===l.id);return x?{...l,[x.k]:x.v}:l});await setupPatch(["locations"],ls,`Country filled on ${g.length} places (guessed from their names — change any)`);_sfS=null;render()}
async function sfAddList(k,add){const def=listDef(k);const cur=def.items||[];const nw=add.filter(a=>!cur.some(i=>i.id===a.id||norm(i.label)===norm(a.label)));if(!nw.length)return;await setupPatch(["lists",k,"items"],cur.concat(nw),`${nw.map(a=>a.label).join(", ")} added to ${def.label||k}`)}
async function sfAddMarkets(){const m=sfMissingMarkets();const map={"Temu":{id:"temu",label:"Temu",feePct:0,fulfilGbp:0},"Amazon DE":{id:"amazon_de",label:"Amazon DE",feePct:15,fulfilGbp:3.2},"Amazon FR":{id:"amazon_fr",label:"Amazon FR",feePct:15,fulfilGbp:3.2}};await sfAddList("marketplace",m.map(x=>map[x]).filter(Boolean));if(m.includes("Amazon FR")&&!items("country",{all:true}).some(i=>i.id==="france"))await sfAddList("country",[{id:"france",label:"France"}]);render()}
async function sfShopAdd(mp){if(!(S.isOwner||can("setup")))return;const mk=mp?item("marketplace",mp):null;const shops=SET().shops||[];const same=shops.filter(s=>s.mp===mp).length;const id="SH"+(shops.reduce((a,s)=>Math.max(a,+String(s.id).replace(/\D/g,"")||0),0)+1);
 const ctry=mp&&/_us$/.test(mp)?"usa":mp&&/_ca$/.test(mp)?"canada":mp&&/_de$/.test(mp)?"germany":mp&&/_fr$/.test(mp)?"france":"united_kingdom";const lc=mk&&mk.loc&&loc(mk.loc)?mk.loc:"";
 const s={id,name:mk?`${mk.label}${same||/ebay|tiktok/i.test(mk.label)?" "+(same+1):""}`:"New shop",mp:mp||"",company:lc?sfCompany(lc):"",country:ctry,loc:lc,active:true};
 await setupPatch(["shops"],shops.concat([s]),`Shop ${s.name} added`);render()}
async function sfSetPatch(arrKey,id,field,val){if(!(S.isOwner||can("setup")))return;const list=(SET()[arrKey]||[]).map(x=>x.id===id?{...x,[field]:val}:x);const nm=(list.find(x=>x.id===id)||{}).name||id;await setupPatch([arrKey],list,`${arrKey==="shops"?"Shop":"Place"} ${nm}: ${field} changed`);_sfS=null;render()}
pickReg("shop",{label:"Shops",word:"shop",ids:()=>(SET().shops||[]).map(s=>s.id),opts:()=>sfShops().map(s=>[s.id,s.name]),add:async name=>{const shops=SET().shops||[];const id="SH"+(shops.reduce((a,s)=>Math.max(a,+String(s.id).replace(/\D/g,"")||0),0)+1);const ok=await setupPatch(["shops"],shops.concat([{id,name,active:true,country:"united_kingdom"}]),`Shop ${name} added`);return ok===false?null:id}});

document.addEventListener("click",async e=>{const b=e.target.closest("[data-sf]");if(!b||S.view?.k!=="flow")return;const a=b.dataset.sf;const f=F("flow");
 try{if(a==="tab")return sfGo({tab:b.dataset.v});
  if(a==="go")return sfGo({tab:b.dataset.tab,...(b.dataset.sku?{sku:b.dataset.sku}:{}),...(b.dataset.place?{place:b.dataset.place}:{})});
  if(a==="open"){S.sfEdit=null;S.sfNew=null;S.f.flow={...f,open:b.dataset.no};return go("flow",{},{force:true})}
  if(a==="close"){if(S.sfEdit&&JSON.stringify(S.sfEdit)!==JSON.stringify(docOf("flows",f.open)||S.sfNew)&&!confirm("Leave without saving the changes?"))return;const g={...f};delete g.open;S.f.flow=g;S.sfEdit=null;S.sfNew=null;return go("flow",{},{force:true})}
  if(a==="new")return sfNew(b.dataset.k,{...(b.dataset.shop?{shop:b.dataset.shop}:{})});
  if(a==="clear"){S.f.flow={tab:f.tab};return go("flow",{},{force:true})}
  if(a==="do"){const o=JSON.parse(b.dataset.a||"{}");if(o.open){S.f.flow={...f,open:o.open};return go("flow",{},{force:true})}if(o.guess)return sfApplyGuess();if(o.addmk)return sfAddMarkets();if(o.newk)return sfNew(o.newk,{...(o.shop?{shop:o.shop}:{}),...(o.month?{month:o.month}:{}),...(o.to?{to:o.to}:{}),...(o.suggest?{suggest:1}:{})});return sfGo(o)}
  if(a==="guess")return sfApplyGuess();if(a==="addmk")return sfAddMarkets();if(a==="addshop")return sfShopAdd("");
  if(a==="addplace"){const nm=prompt("Name of the new place (e.g. FBA DE, 3PL New Jersey, Shelf B)");if(!nm)return;const ls=SET().locations||[];const id="L"+(ls.reduce((m,l)=>Math.max(m,+String(l.id).replace(/\D/g,"")||0),0)+1);await setupPatch(["locations"],ls.concat([{id,name:nm.trim()}]),`Place ${nm} added`);return render()}
  const d=sfDraft();
  if(a==="addline"){(d.lines=d.lines||[]).push({sku:"",q:""});return render()}
  if(a==="delline"){d.lines.splice(+b.dataset.i,1);return render()}
  if(a==="fitline"){const l=d.lines[+b.dataset.i];const from=d.kind==="sale"?(d.from||sfShop(d.shop)?.loc):d.from;l.q=sfAvail(l.sku,from);return render()}
  if(a==="paste")return sfPaste();if(a==="suggest")return sfSuggest();
  if(a==="countall"){const st=sfStock();Object.entries(st).forEach(([sku,x])=>{const q=(x.byLoc||{})[d.from]||0;if(q&&!(d.lines||[]).some(l=>l.sku===sku))(d.lines=d.lines||[]).push({sku,q:""})});d.lines=(d.lines||[]).filter(l=>l.sku);toast("Every product with stock at this place is listed — type what you counted");return render()}
  if(a==="lastmonth"){const prev=live(D.flows||[]).filter(x=>x.kind==="sale"&&x.shop===d.shop&&x.no!==d.no).sort((x,y)=>(y.month||"").localeCompare(x.month||""))[0];if(!prev){toast("No earlier sales of this shop yet");return}(prev.lines||[]).forEach(l=>{if(!(d.lines||[]).some(x=>x.sku===l.sku))(d.lines=d.lines||[]).push({sku:l.sku,q:""})});d.lines=(d.lines||[]).filter(l=>l.sku);return render()}
  if(a==="save"){if(await sfSave(null))render();return}
  if(a==="deldraft"){if(!confirm(`Delete draft ${d.no}?`))return;await updateDoc("flows",d.no,{deletedAt:nowIso(),deletedBy:uid||"local"},`${d.no} draft deleted`);S.f.flow={tab:"overview"};S.sfEdit=null;return go("flow",{},{force:true})}
  if(a==="todraft"){if(await sfSave("draft"))render();return}
  const P=sfProblems(d);
  if(["post","pack","ship"].includes(a)&&P.bad.length){toast("Fix what is marked ✕ first");return render()}
  if(a==="post"){if(d.kind==="count"){d.lines.forEach(l=>{l.diff=sfQ(l.q)-sfAvail(l.sku,d.from)})}
   const k=SF_KIND[d.kind];if(!(await ccAskSF(`Post ${d.no} — ${k.l}?`,sfSummary(d))))return;if(await sfSave("posted",{postedAt:nowIso()}))render();return}
  if(a==="pack"){if(await sfSave("packed",{packedAt:nowIso()}))render();return}
  if(a==="ship"){if(!(await ccAskSF(`${d.no} leaves ${sfPlaceName(d.from)} now?`,sfSummary(d)+`<p>The units leave ${esc(sfPlaceName(d.from))} and show as <b>In transit</b> until they are received at ${esc(sfPlaceName(d.to))}.</p>`)))return;if(await sfSave("shipped",{shippedAt:d.shippedAt||today()}))render();return}
  if(a==="receive"){(d.lines||[]).forEach(l=>{if(l.qRecv===""||l.qRecv==null)l.qRecv=sfQ(l.q)});const short=(d.lines||[]).filter(l=>sfQ(l.qRecv)<sfQ(l.q));if(!(await ccAskSF(`Receive ${d.no} at ${sfPlaceName(d.to)}?`,sfSummary(d)+(short.length?`<p class="err">${short.length} line${short.length>1?"s are":" is"} short — you will be asked what happened to the missing units.</p>`:"<p>Every unit arrived.</p>"))))return;if(await sfSave("received",{receivedAt:d.receivedAt||today()}))render();return}
  if(a==="reverse"){const why=prompt(`Reverse ${d.no}? Its stock effect is undone; the paper stays in the history. Why?`);if(!why)return;if(await sfSave("reversed",{reversedAt:nowIso(),reverseWhy:why},`${d.no} reversed: ${why}`))render();return}
 }catch(err){console.error(err);toast("That step stopped: "+(err.message||err))}});
async function ccAskSF(title,html){if(typeof ccAsk==="function"){try{const r=await ccAsk({title,html,yes:"Yes, go on",no:"Go back"});return r==="yes"}catch(_){}}return confirm(title)}
function sfSummary(d){const lines=(d.lines||[]).filter(l=>l.sku);return`<ul>${lines.slice(0,12).map(l=>`<li>${esc(l.sku)} · ${num(d.kind==="count"?sfQ(l.diff):sfQ(l.q))}${d.kind==="count"?" difference":" units"}</li>`).join("")}${lines.length>12?`<li>… ${lines.length-12} more</li>`:""}</ul>`}
document.addEventListener("change",e=>{if(S.view?.k!=="flow")return;const t=e.target;
 if(t.matches("[data-sf-new]")){const k=t.value;t.value="";if(k)sfNew(k);return}
 if(t.matches("[data-sf-quick]")){const k=t.value;t.value="";if(k)sfShopAdd(k);return}
 if(t.matches("[data-sf-pl]")){const[id,fl]=t.dataset.sfPl.split(":");return sfSetPatch("locations",id,fl,t.value)}
 if(t.matches("[data-sf-sh]")){const[id,fl]=t.dataset.sfSh.split(":");return sfSetPatch("shops",id,fl,t.type==="checkbox"?t.checked:t.value)}
 if(t.matches("[data-sf-cfg]")){if(!(S.isOwner||can("setup")))return;const k=t.dataset.sfCfg;const v=t.type==="checkbox"?t.checked:Math.max(1,+t.value||1);return setupPatch(["stockFlow"],{...(SET().stockFlow||{}),[k]:v},`Stock Flow setting ${k} = ${v}`).then(()=>render())}
 const d=S.sfEdit;if(!d)return;
 if(t.matches("[data-sfk]")){d[t.dataset.sfk]=t.value;if(t.dataset.sfk==="shop"&&d.kind==="sale"){d.from=sfShop(t.value)?.loc||"";d.company=sfShop(t.value)?.company||""}return render()}
 if(t.matches("[data-sfl]")){const[i,fl]=t.dataset.sfl.split(":");d.lines=d.lines||[];while(d.lines.length<=+i)d.lines.push({sku:"",q:""});d.lines[+i][fl]=t.value;if(fl==="sku"&&+i===d.lines.length-1&&t.value)d.lines.push({sku:"",q:""});return render()}},true);

/* ---------- menu: 6 · Stock Flow (in place of Sell) ---------- */
(function(){try{let m=NAV_MODULES.find(x=>x.k==="sell");const items=[["Overview","flow",{tab:"overview"}],["Stock by place","flow",{tab:"where"}],["Movements","flow",{tab:"journal"}],["Transfers","flow",{tab:"transfers"}],["Shops","flow",{tab:"shops"}],["Product journey","flow",{tab:"journey"}],["Every unit check","flow",{tab:"check"}],["Value by company / country","flow",{tab:"value"}],["Places & shops","flow",{tab:"setup"}],["Marketplace P&L (eBay)","mkt"]];
 if(!m){m={k:"sell",l:"Stock Flow",ic:"trend",items:[]};const i=NAV_MODULES.findIndex(x=>x.k==="stock");NAV_MODULES.splice(i>=0?i+1:NAV_MODULES.length,0,m)}
 m.l="Stock Flow";m.items=items;NAV_OF_PAGE.flow="sell";NAV_OF_PAGE.mkt="sell"}catch(e){console.warn("stockflow menu",e)}})();
chRegister({k:"stockflow",title:"Stock Flow — where every unit is (places, countries, shops)",hint:"Stock by place · movements · transfers · shops · every unit check",page:"stock",words:"stock flow inventory movement movements warehouse fba 3pl country shop shops transfer where units",run:()=>sfGo({tab:"overview"})});
chRegister({k:"sftransfer",title:"New transfer (UK → FBA US / CA / EU, 3PL …)",hint:"Draft → Packed → On the way → Received",page:"stock",words:"transfer send fba shipment inventory move warehouse removal",run:()=>sfNew("transfer")});
chRegister({k:"sfsale",title:"Sales for a month (one shop)",hint:"how many of each product a shop sold",page:"stock",words:"sales sold month shop ebay tiktok temu amazon",run:()=>sfNew("sale")});
chRegister({k:"sfother",title:"Stock paper: returns, damaged, lost, samples, write-off, count, opening",hint:"each with its reason; posted papers are reversed, never changed",page:"stock",words:"return returns damaged lost sample write-off count opening stock",run:()=>sfGo({tab:"overview"})});
chRegister({k:"sfplaces",title:"Places & shops (countries, warehouses, marketplace accounts)",hint:"the centre every Stock Flow dropdown comes from",page:"setup",words:"places locations warehouse shops marketplace accounts country company",run:()=>sfGo({tab:"setup"})});
/* Data health: what Stock Flow finds wrong is also in the one health list */
HEALTH_EXTRA.push(add=>{try{sfNeeds().filter(n=>n.sev>=2).forEach(n=>add("stockflow",n.sev,n.txt,n.act&&n.act.open?"flows":null,n.act&&n.act.open||null))}catch(_){}});
/* the Stock page points here */
(function(){try{const o=vStock;vStock=function(v){o(v);try{const h=v.querySelector(".hdr .acts")||v.querySelector(".hdr");if(h&&!h.querySelector("[data-sf-link]")){const b=document.createElement("button");b.className="btn";b.type="button";b.dataset.sfLink="1";b.textContent="🗺 Stock Flow — by place, shop, country";b.onclick=()=>sfGo({tab:"where"});h.appendChild(b)}}catch(_){}};VIEWS=(function(o2){return function(){return{...o2(),stock:vStock}}})(VIEWS)}catch(_){}})();

const SF_CSS=`.sftabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:14px 0 12px}.sftab{border:0;background:none;padding:9px 14px;font:inherit;color:var(--muted);border-bottom:3px solid transparent;cursor:pointer;border-radius:8px 8px 0 0}.sftab:hover{background:var(--soft)}.sftab.on{color:var(--acc);border-bottom-color:var(--acc);font-weight:600}
.sfkpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0}.sfkpi.sm{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}.sfk{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:2px}.sfk span{color:var(--muted);font-size:12.5px}.sfk b{font-size:22px}.sfk small{color:var(--muted)}.sfk-ok{border-left-color:var(--ok)}.sfk-info{border-left-color:var(--info)}.sfk-warn{border-left-color:var(--warn)}.sfk-mute{border-left-color:var(--line)}
.sfnew{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sfmore select{min-width:170px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--fg);font:inherit;cursor:pointer}.sfgrid2{display:grid;grid-template-columns:1.2fr 1fr;gap:12px}@media(max-width:900px){.sfgrid2{grid-template-columns:1fr}}
.sfneeds{list-style:none;margin:0;padding:0}.sfn{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 10px;border-left:4px solid var(--line);border-radius:8px;margin:5px 0;background:var(--soft)}.sfn-bad{border-left-color:var(--bad);background:var(--bad-bg)}.sfn-warn{border-left-color:var(--warn);background:var(--warn-bg)}.sfn-info{border-left-color:var(--info)}
.sfcty{border:1px solid var(--line);border-radius:10px;margin:8px 0;overflow:hidden}.sfcty-h{display:flex;justify-content:space-between;padding:8px 12px;background:var(--soft)}.sfpl{display:flex;justify-content:space-between;width:100%;border:0;border-top:1px solid var(--line);background:var(--card);padding:7px 12px;font:inherit;text-align:left;cursor:pointer;gap:8px}.sfpl:hover{background:var(--hover)}.sfpl small{color:var(--muted)}
.neg{color:var(--bad)!important;font-weight:600}.pos{color:var(--ok)}.sfrow{cursor:pointer}.sfrow:hover{background:var(--hover)}
.sfkind{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12.5px;background:var(--soft)}.sfk-tr{background:var(--info-bg);color:var(--info)}.sfk-sale{background:var(--ok-bg);color:var(--ok)}.sfk-bad{background:var(--bad-bg);color:var(--bad)}.sfk-in{background:var(--ok-bg);color:var(--ok)}.sfk-al,.sfk-cnt,.sfk-out{background:var(--soft);color:var(--fg)}
.sfdot{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;font-size:11px;font-weight:700}.sfdot.ok{background:var(--ok-bg);color:var(--ok)}.sfdot.warn{background:var(--warn-bg);color:var(--warn)}.sfdot.bad{background:var(--bad-bg);color:var(--bad)}.sflegend{color:var(--muted);font-size:12.5px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 2px}
.sfmatrix td.sfc{cursor:pointer;min-width:58px}.sfc.okc{background:var(--ok-bg)}.sfc.low{background:var(--warn-bg);color:var(--warn);font-weight:600}.sfc.zero{color:var(--muted)}.sfc.neg{background:var(--bad-bg)}span.sfc{padding:1px 8px;border-radius:6px}.sfch{text-align:center;background:var(--soft)}.sfph{font-weight:500;font-size:12.5px;white-space:nowrap}.sftot td{font-weight:600;border-top:2px solid var(--line)}
.sfboard{display:grid;grid-template-columns:repeat(5,minmax(190px,1fr));gap:10px;overflow-x:auto}.sfcol{background:var(--soft);border-radius:12px;padding:8px;min-height:120px}.sfcol-h{display:flex;justify-content:space-between;padding:4px 6px 8px}.sfcol-short{background:var(--warn-bg)}.sfcard{display:flex;flex-direction:column;gap:3px;width:100%;text-align:left;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:8px 10px;margin:0 0 8px;font:inherit;cursor:pointer}.sfcard small{color:var(--muted)}.sfcard.late{border-left:4px solid var(--bad)}
.sfbar{display:grid;grid-template-columns:190px 1fr 60px;gap:8px;align-items:center;margin:4px 0}.sfbar i{display:block;height:12px;border-radius:6px;background:var(--acc)}.sfbar i.neg{background:var(--bad)}.sfbar b{text-align:right}
.sftl{list-style:none;padding:0;margin:0;border-left:3px solid var(--line);margin-left:6px}.sftl li{padding:6px 10px 6px 14px;position:relative}.sftl li:before{content:"";position:absolute;left:-8px;top:12px;width:12px;height:12px;border-radius:50%;background:var(--card);border:3px solid var(--acc)}.sftl-sold:before{border-color:var(--ok)!important}.sftl-lost:before,.sftl-writeoff:before{border-color:var(--bad)!important}.sftl-d{color:var(--muted);font-size:12.5px;margin-right:6px;display:inline-block;min-width:68px}
.sfsteps{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0 10px}.sfstep{padding:5px 12px;border-radius:999px;background:var(--soft);color:var(--muted)}.sfstep.done{background:var(--ok-bg);color:var(--ok)}.sfstep.cur{background:var(--acc);color:#fff;font-weight:600}.sfarrow{color:var(--muted)}
.sfnext{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-radius:12px;border-left:4px solid var(--info);background:var(--info-bg);margin:8px 0}.sfnext.sfn-warn{border-left-color:var(--warn);background:var(--warn-bg)}.sfnext.sfn-bad{border-left-color:var(--bad);background:var(--bad-bg)}
.sfprob{border-radius:12px;padding:8px 14px;margin:8px 0}.sfprob ul{margin:4px 0 0 18px;padding:0}.sfprob.bad{background:var(--bad-bg);color:var(--bad)}.sfprob.warn{background:var(--warn-bg);color:var(--warn)}
.sfhead{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}.sflines input[type=number]{width:110px}.sflines select{min-width:260px;max-width:420px}.sflines tr.bad td{background:var(--bad-bg)}.sfbtns{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin:12px 0}
.sfset{display:grid;gap:10px}.sfset input[type=number]{width:80px;margin:0 6px}.sffil{margin-bottom:10px}`;
(function(){try{if(!document.getElementById("sfcss")){const s=document.createElement("style");s.id="sfcss";s.textContent=SF_CSS;document.head.appendChild(s)}}catch(_){}})();
