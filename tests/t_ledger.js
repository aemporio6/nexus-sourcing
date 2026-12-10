// Marhala 1: the ledger (khata) — journal from records, balances, shadow check, money not on a bill, mode + guard. Invented records.
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,700)))};
 const R=await pg.evaluate(()=>{S.isOwner=true;D.parties.push({code:"SUP-098",id:"SUP-098",name:"Ledger Test Co",type:"supplier",cur:"RMB"},{code:"SUP-099",id:"SUP-099",name:"Other Test Co",type:"supplier",cur:"RMB"});
  D.purchases.push({no:"PO-26-0981",id:"PO-26-0981",party:"SUP-098",date:"2026-11-01",status:"ordered",cur:"RMB",total:1000,lines:[{sku:"",p:"Test",q:100,u:10,a:1000}],links:[]},{no:"PO-26-0982",id:"PO-26-0982",party:"SUP-099",date:"2026-11-01",status:"ordered",cur:"RMB",total:500,lines:[{sku:"",p:"T2",q:50,u:10,a:500}],links:[]});
  D.payments.push({no:"PAY-26-0981",id:"PAY-26-0981",party:"SUP-098",cur:"RMB",amount:700,date:"2026-11-05",status:"paid",bank:(SET().banks||[])[0]?.id,allocations:[{ref:"PO-26-0981",amount:600}]},
   {no:"PAY-26-0982",id:"PAY-26-0982",party:"SUP-098",cur:"RMB",amount:50,date:"2026-11-06",status:"paid",allocations:[{ref:null,amount:50,note:"Samples"}]},
   {no:"PAY-26-0983",id:"PAY-26-0983",party:"SUP-098",cur:"RMB",amount:200,date:"2026-11-07",status:"paid",allocations:[{ref:"PO-26-0982",amount:200}]});
  const J=lgJournal();const K=lgKhata(J);const k=K.find(x=>x.party==="SUP-098"&&x.cur==="RMB");const tb=lgTrial(J);const adv=lgAdvances(J).filter(a=>a.doc==="PAY-26-0981");const oth=J.find(e=>e.doc==="PAY-26-0982").lines.find(l=>l.acc==="other");
  const k2=K.find(x=>x.party==="SUP-099");const d=lgCheck(J);
  return{bal:k&&k.bal,billed:k&&k.billed,paid:k&&k.paid,adv:adv.map(a=>a.amt),oth:!!oth,k2:k2&&k2.bal,tb:tb.sum,off:tb.off.length,diffs:d.filter(x=>/098/.test(x.no)),cross:lgCross().filter(c=>c.pay==="PAY-26-0983").length,balanced:J.every(e=>Math.abs(e.lines.reduce((s,l)=>s+l.gbp,0))<0.05||tb.off.includes(e.doc))}});
 t("khata: billed ¥1,000, paid ¥600 on the bill → we owe ¥400 (− balance) plus ¥100 not on a bill",R.billed===1000&&R.paid===600&&R.adv[0]===100&&Math.abs(R.bal-(-1000+600+100))<0.01,R);
 t("a payment line with no record but a reason (samples) is a cost, not 'not on a bill'",R.oth,R);
 t("a payment placed on another supplier's order is listed",R.cross===1,R);
 t("every journal entry balances; the accounts add up to £0",R.balanced&&Math.abs(R.tb)<0.05,R);
 t("shadow check: the ledger and the order pages agree for the test orders",R.diffs.length===0,R.diffs);
 /* window */
 await pg.evaluate(()=>lgOpen("khata"));await pg.waitForTimeout(300);
 let w=await pg.evaluate(()=>document.getElementById("lgwin")?.innerText||"");t("window: khata lists the test supplier with its balance",/Ledger Test Co/.test(w)&&/we owe/.test(w),w.slice(0,500));
 await pg.evaluate(()=>{const b=[...document.querySelectorAll('[data-lg="open"]')].find(x=>x.dataset.k==="SUP-098|RMB");b&&b.click()});await pg.waitForTimeout(200);
 w=await pg.evaluate(()=>document.getElementById("lgwin")?.innerText||"");{const i=w.indexOf("Ledger Test");t("Lines shows every bill and payment with the running balance",/PAY-26-0981/.test(w)&&/Bill 981/.test(w)&&/\(not on a bill\)/.test(w),w.slice(i,i+700))}
 for(const tab of ["check","adv","tb","mode"]){await pg.evaluate(x=>{S.lg.tab=x;lgDraw()},tab);await pg.waitForTimeout(100)}
 w=await pg.evaluate(()=>document.getElementById("lgwin")?.innerText||"");t("Mode tab offers Show only / Warn / Stop / Off with Show only recommended",/Show only/.test(w)&&/Warn before saving/.test(w)&&/Stop the save/.test(w)&&/Recommended/.test(w),w.slice(0,400));
 await pg.evaluate(()=>{const r=document.querySelector('input[name="lgmode"][value="warn"]');r.checked=true;r.dispatchEvent(new Event("change",{bubbles:true}))});await pg.waitForTimeout(800);
 const m=await pg.evaluate(()=>lgCfg().mode);t("the Owner changes the mode (saved in Settings, logged)",m==="warn",m);
 const g=await pg.evaluate(()=>{S.drawer={form:"payment",ctx:{}};const o={party:"SUP-098",cur:"RMB",amount:300,date:"2026-11-10",status:"paid",allocations:[{ref:"PO-26-0982",amount:200}]};const r=validatePay(o);const w1=(r.warnings||[]).join(" ");
  SET().ledger={mode:"block"};S.isOwner=false;const prevRole=S.role;S.role="finance";const r2_=validatePay(o);S.isOwner=true;S.role=prevRole;SET().ledger={mode:"show"};const r3=validatePay(o);S.drawer=null;return{w1,e2:JSON.stringify(r2_.errors||{}),w3:(r3.warnings||[]).join(" ")}});
 t("Warn mode: saving a payment with ¥100 not on a bill and on another party's order gives a ledger warning",/Ledger:.*not on any bill/.test(g.w1)&&/PO-26-0982 is Other Test Co's order/.test(g.w1),g);
 t("Stop mode: someone else cannot save it (error)",/Fix it before saving/.test(g.e2),g);
 t("Show only: no warning from the ledger",!/Ledger:/.test(g.w3),g);
 t("Data health has the ledger rule",await pg.evaluate(()=>healthRun(true).rules.some(r=>r.k==="ledger")));
 /* Marhala 2: bank confirmation */
 const B=await pg.evaluate(()=>{const b0=(SET().banks||[])[0];D.payments.push({no:"PAY-26-0991",id:"PAY-26-0991",party:"SUP-098",cur:"RMB",amount:10,date:addDays(today(),-60),status:"paid",bank:b0&&b0.id,allocations:[{ref:"PO-26-0981",amount:10}]},{no:"PAY-26-0992",id:"PAY-26-0992",party:"SUP-098",cur:"RMB",amount:20,date:addDays(today(),-60),status:"paid",bank:b0&&b0.id,bankMatched:"IMP-1",bankDate:addDays(today(),-58),allocations:[{ref:"PO-26-0981",amount:20}]});
  const L=lgBank();const old=L.old.map(x=>x.no);lgOpen("bank");const txt=document.getElementById("lgwin").innerText;const ix=txt.indexOf("Older than");const h=healthRun(true).issues.filter(i=>i.rule==="bankconf").map(i=>i.text);return{old,txt:[/Not confirmed/.test(txt),/Import a statement/.test(txt),/PAY-26-0991/.test(txt)].join(","),h}});
 t("Bank: a payment 60 days old with no statement line is listed; a matched one is not",B.old.includes("PAY-26-0991")&&!B.old.includes("PAY-26-0992"),B.old);
 t("Bank tab shows confirmed / not confirmed per bank and the import button",B.txt==="true,true,true",B.txt);
 t("Data health: one line per bank with unconfirmed payments",B.h.length>=1&&/not confirmed by a statement/.test(B.h[0]),B.h);
 await pg.evaluate(()=>{const i=document.querySelector("[data-lg-days]");i.value="90";i.dispatchEvent(new Event("change",{bubbles:true}))});await pg.waitForTimeout(800);
 t("the Owner changes the days (90) — the 60-day-old payment is then not yet due",await pg.evaluate(()=>lgCfg().bankDays===90&&!lgBank().old.some(x=>x.no==="PAY-26-0991")));
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
