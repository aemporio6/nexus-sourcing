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
 // the order page always names the next step and carries its button
 const nx=await pg.evaluate(()=>{const out=[];live(D.purchases).filter(p=>!p.historic&&!["closed","cancelled"].includes(p.status)).slice(0,12).forEach(p=>{const d=document.createElement("div");d.innerHTML=ofNext(p,ofFacts(p));const n=d.querySelector(".ofnext");out.push({no:p.no,has:!!n,t:n?n.querySelector("b").textContent:"",btn:n?n.querySelectorAll("button").length:0,done:n?n.classList.contains("done"):false})});return out});
 t("every open order names its next step, with a button unless it is complete",nx.length>0&&nx.every(x=>x.has&&x.t&&(x.done||x.btn>=1)),nx.filter(x=>!x.has||!(x.done||x.btn>=1)).slice(0,3));
 const withShip=await pg.evaluate(()=>{const p=live(D.purchases).find(p=>!p.historic&&p.status!=="closed"&&p.status!=="cancelled"&&!live(D.shipments).some(s=>dbOrderOf("shipments",s).includes(p.no))&&(p.lines||[]).length);if(!p)return null;S.drawer=null;openDoc("purchases",p.no);return p.no});
 if(withShip){await pg.waitForTimeout(600);const b=await pg.$('.ofnext [data-act]');if(b){const act=await b.getAttribute("data-act");await b.click();await pg.waitForTimeout(800);const fr=await pg.evaluate(()=>({form:S.drawer&&S.drawer.form,po:S.drawer&&S.drawer.ctx&&(S.drawer.ctx.po||(S.drawer.ctx.edit||{}).no)}));t("the next-step button opens its form already set for this order",({pay:"payment",ship:"shipment",inspect:"inspection",receive:"receive",edit:"purchase"})[act]===fr.form&&(fr.po===withShip||act==="receive"),{act,fr,withShip});await pg.evaluate(()=>{S.drawer=null;render()})}}
 // lists: open orders, shipments and payments carry their next step in the row
 for(const [view,need] of [["purchases",/Next: /],["shipments",/Next: /]]){await pg.evaluate(v=>{S.drawer=null;go(v,{},{force:true})},view);await pg.waitForTimeout(700);const r=await pg.evaluate(()=>({n:document.querySelectorAll(".row .nx").length,first:(document.querySelector(".row .nx")||{}).textContent||"",sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));t(`${view} list: rows say what comes next`,r.n>0&&need.test(r.first)&&r.sw<=r.cw+2,r)}
 // long forms are read in headed groups; nothing is lost and saving still collects every field
 for(const f of ["payment","purchase","shipment","party","product"]){await pg.evaluate(f=>{S.drawer=null;openForm(f,{force:true})},f);await pg.waitForTimeout(500);
  const g=await pg.evaluate(f=>{const c=document.querySelector(".form");const heads=[...c.querySelectorAll(".fgh")].map(h=>h.textContent);const want=fields(f).filter(x=>!x.role||can(x.role)).map(x=>x.k);const have=[...c.querySelectorAll(':scope > [id^="fw_"]')].map(e=>e.id.slice(3));const o=collect(f);return{heads,missing:want.filter(k=>!have.includes(k)),dup:have.length-new Set(have).size,firstIsHead:c.firstElementChild.classList.contains("fgh"),collected:Object.keys(o).length,top:have.slice(0,2)}},f);
  t(`${f} form: fields sit under headings, none lost or doubled, the form still collects them`,g.heads.length>=3&&g.missing.length===0&&g.dup===0&&g.firstIsHead&&g.collected>=5&&!["no","oldRef"].includes(g.top[1]),g)}
 await pg.evaluate(()=>{S.drawer=null;render()});
 // the other forms' cards: each says something true about the records it touches
 const more=await pg.evaluate(()=>{const out={};const pr=live(D.products)[0];const pa=live(D.parties)[0];const po=live(D.purchases).find(p=>!p.historic);const loc=(SET().locations||[])[0];const st=stockOf(pr.sku)||{};
  out.insp=f2CardInsp({po:po.no,party:pa.code,result:"fail",date:today(),cur:"RMB"},{});
  out.move=f2CardMove({sku:pr.sku,qty:999999,from:loc&&loc.id,type:"transfer"},{});
  out.count=f2CardCount({loc:loc&&loc.id,lines:[{sku:pr.sku,system:100,counted:40}]});
  out.credit=f2CardCredit({party:po.party,po:po.no,amount:10,cur:po.cur,date:today()},{});
  out.product=f2CardProduct({name:pr.name,sku:"NEW-X-01",packOf:1,suppliers:[]},{});
  out.party=f2CardParty({name:pa.name,type:pa.type},{});
  ["insp","move","count","credit","product","party"].forEach(k=>{out[k+"N"]=f2Norm(out[k])});return out});
 t("inspection card: a failed result says the order goes on hold",/ON HOLD/.test(more.insp.changes.join(" ")),more.insp);
 t("stock move card: taking more than is there is pointed out",more.move.checks.some(k=>k.ok===false&&/Only [\d,]+ packs/.test(k.t)),more.move);
 t("stock count card: says the difference and flags one over 20%",/−60 packs/.test(more.count.changes.join(" "))&&more.count.checks.some(k=>k.ok===false&&/more than 20%/.test(k.t)),more.count);
 t("credit card: shows what the order still owes afterwards",more.credit.changes.some(c=>/still to pay .+ → /.test(c)),more.credit);
 t("product card: a product with the same name is pointed out",more.product.checks.some(k=>k.ok===false&&/already here/.test(k.t)),more.product);
 t("supplier card: someone with a similar name is pointed out",more.party.checks.some(k=>/Looks like one already here/.test(k.t)),more.party);
 t("every card can be drawn (title, a line, checks)",["insp","move","count","credit","product","party"].every(k=>more[k+"N"].title&&more[k+"N"].lines.length&&more[k+"N"].checks.length),null);
 t("no page errors",errs.length===0,errs);
 console.log(`\n${ok} pass, ${bad} fail`);await br.close();process.exit(bad?1:0)})();
