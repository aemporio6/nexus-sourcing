// Shell 2.0 (module windows open as full pages) + Roles & rights page (owner 11 Dec 2026).
process.env.MT_URL=process.env.MT_URL||"http://localhost:8093/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open();let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,600)))};
 const ev=(fn,a)=>pg.evaluate(fn,a);await ev(()=>{S.isOwner=true});
 /* windows become pages */
 const pages={};for(const k of ["documents","ledger","inbox","fixit","rules","cashahead","accounts","labels","uplink","basketapp"]){await ev(k=>chRun("x:"+k),k);await pg.waitForTimeout(500);
  pages[k]=await ev(()=>{const w=document.querySelector(".w2page");const c=document.getElementById("w2crumb");return{page:!!w&&w.parentNode.classList.contains("main"),view:getComputedStyle(document.getElementById("view")).display,crumb:c?c.innerText.replace(/\s+/g," "):"",close:w?[...w.querySelectorAll("button")].filter(b=>/^(✕ ?)?close$/i.test(b.textContent.trim())&&getComputedStyle(b).display!=="none").length:-1}});
  await ev(()=>{const b=document.querySelector('#w2crumb [data-w2="back"]');b&&b.click()});await pg.waitForTimeout(350);
  pages[k].after=await ev(()=>({left:document.querySelectorAll(".w2page").length,view:getComputedStyle(document.getElementById("view")).display,crumb:!!document.getElementById("w2crumb")}))}
 t("10 module windows open as pages in the main area (menu stays), the page underneath hides",Object.values(pages).every(p=>p.page&&p.view==="none"),pages);
 t("each page has 'Home › <name>' and ← Back on top; the window's own ✕ Close is not shown twice",Object.values(pages).every(p=>/Back Home › /.test(p.crumb)&&p.close===0),Object.fromEntries(Object.entries(pages).map(([k,p])=>[k,[p.crumb,p.close]])));
 t("← Back leaves the page and brings the screen back",Object.values(pages).every(p=>p.after.left===0&&p.after.view!=="none"&&!p.after.crumb),Object.fromEntries(Object.entries(pages).map(([k,p])=>[k,p.after])));
 await ev(()=>chRun("x:documents"));await pg.waitForTimeout(400);await ev(()=>{document.querySelector('#rail [data-nav="purchases"], #rail a.nav')?.click()});await pg.waitForTimeout(400);
 t("pressing the menu leaves a page",await ev(()=>!document.querySelector(".w2page")&&getComputedStyle(document.getElementById("view")).display!=="none"));
 const small=await ev(async()=>{const w=document.createElement("div");w.id="dywin";w.className="dbwin";w.innerHTML="<div class=\"ppbody\">Are you sure?</div>";document.body.appendChild(w);await new Promise(r=>setTimeout(r,200));const r=w.parentNode===document.body&&!w.classList.contains("w2page");w.remove();return r});
 t("small questions stay small (the 'Are you sure?' card is not turned into a page)",small);
 /* Roles & rights */
 await ev(()=>{S.f.access2={tab:"people"};go("access2",{},{force:true})});await pg.waitForTimeout(300);
 const tabs={};for(const k of ["people","matrix","funcs","screens","why","req"]){await ev(k=>{S.f.access2={...(S.f.access2||{}),tab:k};go("access2",{},{force:true})},k);await pg.waitForTimeout(200);tabs[k]=await ev(()=>{const v=document.getElementById("view");return{err:/hit an error/.test(v.innerText),len:v.innerText.length}})}
 t("Roles & rights: every tab opens (People, Who can do what, Every function, Screens, Why?, Requests)",Object.values(tabs).every(x=>!x.err&&x.len>150),tabs);
 const fn=await ev(async()=>{const us=SET().users||[];const i=us.findIndex(u=>u.uid&&!/^(aemporio6|vartleaves\.data)@/i.test(u.uid));if(i<0)return{none:1};const all=chItemsAll().length;
  await axSetUser(i,{funcs:{"x:ledger":false},screens:{"flow:value":false}},"test");const u=SET().users[i];
  const realUid=uid;const realOwner=S.isOwner;let seen=null,tabsSeen=null;try{uid=u.uid;S.isOwner=false;seen=chItems().some(x=>x.key==="x:ledger");tabsSeen=sfTabs("overview")}finally{uid=realUid;S.isOwner=realOwner}
  return{all,seen,valueTab:/>Value</.test(tabsSeen||""),ownerSees:chItems().some(x=>x.key==="x:ledger")}});
 t("Every function: switching 'Ledger' off for a person removes it from their + Create; the Owner still has it",fn.none||(fn.all>100&&fn.seen===false&&fn.ownerSees),fn);
 t("Screens: Stock Flow › Value switched off is not shown to that person",fn.none||fn.valueTab===false,fn);
 const why=await ev(async()=>{const us=SET().users||[];const i=us.findIndex(u=>u.uid&&!(window.MYTOOL?.cfg?.admins||[]).map(x=>String(x).toLowerCase()).includes(String(u.uid).toLowerCase())&&!userRoles(u).includes("owner"));S.f.access2={tab:"why",i:String(i),col:"payments",act:"del"};go("access2",{},{force:true});await new Promise(r=>setTimeout(r,200));return document.getElementById("view").innerText});
 t("Why?: says Yes / No and lists the chain (roles, module setting, switch, companies)",/(✓ Yes|✕ No)/.test(why)&&/Roles:/.test(why)&&/Companies:/.test(why),why.slice(0,400));
 t("Settings menu has Roles & rights; + Create has it",await ev(()=>NAV_MODULES.some(m=>m.items.some(i=>i[1]==="access2"))&&chItems().some(x=>x.key==="x:access2")));
 /* settings centre */
 await ev(()=>{S.setupTab="lists";go("setup",{},{force:true})});await pg.waitForTimeout(400);
 const sc=await ev(()=>({nav:document.querySelectorAll(".s2nav .s2i").length,groups:[...document.querySelectorAll(".s2gh")].map(x=>x.textContent),links:[...document.querySelectorAll(".s2x")].map(x=>x.textContent.trim())}));
 t("Settings centre: parts in groups on the left (Company · Stock & places · Lists & forms · Money · People · System) + links to Roles & rights, Places & shops, Rules",sc.nav>=15&&sc.groups.length===6&&sc.links.some(x=>/Roles & rights/.test(x))&&sc.links.some(x=>/Places & shops/.test(x)),sc);
 const qv=await ev(()=>((SET().locations||[])[0]||{}).name||((SET().companies||[])[0]||{}).name||"a");await pg.fill("#s2q",qv);await pg.waitForTimeout(250);const hit=await ev(async()=>{const b=document.querySelector(".s2hit");if(!b)return{none:1};const go2=b.dataset.scgo;b.click();await new Promise(r=>setTimeout(r,500));return{go2,tab:S.setupTab,hl:!!document.querySelector(".s2hl")}});
 t("Settings search finds a value in any part and opens that part with it highlighted",hit.go2&&hit.tab===hit.go2,hit);
 /* documents module */
 await ev(()=>chRun("x:documents"));await pg.waitForTimeout(500);const dt=await ev(async()=>{const n=document.querySelectorAll(".dct-i").length;const all=dcRows().length;const b=document.querySelector(".dct-i");b&&b.click();await new Promise(r=>setTimeout(r,300));return{n,all,after:dcRows().length,on:!!document.querySelector(".dct-i.on")}});
 t("Documents: tree on the left (supplier / kind / on / company / month with counts); pressing one narrows the list",dt.n>0&&dt.on&&dt.after<=dt.all,dt);
 await ev(()=>{const b=document.querySelector('#w2crumb [data-w2="back"]');b&&b.click()});
 t("no page errors",!errs.length,errs);
 console.log(`\n${ok} passed, ${bad} failed`);await br.close();process.exit(bad?1:0)})();
