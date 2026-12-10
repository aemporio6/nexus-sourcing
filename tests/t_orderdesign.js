// Order page = the design of 3 Dec: goods-ready date on the journey, last payment in the drawer, inspection row with Not needed,
// "What was ordered", Documents checklist counts files already on the order. Invented records only.
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,600)))};
 await pg.evaluate(()=>{S.isOwner=true;D.parties.push({code:"SUP-095",id:"SUP-095",name:"Test Supplier",type:"supplier",cur:"RMB"});const party="SUP-095";const at="2026-12-01T10:00:00.000Z";
  const mk=(no,date,extra)=>Object.assign({no,id:no,party,date,status:"ordered",cur:"RMB",lines:[{sku:"",p:"Test handle white",q:100,u:2,a:200}],links:[]},extra);
  D.purchases.push(mk("PO-26-0951","2026-09-01"),mk("PO-26-0952","2026-10-01"),mk("PO-26-0953","2026-11-20",{readyDate:"2026-12-09",ctn:4,lines:[{sku:"",p:"Test handle white",q:2000,u:14.2,a:28400},{sku:"",p:"Spindle set",q:500,u:9.6,a:4800}],links:[{label:"Invoice (PI / CI): CI_TST-1 .xlsx",url:"https://drive.google.com/file/d/ZZZZZZZZZZZZZZZZZZZZZZZZ1/view",from:"supplier inbox",at,kind:"invoice"}]}));
  D.inspections=D.inspections||[];D.inspections.push({no:"IN-26-0951",po:"PO-26-0951",date:"2026-09-10",result:"pass"},{no:"IN-26-0952",po:"PO-26-0952",date:"2026-10-10",result:"pass"});
  D.payments.push({no:"PAY-26-0951",party,cur:"RMB",amount:10000,date:"2026-11-22",type:"deposit",status:"paid",forRef:"PO-26-0953",allocations:[{ref:"PO-26-0953",amount:10000}]});
  openDoc("purchases","PO-26-0953")});
 await pg.waitForTimeout(1200);
 const txt=await pg.evaluate(()=>document.querySelector(".ofwrap")?.innerText||"");
 t("journey: Shipped shows the goods-ready date",/goods ready 09 Dec/i.test(txt),txt.slice(0,600));
 t("Payments drawer: last payment, date, receipt or not",/¥10,000\.00 on 22 Nov 26 · no receipt/.test(txt),txt);
 t("Invoice drawer: date of the newest file",/newest 01 Dec 26/.test(txt),txt);
 t("Still open: inspection not booked (last 2 orders of this supplier were inspected)",/Inspection not booked/.test(txt)&&/inspected the last 2 orders/.test(txt),txt);
 t("What was ordered: products · packs · cartons with price and amount",/2 products · 2,500 packs · 4 cartons/.test(txt)&&/¥28,400\.00/.test(txt)&&/¥14\.20/.test(txt),txt);
 const docs=await pg.evaluate(()=>[...document.querySelectorAll("*")].find(e=>e.children.length&&/^\s*DOCUMENTS\s*\d\/\d/i.test(e.innerText||"")&&e.innerText.length<600)?.innerText||"");
 t("Documents checklist counts the invoice already in the folder",/1\/4|2\/4/.test(docs)&&/✓\s*\n?\s*Commercial invoice/.test(docs),docs);
 await pg.click('[data-ofx="noinsp"]');await pg.waitForTimeout(900);
 const r=await pg.evaluate(()=>({ask:!document.getElementById("ccask")?.hidden&&document.getElementById("ccask")?.innerText.slice(0,200),toast:document.getElementById("toast")?.innerText,flag:docOf("purchases","PO-26-0953").noInspection,row:!!document.querySelector(".ofinsp"),next:document.querySelector(".ofnext")?.innerText||""}));
 t("Not needed: kept on the order, the row goes, Next step no longer asks for inspection",r.flag===true&&!r.row&&!/inspection/i.test(r.next),r);
 /* the phone's brief: open orders, what is left, next step — kept on the phone party for the phone's link only */
 const pb=await pg.evaluate(async()=>{window.__BK_TEST=true;D.parties.push({code:"OTH-0950",id:"OTH-0950",name:"My phone",phoneHelper:true,type:"other",status:"active",upload:{h:"x",on:true,exp:"2099-01-01",orders:false,quiet:true}});
  const r1=await bkBriefSave();const b=docOf("parties","OTH-0950").upload.brief;/* the demo store drops the unsaved test supplier on save — put it back so only the brief is compared */if(!D.parties.find(x=>x.code==="SUP-095"))D.parties.push({code:"SUP-095",id:"SUP-095",name:"Test Supplier",type:"supplier",cur:"RMB"});const r2=await bkBriefSave();return{r1,r2,n:b&&b.n,o:b&&b.orders.find(o=>o.k==="953"),all:b&&b.orders,owe:b&&b.owe,at:!!(b&&b.at)}});
 t("phone brief: saved on the phone party with each open order's left-to-pay and next step",pb.r1===true&&pb.o&&/¥23,200\.00/.test(pb.o.left)&&pb.o.next.length>3&&/^£/.test(pb.owe)&&pb.at,pb);
 t("phone brief: each order carries facts for matching a file (total, currency, left as a number, products)",pb.o&&pb.o.total>0&&pb.o.cur&&pb.o.leftN===23200&&pb.all.some(o=>o.skus&&o.skus.length)&&pb.all.some(o=>o.sup),{o:pb.o});
 t("phone brief: not saved again when nothing changed",pb.r2===false,pb);
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
