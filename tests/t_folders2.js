// Shipment, payment and supplier pages open like the order page; the main forms ask with the card before they save.
// Demo :8093.  Run: NODE_PATH=/opt/npm-tools/node_modules node tests/t_folders2.js
process.env.MT_URL=process.env.MT_URL||"http://localhost:"+(process.env.PORT||8093)+"/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open({viewport:{width:1280,height:950}});let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,800)))};
 pg.on("dialog",d=>d.accept());
 const ids=await pg.evaluate(()=>{const sh=live(D.shipments).find(s=>!s.historic&&["arrived","in_transit","shipped"].includes(s.status))||live(D.shipments).find(s=>!s.historic);const py=live(D.payments).find(p=>!p.historic&&(p.allocations||[]).some(a=>a.ref));const pa=live(D.parties).find(p=>live(D.purchases).some(o=>o.party===p.code&&!o.historic));const pr=live(D.products).find(p=>live(D.purchases).some(o=>!o.historic&&(o.lines||[]).some(l=>l.sku===p.sku)));const ins=live(D.inspections).find(i=>!i.historic);return{sh:sh&&sh.no,py:py&&py.no,pa:pa&&pa.code,pr:pr&&pr.sku,ins:ins&&ins.no}});
 for(const [col,id,words] of [["shipments",ids.sh,["Booked","Dispatched","Arrived","Received into stock","Orders in it","Freight papers"]],["payments",ids.py,["Recorded","Put on what it paid","Receipt on it","Paid for"]],["parties",ids.pa,["Open orders","On the way","Documents","Upload link"]],["products",ids.pr,["In stock","On the way","On order","Documents"]],["inspections",ids.ins,["Booked","Result","Report on it"]]].filter(x=>x[1])){
  await pg.evaluate(([c,i])=>{S.drawer=null;openDoc(c,i)},[col,id]);await pg.waitForTimeout(600);
  const st=await pg.evaluate(()=>{const w=document.querySelector(".ofwrap");return{has:!!w,txt:w?w.textContent:"",tiles:w?w.querySelectorAll(".oft").length:0,first:w&&w.parentNode.firstElementChild===w}});
  t(`${col}: the page starts with its line, its steps / drawers and what is open`,st.has&&words.every(x=>st.txt.includes(x))&&(st.tiles>=2||col==="inspections")&&/Still open|Nothing is open/.test(st.txt),{id,txt:st.txt.slice(0,300)});
 }
 // a drawer tile opens the record it names
 await pg.evaluate(i=>{S.drawer=null;openDoc("payments",i)},ids.py);await pg.waitForTimeout(500);
 const tile=await pg.$('.ofwrap .oft[data-dbh="rec"]');if(tile){await tile.click();await pg.waitForTimeout(500);t("a drawer opens the record it names",await pg.evaluate(i=>S.drawer&&S.drawer.id!==i,ids.py))}
 // phone width
 await pg.setViewportSize({width:390,height:800});await pg.evaluate(i=>{S.drawer=null;openDoc("shipments",i)},ids.sh);await pg.waitForTimeout(600);
 const w=await pg.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));t("phone: fits the screen",w.sw<=w.cw+2,w);await pg.setViewportSize({width:1280,height:950});
 // the card before a payment is saved: says what changes on the order, and catches a double
 const po=await pg.evaluate(()=>{const p=live(D.purchases).find(p=>{try{return!p.historic&&poState(p).outstandingCur>50}catch(_){return false}});return p&&{no:p.no,party:p.party,cur:p.cur,out:poState(p).outstandingCur,tot:poTotal(p)}});
 if(po){const o={party:po.party,cur:po.cur,amount:Math.round(po.out/2),date:await pg.evaluate(()=>today()),direction:"out",allocations:[{ref:po.no,amount:Math.round(po.out/2)}]};
  let c=await pg.evaluate(o=>f2CardPay(o,{}),o);
  t("payment card: says paid x% → y% and what is still to go on the order",c.changes.length===1&&/paid \d+% → \d+%/.test(c.changes[0])&&/still to go/.test(c.changes[0])&&c.checks.some(k=>/No payment of the same amount/.test(k.t)),c);
  c=await pg.evaluate(o=>f2CardPay({...o,amount:o.amount*5,allocations:[{ref:o.allocations[0].ref,amount:o.amount*5}]},{}),o);
  t("payment card: warns when it is more than the order owes",/MORE than it owes/.test(c.changes[0]||""),c.changes);
  const dup=await pg.evaluate(()=>{const p=live(D.payments).find(p=>!p.historic&&p.party&&+p.amount>0);return p&&f2CardPay({party:p.party,cur:p.cur,amount:+p.amount,date:p.date,direction:p.direction||"out",allocations:p.allocations||[]},{}).checks.find(k=>/already recorded/.test(k.t))});
  t("payment card: a payment like one already recorded is pointed out",!!dup,dup);
  // the real form: card appears on Save, "Go back" saves nothing, "Yes" saves
  const n0=await pg.evaluate(()=>live(D.payments).length);
  await pg.evaluate(()=>{window.__CC_REAL=true;S.drawer=null});await pg.evaluate(p=>{const b=document.createElement("button");b.dataset.act="pay";b.dataset.po=p;b.style.display="none";document.body.appendChild(b);b.click();b.remove()},po.no);await pg.waitForTimeout(900);
  const form=await pg.evaluate(()=>S.drawer&&S.drawer.form);
  if(form==="payment"){await pg.evaluate(()=>{const need=["account","method"];need.forEach(k=>{const e=document.getElementById("f_"+k);if(e&&!e.value&&e.options){const o=[...e.options].find(o=>o.value&&!/^__/.test(o.value));if(o){e.value=o.value;e.dispatchEvent(new Event("change",{bubbles:true}))}}})});await pg.waitForTimeout(300);
   await pg.click('[data-act="save"]:visible');await pg.waitForTimeout(700);
   let on=await pg.evaluate(()=>!!document.getElementById("ccask"));
   if(!on){await pg.evaluate(()=>{const a=document.querySelector('[data-act="ack"],#f_ack');if(a)a.click();if(S.drawer)S.drawer.ack=true});await pg.click('[data-act="save"]:visible');await pg.waitForTimeout(700);on=await pg.evaluate(()=>!!document.getElementById("ccask"))}
   const txt=await pg.evaluate(()=>document.getElementById("ccask")?.textContent||document.getElementById("formstatus")?.textContent||document.querySelector(".err")?.textContent||"");
   t("payment form: Save shows the card first",on&&/Save this payment\?/.test(txt)&&/paid \d+% →/.test(txt),txt.slice(0,400));
   if(on){await pg.click('#ccask [data-cc="no"]');await pg.waitForTimeout(500);t("“Go back”: nothing saved, the form is still open",await pg.evaluate(n=>live(D.payments).length===n&&!!S.drawer&&S.drawer.form==="payment",n0));
    await pg.click('[data-act="save"]:visible');await pg.waitForSelector("#ccask",{timeout:5000});await pg.click('#ccask [data-cc="yes"]');await pg.waitForTimeout(2500);t("“Yes, save”: the payment is saved",await pg.evaluate(n=>live(D.payments).length===n+1,n0),await pg.evaluate(()=>document.getElementById("formstatus")?.textContent))}
  }else t("payment form opened from the order",false,form)}
 t("no page errors",errs.length===0,errs);
 console.log(`\n${ok} pass, ${bad} fail`);await br.close();process.exit(bad?1:0)})();
