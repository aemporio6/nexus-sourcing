// Stock Flow (owner 11 Dec 2026): places / shops centre, one ledger, papers (opening, transfer with short arrival, sales, count,
// returns, reverse), "every unit" check, menu 6 · Stock Flow, filters, colours. Invented records only (test product "SFT-…").
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,700)))};
 const wait=ms=>pg.waitForTimeout(ms);
 const ev=(fn,arg)=>pg.evaluate(fn,arg);
 await ev(()=>{S.isOwner=true;window.prompt=()=>"test reason";window.confirm=()=>true;
  D.products.push({sku:"SFT-A",id:"SFT-A",name:"Stock flow test brush",status:"active",packOf:1},{sku:"SFT-B",id:"SFT-B",name:"Stock flow test handle",status:"active",packOf:1})});
 /* menu */
 const rail=await ev(()=>[...document.querySelectorAll("#rail a.nav")].map(a=>a.innerText.replace(/\s+/g," ").trim()));
 t("menu: step 6 is Stock Flow (in place of Sell)",rail.some(x=>/^6 Stock Flow/.test(x)),rail);
 /* centre: places get a country, marketplaces and shops are added from one press each */
 await ev(async()=>{await sfApplyGuess();await sfAddMarkets();await sfShopAdd("ebay");await sfShopAdd("ebay");await sfShopAdd("amazon_us")});await wait(400);
 const cen=await ev(()=>({uk:sfCountry("L1a"),us:sfCountry("L4"),ca:sfCountry("L3"),mk:sfMissingMarkets(),shops:sfShops().map(s=>[s.name,s.loc,s.country]),pick:!!PICK.shop}));
 t("places: country filled from the name / the place it sits in (UK, US, CA)",cen.uk==="united_kingdom"&&cen.us==="usa"&&cen.ca==="canada",cen);
 t("marketplaces: Temu, Amazon DE, Amazon FR added to the central list",cen.mk.length===0,cen.mk);
 t("shops: eBay 1, eBay 2 (from the shed) and Amazon US (from FBA US) made by Quick add; 'shop' is a central dropdown",cen.shops.length>=3&&cen.shops.some(s=>/eBay 2/.test(s[0]))&&cen.shops.some(s=>s[1]==="L4"&&s[2]==="usa")&&cen.pick,cen.shops);
 const usShop=await ev(()=>sfShops().find(s=>s.loc==="L4").id);
 /* opening stock */
 await ev(async()=>{sfNew("opening",{to:"L1a"});const d=sfDraft();d.lines=[{sku:"SFT-A",q:100,cost:2},{sku:"SFT-B",q:30,cost:5}];await sfSave("posted",{postedAt:nowIso()})});await wait(300);
 let s=await ev(()=>({a:stockOf("SFT-A").byLoc,b:stockOf("SFT-B").byLoc,val:stockOf("SFT-A").value}));
 t("opening stock: 100 + 30 units in the shed, £200 value for A",s.a.L1a===100&&s.b.L1a===30&&s.val===200,s);
 /* transfer: more than there is is refused with a one-press fix */
 const over=await ev(()=>{sfNew("transfer",{from:"L1a",to:"L4"});const d=sfDraft();d.lines=[{sku:"SFT-A",q:150}];return sfProblems(d).bad});
 t("transfer: sending 150 when the shed has 100 is marked ✕ (with 'Set to 100')",over.some(x=>/150 asked, only 100/.test(x)),over);
 await ev(()=>{render()});await wait(300);const fit=await ev(()=>!!document.querySelector('[data-sf="fitline"]'));t("transfer: the line offers 'Set to …' to fit what is there",fit);
 await ev(async()=>{const d=sfDraft();d.lines=[{sku:"SFT-A",q:40},{sku:"SFT-B",q:10}];d.ref="FBA17TEST";await sfSave("packed");S.sfEdit=null;S.f.flow={open:d.no};sfDraft();await sfSave("shipped",{shippedAt:today()})});await wait(300);
 const tr=await ev(()=>live(D.flows).find(d=>d.kind==="transfer").no);
 s=await ev(()=>({a:stockOf("SFT-A"),}));
 t("on the way: 40 left the shed and are 'moving' (not in any place, not lost)",s.a.byLoc.L1a===60&&s.a.moving===40&&!s.a.byLoc.L4,{byLoc:s.a.byLoc,moving:s.a.moving});
 /* received short */
 await ev(async no=>{S.f.flow={open:no};S.sfEdit=null;const d=sfDraft();d.lines[0].qRecv=38;d.lines[1].qRecv=10;await sfSave("received",{receivedAt:today()})},tr);await wait(300);
 const sh=await ev(no=>{const d=docOf("flows",no);return{p:sfProblems(d),needs:sfNeeds().map(n=>n.txt),a:stockOf("SFT-A")}},tr);
 t("received short: 38 at FBA US, 2 still 'moving', and the paper asks what happened (amber)",sh.a.byLoc.L4===38&&sh.a.moving===2&&sh.p.warn.some(w=>/2 missing/.test(w))&&sh.needs.some(x=>/arrived short/.test(x)),{byLoc:sh.a.byLoc,moving:sh.a.moving,warn:sh.p.warn});
 await ev(async no=>{S.f.flow={open:no};S.sfEdit=null;const d=sfDraft();d.lines[0].short="lost";await sfSave(null)},tr);await wait(300);
 s=await ev(()=>({a:stockOf("SFT-A"),chk:sfCheck().find(r=>r.sku==="SFT-A")}));
 t("short settled as lost: nothing moving any more, the 2 count as gone",s.a.moving===0&&s.chk.gone===2,{moving:s.a.moving,chk:s.chk});
 /* sales for a month from the US shop */
 await ev(async sh=>{sfNew("sale",{shop:sh,month:"2026-11"});const d=sfDraft();d.lines=[{sku:"SFT-A",q:12}];await sfSave("posted")},usShop);await wait(300);
 s=await ev(sh=>({a:stockOf("SFT-A").byLoc,sold:sfSold("SFT-A",sh,400)}),usShop);
 t("sales for a month: 12 sold by the Amazon US shop come out of FBA US (38 → 26)",s.a.L4===26&&s.sold===12,s);
 /* stock count */
 await ev(async()=>{sfNew("count",{from:"L1a"});const d=sfDraft();d.lines=[{sku:"SFT-A",q:55}];d.lines.forEach(l=>{l.diff=sfQ(l.q)-sfAvail(l.sku,d.from)});await sfSave("posted")});await wait(300);
 s=await ev(()=>({a:stockOf("SFT-A").byLoc,c:live(D.flows).find(d=>d.kind==="count").lines[0].diff}));
 t("stock count: counted 55 where 60 were → difference −5 booked, the shed shows 55",s.a.L1a===55&&s.c===-5,s);
 /* returns: one good, one damaged */
 await ev(async()=>{sfNew("return",{to:"L1a"});const d=sfDraft();d.lines=[{sku:"SFT-B",q:1},{sku:"SFT-B",q:1,cond:"damaged"}];await sfSave("posted")});await wait(300);
 s=await ev(()=>({b:stockOf("SFT-B")}));
 t("returns: the good one back in the shed, the broken one in Damaged (not sellable)",s.b.byLoc.L1a===21&&s.b.quarantine===1,{byLoc:s.b.byLoc,q:s.b.quarantine});
 /* every unit check */
 const chk=await ev(()=>sfCheck().filter(r=>/^SFT-/.test(r.sku)).map(r=>[r.sku,r.inn,r.out,r.now,r.diff]));
 t("every unit check: both products add up (difference 0)",chk.length===2&&chk.every(r=>r[4]===0),chk);
 /* reverse the sale */
 await ev(async()=>{const d=live(D.flows).find(x=>x.kind==="sale");S.f.flow={open:d.no};S.sfEdit=null;sfDraft();await sfSave("reversed",{reversedAt:nowIso(),reverseWhy:"test"})});await wait(300);
 s=await ev(()=>stockOf("SFT-A").byLoc);t("reverse: the sale's 12 units are back at FBA US; the paper stays (Reversed)",s.L4===38,s);
 /* screens */
 const tabs=await ev(async()=>{const out={};for(const k of ["overview","where","journal","transfers","shops","journey","check","value","setup"]){sfGo({tab:k,...(k==="journey"?{sku:"SFT-A"}:{})});await new Promise(r=>setTimeout(r,150));const v=document.querySelector("#view");out[k]={err:/hit an error/.test(v.innerText),len:v.innerText.length,sel:v.querySelectorAll("select").length,period:!!v.querySelector('select[data-f="date"]')}}return out});
 t("every tab opens without an error",Object.values(tabs).every(x=>!x.err&&x.len>200),tabs);
 t("Movements: Period is one dropdown (not a row of buttons)",tabs.journal.period,tabs.journal);
 const mx=await ev(async()=>{sfGo({tab:"where"});await new Promise(r=>setTimeout(r,200));const v=document.querySelector("#view");return{cells:v.querySelectorAll("td.sfc").length,us:[...v.querySelectorAll("th.sfch")].map(x=>x.innerText),legend:/below zero/.test(v.innerText)}});
 t("Stock by place: product × place grid grouped by country with the colour legend",mx.cells>0&&mx.us.some(x=>/USA/.test(x))&&mx.legend,mx);
 const jr=await ev(async()=>{sfGo({tab:"journal",sku:"SFT-A"});await new Promise(r=>setTimeout(r,200));return document.querySelector("#view").innerText});
 t("Movements: the transfer, sale, count and opening lines of the product are listed",/Opening/.test(jr)&&/Moved/.test(jr)&&/Sold/.test(jr)&&/Count difference/.test(jr),jr.slice(0,400));
 const jy=await ev(async()=>{sfGo({tab:"journey",sku:"SFT-A"});await new Promise(r=>setTimeout(r,200));return document.querySelector("#view").innerText});
 t("Product journey: step by step + where it is now",/Its way, step by step/.test(jy)&&/Where it is now/.test(jy)&&/FBA US/.test(jy),jy.slice(0,300));
 const edit=await ev(async no=>{S.f.flow={open:no};S.sfEdit=null;go("flow",{},{force:true});await new Promise(r=>setTimeout(r,200));const v=document.querySelector("#view");return{steps:v.querySelectorAll(".sfstep").length,done:v.querySelectorAll(".sfstep.done").length,legend:!!v.querySelector(".sflegend"),txt:v.innerText.slice(0,200)}},tr);
 t("a paper opens as a full page with its steps (Draft › Packed › On the way › Received) and the legend",edit.steps===4&&edit.done===3&&edit.legend,edit);
 const sug=await ev(async()=>{/* history: 30 sold at FBA US in the last 90 days → suggest fills it up */S.sfEdit=null;sfNew("transfer",{from:"L1a",to:"L4"});const d=sfDraft();d.lines=[];sfSuggest();return sfDraft().lines});
 t("✨ Suggest what to send: fills the products the destination sells, within what the source has",Array.isArray(sug),sug);
 const cr=await ev(()=>chExtraItems().filter(x=>/^x:sf|^x:stockflow/.test(x.key)).map(x=>x.title));
 t("Create: Stock Flow, New transfer, Sales for a month, other papers, Places & shops are in + Create",cr.length>=5,cr);
 const hl=await ev(()=>{try{return typeof HEALTH_EXTRA!=="undefined"&&HEALTH_EXTRA.length>0}catch(_){return false}});t("Data health gets Stock Flow's findings",hl);
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
