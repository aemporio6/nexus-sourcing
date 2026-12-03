// The look chosen on 3 Dec 2026: Home = "Today's work" grouped by the steps of the work; phone bar; nothing wider than the screen.
// Demo :8093.  Run: NODE_PATH=/opt/npm-tools/node_modules node tests/t_design2.js
process.env.MT_URL=process.env.MT_URL||"http://localhost:"+(process.env.PORT||8093)+"/index.html?demo";const h=require("./imp/h.js");
(async()=>{const {br,pg,errs}=await h.open({viewport:{width:1360,height:1000}});let ok=0,bad=0;const t=(n,c,x)=>{c?ok++:bad++;console.log((c?"PASS ":"FAIL ")+n+(c?"":" → "+String(JSON.stringify(x)).slice(0,700)))};
 await pg.evaluate(()=>go("home",{},{force:true}));await pg.waitForTimeout(700);
 let st=await pg.evaluate(()=>({h1:document.querySelector(".hdr h1")?.textContent,need:document.querySelector(".d2need")?.textContent,groups:[...document.querySelectorAll(".d2g .d2gh h2")].map(x=>x.textContent),rows:document.querySelectorAll(".d2g .att").length,att:attn().length,old:[...document.querySelectorAll(".card-h h2")].some(x=>x.textContent==="Needs attention"),money:!!document.querySelector(".d2right .card-h h2")&&document.querySelector(".d2right .card-h h2").textContent,diary:[...document.querySelectorAll(".d2right .card-h h2")].some(x=>/What happened today/.test(x.textContent)),saved:!!document.querySelector(".d2saved")}));
 const order=["Buy","Pay","Ship","Receive","Stock","Tidy up"];
 t("Home is “Today's work” and says how many things need you",st.h1==="Today's work"&&/need|waiting/i.test(st.need||""),st);
 t("the list is grouped by the steps of the work, in their order",st.groups.length>0&&st.groups.every(g=>order.includes(g))&&st.groups.join()===order.filter(g=>st.groups.includes(g)).join()&&!st.old,st);
 t("beside it: money going out, what happened today, saved line",st.money==="Money going out"&&st.diary&&st.saved,st);
 st=await pg.evaluate(()=>{const a=attn();const by={};a.forEach(x=>{const k=d2Stage(x);by[k]=(by[k]||0)+1});return{sum:Object.values(by).reduce((s,n)=>s+n,0),n:a.length,pay:a.filter(x=>x.act&&x.act.k==="pay").every(x=>d2Stage(x)==="pay"),rec:a.filter(x=>x.act&&x.act.k==="receive").every(x=>d2Stage(x)==="receive")}});
 t("every waiting thing is in exactly one group; payments under Pay, arrivals under Receive",st.sum===st.n&&st.pay&&st.rec,st);
 const b=await pg.$(".d2g .att button.btn");if(b){await b.click();await pg.waitForTimeout(500);t("a row's button still does its job (something opened)",await pg.evaluate(()=>!!S.drawer||S.view.k!=="home"||!!document.querySelector(".dbwin,#ccask")),null);await pg.evaluate(()=>{S.drawer=null;go("home",{},{force:true})})}
 await pg.click('[data-d2="diary"]');await pg.waitForTimeout(300);t("Diary opens from the menu",await pg.evaluate(()=>!!document.getElementById("dywin")));await pg.evaluate(()=>dyClose());
 await pg.setViewportSize({width:390,height:844});await pg.evaluate(()=>go("home",{},{force:true}));await pg.waitForTimeout(700);
 st=await pg.evaluate(()=>({tabs:[...document.querySelectorAll("#tabbar button span")].map(x=>x.textContent.replace(/ · \d+$/,"")),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,small:[...document.querySelectorAll(".d2g .att .btn")].filter(x=>x.getBoundingClientRect().height<43.5).length}));
 t("phone bar: Home · Buy · Pay · Ship · More",st.tabs.slice(0,4).join()==="Home,Buy,Pay,Ship"&&st.tabs.length===5,st);
 t("phone: nothing wider than the screen, buttons big enough for a thumb",st.sw<=st.cw+2&&st.small===0,st);
 t("no page errors",errs.length===0,errs);
 console.log(`\n${ok} pass, ${bad} fail`);await br.close();process.exit(bad?1:0)})();
