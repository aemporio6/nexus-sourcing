// Accounts at a glance, four more self-caught mistakes, by-person line, iPhone guide. Demo :8093.
process.env.MT_URL=process.env.MT_URL||"http://localhost:"+(process.env.PORT||8093)+"/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open({viewport:{width:1280,height:950}});let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,800)))};
 let r=await pg.evaluate(()=>{const A=acData();const chk=A.orders.every(o=>{const p=docOf("purchases",o.no);const st=poState(p);return Math.abs(o.out-(st.outstandingCur||0))<0.01&&Math.abs(o.paid-(st.paidCur||0))<0.01});const sumSup=A.bySup.reduce((a,g)=>a+g.outG,0),sumCo=A.byCo.reduce((a,g)=>a+g.outG,0);return{n:A.orders.length,open:live(D.purchases).filter(p=>!p.historic&&!["closed","cancelled"].includes(p.status)).length,chk,tot:A.tot.outG,sumSup,sumCo,weeks:A.weeks.length,wsum:A.weeks.reduce((a,w)=>a+w.gbp,0),margins:A.orders.filter(o=>o.margin!=null).length,units:A.orders.filter(o=>o.goodsUnit!=null||o.landUnit!=null).length}});
 t("every open order is on the page with the same paid / still-to-pay as its own record",r.n===r.open&&r.n>0&&r.chk,r);
 t("the supplier and company totals add up to the same still-to-pay",Math.abs(r.sumSup-r.tot)<0.01&&Math.abs(r.sumCo-r.tot)<0.01,r);
 t("money going out is listed by week and is not empty when something is owed",r.weeks>0&&(r.wsum>0||r.tot<1),r);
 t("a cost per pack is shown for orders with products",r.units>0,r);
 await pg.evaluate(()=>acOpen());await pg.waitForTimeout(400);
 let w=await pg.evaluate(()=>{const x=document.getElementById("acwin");return{has:!!x,txt:x?x.textContent.slice(0,2000):"",rows:x?x.querySelectorAll(".actab tbody tr[data-acrec]").length:0}});
 t("the window opens with the four parts",w.has&&/Every open order/.test(w.txt)&&/By supplier/.test(w.txt)&&w.rows>0,{rows:w.rows});
 await pg.click("#acwin .actab tbody tr[data-acrec]");await pg.waitForTimeout(600);t("a row opens its order",await pg.evaluate(()=>!!S.drawer&&S.drawer.col==="purchases"&&!document.getElementById("acwin")),null);await pg.evaluate(()=>{S.drawer=null;render()});
 t("it is in Create and under Accounts in the menu",await pg.evaluate(()=>chItems().some(i=>/Accounts at a glance/.test(i.title||""))&&!!document.querySelector('#rail [data-ac="open"]')),null);
 // the four new checks: made-up situations on a copy of real records
 r=await pg.evaluate(async()=>{const out={};const T=today();const base=live(D.purchases).find(p=>!p.historic&&(p.lines||[]).length&&(p.lines[0].q>0)&&p.status!=="cancelled");const l0=base.lines[0];const u0=+l0.u||(+l0.a/+l0.q);
  const mk=(no,date,u,extra)=>writeDoc("purchases",no,{...base,no,id:no,date,status:"ordered",historic:false,piNo:"T-"+no,yourRef:"T-"+no,ctn:10,lines:[{...l0,q:100,u,a:100*u}],schedule:[],extras:[],...(extra||{})},"test");
  await mk("PO-26-9001",addDays(T,-20),u0);await mk("PO-26-9002",addDays(T,-2),u0*1.3);
  await writeDoc("shipments","SH-26-9001",{no:"SH-26-9001",id:"SH-26-9001",party:base.party,status:"delivered",arrival:addDays(T,-12),eta:addDays(T,-12),date:addDays(T,-30),ctn:7,purchases:["PO-26-9002"],lines:[{po:"PO-26-9002",sku:l0.sku,q:100}]},"test");
  await writeDoc("payments","PAY-26-9001",{no:"PAY-26-9001",id:"PAY-26-9001",party:base.party,amount:50,cur:base.cur==="USD"?"RMB":"USD",date:T,direction:"out",status:"paid",allocations:[{ref:"PO-26-9002",amount:50}]},"test");
  const f=fxFind();const pick=k=>f.find(x=>x.id.startsWith(k));out.price=pick("price:PO-26-9002");out.ctn=pick("ctn:SH-26-9001");out.norec=pick("norec:SH-26-9001");out.fx=pick("fx:PAY-26-9001");return{price:out.price&&out.price.title,ctn:out.ctn&&out.ctn.title,norec:out.norec&&out.norec.title,fx:out.fx&&out.fx.title,steps:[out.price,out.ctn,out.norec,out.fx].every(x=>x&&x.steps&&x.steps.length&&x.why)}});
 t("price moved more than 10% against the last order of the same product is caught",/up 30%/.test(r.price||""),r.price);
 t("cartons on the shipment differ from the order's",/7 cartons shipped, the order says 10/.test(r.ctn||""),r.ctn);
 t("arrived more than a week ago and not received into stock",/arrived 12 days ago and is not in stock/.test(r.norec||""),r.norec);
 t("a payment in another currency than its order with no rate",/no rate on it/.test(r.fx||""),r.fx);
 t("each of them explains itself and has a button",r.steps,r);
 await pg.evaluate(()=>{fxOpen()});await pg.waitForTimeout(500);const b=await pg.$('#fxwin [data-fx="step"][data-id^="norec:SH-26-9001"]');if(b){await b.click();await pg.waitForTimeout(1200);t("“Receive it into stock” opens the receive form for that shipment",await pg.evaluate(()=>S.drawer&&S.drawer.form==="receive"),await pg.evaluate(()=>S.drawer&&S.drawer.form));await pg.evaluate(()=>{S.drawer=null;render()})}else t("the new item shows in Fix it",false,null);
 t("who did what today (Owner)",await pg.evaluate(()=>{const p=acByPerson();return p.length>0&&p.every(x=>x[1]>0)}),null);
 await pg.setViewportSize({width:390,height:800});await pg.evaluate(()=>{document.getElementById("fxwin")?.remove();S.fx=null;acOpen()});await pg.waitForTimeout(400);let s=await pg.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));t("phone: accounts fits the screen (tables scroll inside)",s.sw<=s.cw+2,s);
 await pg.evaluate(()=>{acClose();ipOpen()});await pg.waitForTimeout(300);s=await pg.evaluate(()=>({has:/Send from an iPhone/.test(document.getElementById("ipwin")?.textContent||""),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,inCreate:chItems().some(i=>/iPhone/.test(i.title||""))}));t("iPhone guide opens, fits, and is in Create",s.has&&s.sw<=s.cw+2&&s.inCreate,s);
 // connecting the phone: the hand-over names the app itself, works from ?helper=connect, and offers "Copy the code"
 const cn=await pg.evaluate(()=>{const u="mytoolbasket://link?u=abc&g=def&d=%5B%5D";bkHand(u,"t","h");const a=document.getElementById("bkgo");const r={href:a.getAttribute("href"),code:a.dataset.code,copy:!!document.querySelector('[data-bk="copycode"]')};document.getElementById("bkhand").remove();return r});
 t("the connect button opens MY TOOL Basket by name (intent link) and keeps the plain code for copying",/^intent:\/\/link\?u=abc&g=def&d=%5B%5D#Intent;scheme=mytoolbasket;package=com\.vartleaves\.mytool\.basket;end$/.test(cn.href)&&cn.code==="mytoolbasket://link?u=abc&g=def&d=%5B%5D"&&cn.copy,cn);
 t("no page errors",errs.length===0,errs);
 console.log(`\n${ok} pass, ${bad} fail`);await br.close();process.exit(bad?1:0)})();
