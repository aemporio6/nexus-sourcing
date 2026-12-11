/* ---------- Shell 2.0: every module opens as a full page, not a pop-up (owner 11 Dec 2026) ----------
   Owner: "it looks like small forms, not software". Documents, People & Access, Inbox, Ledger, Rules, Money ahead, Labels,
   Fix it, Upload links, Supplier inbox, Folder scan, Accounts, Data check, Phone helper … were windows over the page.
   Here, ONE place turns each of them into a page of the app: it sits in the main area under the top bar, the menu stays on the
   left, a breadcrumb "Home › <name>" and "← Back" lead the page, the browser's Back button closes it, and pressing anything in
   the menu leaves it. Small questions stay small (the "Are you sure?" card, the file preview, More filters, Arrange, "Where
   does this go?"). The modules themselves are unchanged — they still find their window by its id. */
/* create: no entry of its own — it is how windows open */
/* the file preview opens as a side panel next to a page on a wide screen (the list stays visible) */
function w2Side(){const pv=document.getElementById("pvwin");const main=document.querySelector(".main");if(!main)return;const side=!!pv&&!!document.querySelector(".w2page")&&innerWidth>=1200;if(pv)pv.classList.toggle("w2side",side);main.classList.toggle("w2side-on",side)}
const W2_KEEP=new Set(["dywin","pvwin","femore","scrarr","dbpwin","ccchip","scrmag","scrbot","scrstrip","lockscr","sfask"]);
let W2_ON=null,W2_FROM=null,W2_HASH="",W2_AT=0;
function w2Is(el){try{return el&&el.nodeType===1&&!W2_KEEP.has(el.id)&&el.dataset.w2!=="no"&&el.matches(".dbwin,.ppwinlike,#ppwin,#ivwin,#sbwin,#fxwin,#ulwin")}catch(_){return false}}
const W2_PARENT={ppwin:["Roles & rights","access2"],ivwin:["Roles & rights","access2"]};
function w2Title(w){if(w.id==="ppwin"){const h=w.querySelector("h1,h2");if(h&&h.textContent.trim())return h.textContent.trim().slice(0,60)}const a=w.getAttribute("aria-label");if(a)return a;const h=w.querySelector("h1,h2,.pphead b,.pphead h3,h3");return h?h.textContent.replace(/[✕×]/g,"").trim().slice(0,60):"Page"}
function w2CloseBtn(w){return[...w.querySelectorAll("button,a")].find(b=>{const t=(b.textContent||"").replace(/\s+/g," ").trim(),l=b.getAttribute("aria-label")||"";return/^(✕ ?)?close$|^[✕×]$/i.test(t)||/^close/i.test(l)||/close$/i.test(b.dataset&&Object.values(b.dataset).join(" ")||"")})}
function w2Dock(w){const main=document.querySelector(".main");const view=document.getElementById("view");if(!main||!view||w.classList.contains("w2page"))return;
 if(W2_ON&&W2_ON!==w&&W2_ON.isConnected)w2Leave(W2_ON,{quiet:1});
 w.classList.add("w2page");w.removeAttribute("aria-modal");w.setAttribute("role","region");view.after(w);main.classList.add("w2on");W2_ON=w;W2_HASH=location.hash;W2_AT=Date.now();
 const title=w2Title(w);/* the breadcrumb sits just above the page (outside it), so a module that redraws its whole window does not wipe it */
 let c=document.getElementById("w2crumb");if(!c){c=document.createElement("nav");c.id="w2crumb";c.className="w2crumb";c.setAttribute("aria-label","Breadcrumb")}const par=W2_PARENT[w.id];c.innerHTML=`<button type="button" class="btn sm" data-w2="back">← Back</button><span><a href="#/home" data-w2="home">Home</a> › ${par?`<a href="#/${par[1]}" data-w2="page" data-page="${par[1]}">${esc(par[0])}</a> › `:""}<b>${esc(title)}</b></span><span class="w2jump"></span>`;w.before(c);setTimeout(()=>w2Jump(w),60);
 try{document.title=`${title} · MY TOOL`}catch(_){}
 try{if(!history.state||!history.state.w2)history.pushState({w2:w.id||1},"",location.href)}catch(_){}
 try{window.scrollTo({top:0})}catch(_){}
 w2HideClose(w);if(!w._w2mo){w._w2mo=new MutationObserver(()=>{w2HideClose(w);clearTimeout(w._w2jt);w._w2jt=setTimeout(()=>w2Jump(w),120)});w._w2mo.observe(w,{childList:true,subtree:true})}}
/* on a page "← Back" (top) does what the window's own Close did — one way out, not two */
/* long pages: small "jump to" buttons for their numbered parts (1 · Profile, 2 · Roles …) */
function w2Jump(w){const c=document.getElementById("w2crumb");if(!c||!w.isConnected)return;const j=c.querySelector(".w2jump");if(!j)return;const hs=[...w.querySelectorAll("h2,h3,.ppsec>b:first-child")].filter(h=>/^\s*\d+\s*·/.test(h.textContent)).slice(0,10);
 j.innerHTML=hs.length>=3?hs.map((h,k)=>`<button type="button" class="w2j" data-w2="jump" data-k="${k}">${esc(h.textContent.replace(/—.*$/,"").trim().slice(0,22))}</button>`).join(""):"";j._hs=hs}
