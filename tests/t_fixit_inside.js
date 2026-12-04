// Fix it reads INSIDE a document: the invoice / PI number written in the file decides where it belongs, not its file name.
// Invented records (no real data).  Run: NODE_PATH=/opt/npm-tools/node_modules node tests/t_fixit_inside.js
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,700)))};
 pg.on("dialog",d=>d.accept());
 await pg.evaluate(()=>{S.isOwner=true;try{localStorage.removeItem("mt_fxin")}catch(_){}
  const mk=(no,pi,extra)=>Object.assign({no,party:(D.parties||[])[0]?.code||"SUP-001",piNo:pi,yourRef:pi,date:"2026-08-05",status:"ordered",cur:"RMB",lines:[],links:[]},extra);
  D.purchases.push(mk("PO-26-0901","TST-UK-JW20260805001",{notes:"big PI, split"}),mk("PO-26-0902","TST-UK-JW20260805001"),mk("PO-26-0903","TST-UK-JW20261103003"),mk("PO-26-0904","TST-UK-JW20261120009"));
  const at=nowIso();
  /* 1. name says 0903, inside says the split PI (0901/0902) — it sits on 0902: RIGHT place */
  docOf("purchases","PO-26-0902").links.push({label:"Invoice (PI / CI): 99CTNS CI_TST-UK-JW20261103003_X.xlsx",url:"https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA1/view",from:"supplier inbox",at});
  /* 2. sits on 0903 but inside says 0904: WRONG place */
  docOf("purchases","PO-26-0903").links.push({label:"Invoice (PI / CI): CI new.xlsx",url:"https://drive.google.com/file/d/BBBBBBBBBBBBBBBBBBBBBBBB2/view",from:"supplier inbox",at});
  const book=no=>{const ws=XLSX.utils.aoa_to_sheet([["COMMERCIAL INVOICE"],["Company","WIN","Invoice No.",no],["GOODS SUBTOTAL",99,2952]]);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"CI");return new File([XLSX.write(wb,{type:"array",bookType:"xlsx"})],"x.xlsx",{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})};
  window.__reads=0;pvGet=async id=>{window.__reads++;return book(id.startsWith("A")?"TST-UK-JW20260805001":"TST-UK-JW20261120009")}});
 let r=await pg.evaluate(async()=>{const a=await fxInRead("https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA1/view","x.xlsx");const b=await fxInRead("https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA1/view","x.xlsx");return{a,reads:__reads}});
 t("reads the invoice number inside; one number on a split PI = both orders",JSON.stringify(r.a.nos)==='["TST-UK-JW20260805001"]'&&r.a.orders.includes("PO-26-0901")&&r.a.orders.includes("PO-26-0902"),r);
 t("…and reads each file once (remembered on this device)",r.reads===1,r);
 await pg.evaluate(async()=>{await fxInRead("https://drive.google.com/file/d/BBBBBBBBBBBBBBBBBBBBBBBB2/view","x.xlsx")});
 let L=await pg.evaluate(()=>fxFind().filter(x=>/PO-26-090/.test(x.id)&&/^(misplaced|inside):/.test(x.id)).map(x=>({id:x.id,title:x.title,steps:x.steps.map(s=>s.label)})));
 t("a file whose NAME points elsewhere but whose inside matches stays — no Fix it item",!L.some(x=>/PO-26-0902/.test(x.id)),L);
 const w=L.find(x=>/^inside:purchases:PO-26-0903/.test(x.id));
 t("a file on the wrong order is found by what is written inside, with Move to the right order",!!w&&/inside, the file says it is PO-26-0904's/.test(w.title)&&w.steps[0]==="Move it to PO-26-0904",L);
 /* the Move step refuses when the inside says the file belongs where it is */
 r=await pg.evaluate(async()=>{const it={id:"x",col:"purchases",rec:"PO-26-0902",inside:"https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA1/view"};const msg=await fxRun(it,{label:"Move it to PO-26-0903",act:"move",li:0,toCol:"purchases",to:"PO-26-0903",url:it.inside});return{msg,still:docOf("purchases","PO-26-0902").links.length,there:docOf("purchases","PO-26-0903").links.length}});
 t("Move by the name is refused when the file itself says it belongs here (nothing moved)",/Not moved — inside, the file says TST-UK-JW20260805001/.test(r.msg)&&r.still===1&&r.there===1,r);
 r=await pg.evaluate(async()=>{const rk=dbRank({name:"CI_TST-UK-JW20261103003_X.xlsx",url:"https://drive.google.com/file/d/AAAAAAAAAAAAAAAAAAAAAAAA1/view"}).list.slice(0,3).map(o=>[o.id,Math.round(o.s)]);return rk});
 t("Where does this go? puts the order written inside first, not the one in the file name",r[0]&&/PO-26-090[12]/.test(r[0][0])&&!r.slice(0,2).some(x=>x[0]==="PO-26-0903"),r);
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
