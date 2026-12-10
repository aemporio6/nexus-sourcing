// Marhala 5: carton labels with QR + receiving by scanning a carton once. Invented records.
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,700)))};
 const R=await pg.evaluate(()=>{S.isOwner=true;D.products.push({sku:"LBL-TEST-A",id:"LBL-TEST-A",name:"Label Test Handle",perCtn:50,status:"active"},{sku:"LBL-TEST-B",id:"LBL-TEST-B",name:"Label Test Spindle",status:"active"});const sup=(D.parties||[]).find(p=>p.type==="supplier").code;
  D.purchases.push({no:"PO-26-0941",id:"PO-26-0941",party:sup,date:"2026-11-01",status:"ordered",cur:"RMB",piNo:"TST-PI-1",lines:[{sku:"LBL-TEST-A",p:"A",q:120,u:1,a:120},{sku:"LBL-TEST-B",p:"B",q:30,u:1,a:30}],links:[]});
  const C=lbCartons(docOf("purchases","PO-26-0941"));const code=lbCode(C[0]);return{n:C.length,qs:C.map(c=>c.q),last:C[C.length-1],code,parsed:lbParse(code),junk:lbParse("4006381333931")}});
 t("120 packs at 50 per carton = 3 cartons (50, 50, 20) + 1 label for the line without packs-per-carton",R.n===4&&JSON.stringify(R.qs)==="[50,50,20,30]"&&R.last.no===4&&R.last.of===4,R);
 t("QR text carries order, SKU, carton n of N and packs — and is read back",R.code==="MT1|PO-26-0941|LBL-TEST-A|1|4|50"&&R.parsed.q===50&&R.junk===null,R);
 await pg.evaluate(()=>lbOpen("PO-26-0941"));await pg.waitForTimeout(300);
 const W=await pg.evaluate(()=>({t:document.getElementById("lbwin").innerText,svg:document.querySelectorAll("#lbgrid svg rect").length}));
 t("labels window: 4 labels with QR pictures, carton n of N, and the no-packs-per-carton note",/4 cartons/.test(W.t)&&/carton 4 of 4/.test(W.t)&&/No “packs per carton” for LBL-TEST-B/.test(W.t)&&W.svg>100,W.t.slice(0,500));
 await pg.evaluate(()=>{document.getElementById("lbwin").remove();openForm("receive",{force:true})});await pg.waitForTimeout(700);
 const S1=await pg.evaluate(()=>{const C=lbCartons(docOf("purchases","PO-26-0941"));scanApply(lbCode(C[0]));scanApply(lbCode(C[1]));scanApply(lbCode(C[0]));scanApply(lbCode(C[3]));const rows=S.drawer.rows.lines.filter(r=>r.sku);return{rows:rows.map(r=>[r.sku,+r.q]),bar:document.getElementById("lbbar")?.innerText||""}});
 t("scanning cartons adds their packs; the same carton twice counts once",JSON.stringify(S1.rows)==='[["LBL-TEST-A",100],["LBL-TEST-B",30]]',S1);
 t("the form shows cartons scanned n / N",/cartons scanned 3 \/ 4/.test(S1.bar)&&/1 not yet/.test(S1.bar),S1.bar);
 await pg.evaluate(()=>{closeDrawer?closeDrawer(true):null});
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