function w2HideClose(w){const cb=w2CloseBtn(w);if(cb&&!cb.classList.contains("w2hide")){cb.classList.add("w2hide");cb.setAttribute("aria-hidden","true");cb.tabIndex=-1}}
function w2Restore(){const main=document.querySelector(".main");if(main&&![...document.querySelectorAll(".w2page")].some(x=>x.isConnected)){main.classList.remove("w2on");document.getElementById("w2crumb")?.remove()}if(W2_ON&&!W2_ON.isConnected)W2_ON=null}
/* leave the page the way the module itself closes it (its own Close), else take it away */
function w2Leave(w,o={}){if(!w||!w.isConnected){w2Restore();return}const cb=w2CloseBtn(w);if(cb){try{cb.click()}catch(_){}}if(w.isConnected){try{if(/^(ppwin|ivwin|sbwin|ulwin)$/.test(w.id)||w.classList.contains("dbwin")||w.classList.contains("ppwinlike"))w.remove()}catch(_){}}w2Restore();if(!o.quiet){try{document.title=document.title.replace(/^.* · MY TOOL$/,"MY TOOL")}catch(_){}}}
function w2LeaveAll(o){[...document.querySelectorAll(".w2page")].forEach(w=>w2Leave(w,o))}
(function(){try{
 const mo=new MutationObserver(ms=>{w2Side();for(const m of ms){m.addedNodes.forEach(n=>{if(w2Is(n))w2Dock(n)});if([...m.removedNodes].some(n=>n.nodeType===1&&n.classList&&n.classList.contains("w2page")))w2Restore()}});
 const start=()=>{mo.observe(document.body,{childList:true});const mainEl=document.querySelector(".main");if(mainEl)mo.observe(mainEl,{childList:true});[...document.body.children].forEach(n=>{if(w2Is(n))w2Dock(n)})};
 if(document.body)start();else document.addEventListener("DOMContentLoaded",start);
 /* the menu, the logo, Home and every link to a page leave the docked page */
 window.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-w2]");if(b){e.preventDefault();const w=W2_ON&&W2_ON.isConnected?W2_ON:document.querySelector(".w2page");if(b.dataset.w2==="back"){if(history.state&&history.state.w2)history.back();else w2Leave(w)}else if(b.dataset.w2==="jump"){const j=b.closest(".w2jump");const h=j&&j._hs&&j._hs[+b.dataset.k];if(h)h.scrollIntoView({behavior:"smooth",block:"start"})}else if(b.dataset.w2==="page"){w2LeaveAll({quiet:1});go(b.dataset.page,{},{force:true})}else{w2LeaveAll();go("home")}return}
  if(!document.querySelector(".w2page"))return;const n=e.target.closest("#rail [data-nav],#rail a,.top [data-nav],#tabbar [data-nav],.brand,.logo");if(n&&!n.closest(".w2page"))w2LeaveAll({quiet:1})},true);
 window.addEventListener("popstate",()=>{if(document.querySelector(".w2page"))w2LeaveAll()});
 window.addEventListener("hashchange",()=>{if(!document.querySelector(".w2page"))return;/* a move that came with opening the page (search, + Create) keeps it */if(Date.now()-W2_AT<1500){W2_HASH=location.hash;return}if(location.hash!==W2_HASH)w2LeaveAll({quiet:1})});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.querySelector(".w2page")&&!document.querySelector("#dywin,#pvwin,#femore,#scrarr,#dbpwin")){/* the module's own Esc closes it; nothing extra */}});
 const st=document.createElement("style");st.id="shell2";st.textContent=`
.main.w2on>#view{display:none}
.w2page{position:static!important;inset:auto!important;background:transparent!important;display:block!important;z-index:auto!important;padding:0!important;align-items:initial!important;justify-content:initial!important;backdrop-filter:none!important}
.w2page>.ppbody,.w2page>div:only-child{width:auto!important;max-width:none!important;max-height:none!important;height:auto!important;margin:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;overflow:visible!important;padding:6px 28px 40px!important;inset:auto!important;position:static!important;transform:none!important}
.w2jump{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}.w2j{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--fg)}.w2j:hover{background:var(--hover)}#pvwin.w2side{position:fixed!important;inset:70px 0 0 auto!important;width:min(44vw,720px)!important;background:var(--card)!important;border-left:1px solid var(--line);box-shadow:-8px 0 24px rgba(0,0,0,.08);display:block!important;z-index:40!important}#pvwin.w2side>.ppbody{width:100%!important;height:100%!important;max-height:none!important;overflow:auto!important;border-radius:0!important;margin:0!important}.main.w2side-on>.w2page,.main.w2side-on>#w2crumb{margin-right:min(44vw,720px)}.w2crumb{display:flex;align-items:center;gap:12px;padding:14px 28px 4px;color:var(--muted);font-size:13.5px;flex-wrap:wrap}.w2crumb a{color:var(--muted);text-decoration:none}.w2crumb a:hover{color:var(--acc);text-decoration:underline}.w2crumb b{color:var(--fg)}
.w2page :is(.pphead,.ppbody>header,.ppbody>.hdr){position:static!important;background:transparent!important;border:0!important;padding-left:0!important;padding-right:0!important}
.w2page .ppbody>:is(h1,h2):first-child,.w2page .pphead :is(h1,h2,h3,b):first-child{font-size:24px!important;line-height:1.25}
.w2page :is(.ppsec,.card){background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:0 0 14px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.w2page table{width:100%}.w2page .w2hide{display:none!important}.w2page :is(.tbl,.ppsec){overflow-x:auto}
@media(max-width:900px){.w2page>.ppbody,.w2page>div:only-child{padding:6px 14px 90px!important}.w2crumb{padding:10px 14px 2px}}
@media print{.w2crumb{display:none}}`;document.head.appendChild(st)}catch(e){console.warn("shell2",e)}})();
