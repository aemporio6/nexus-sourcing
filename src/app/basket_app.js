/* ---------- The phone helper "MY TOOL Basket" (Android) — where to get it and how it works (owner, 3 Dec 2026) ----------
   A small separate app, installed from the repo's Releases page (not from the Play Store). It keeps what is shared to it on the
   phone (the basket) and hands everything to MY TOOL in one go through the phone's own Share — so MY TOOL's usual
   "Shared to MY TOOL" window places it, asks, and saves nothing without a Yes. The helper has no sign-in and reads no data. */
const BK_URL="https://github.com/aemporio6/nexus-sourcing/releases/tag/basket-latest";
function bkOpen(){document.getElementById("bkwin")?.remove();const w=document.createElement("div");w.id="bkwin";w.className="dbwin";w.style.zIndex="67";w.setAttribute("role","dialog");w.setAttribute("aria-modal","true");w.setAttribute("aria-label","Phone helper app");
 const step=(n,t,s)=>`<div class="bkstep"><span class="d2n on" aria-hidden="true">${n}</span><div><b>${t}</b><div class="status">${s}</div></div></div>`;
 w.innerHTML=`<div class="ppbody" style="width:min(680px,100%)"><div class="pphead"><h2 style="margin:0;flex:1">Phone helper: MY TOOL Basket</h2><button type="button" class="btn" data-bk="close">✕ Close</button></div>
 <p class="note">For Android. Collect screenshots, files and text from WhatsApp, WeChat, Alibaba or anywhere into a basket on the phone, then send them to MY TOOL together. MY TOOL still asks before anything is saved.</p>
 <div class="ppsec"><h3 style="margin:0 0 8px">Install (once)</h3>
 ${step(1,"Install MY TOOL itself on the phone first","Open mytool.vartleaves.com in Chrome › ⋮ › Add to Home screen › Install. The helper hands things to this app.")}
 ${step(2,"Open the download page on the phone","Tap the file MYTOOL-Basket.apk, then Open › Install. The first time Android asks to allow Chrome to install apps — allow it for this once.")}
 ${step(3,"Open “MY TOOL Basket” once","Allow its notification (one quiet line while something waits). Optional: add its tile to the quick-settings panel (pull down › edit › MY TOOL basket).")}
 <div class="ixbar" style="margin-top:10px"><a class="btn pri" href="${BK_URL}" target="_blank" rel="noopener">Open the download page</a><button type="button" class="btn" data-bk="copy">Copy the link</button></div></div>
 <div class="ppsec"><h3 style="margin:0 0 8px">Connect (once, on the phone)</h3>
 ${step(4,"Open MY TOOL on the phone and press Connect","The helper then sends straight into MY TOOL's inbox — MY TOOL does not have to open. It also gets the short names of your open orders to choose from.")}
 <div class="ixbar" style="margin-top:10px"><button type="button" class="btn pri" data-bk="connect">Connect this phone</button><button type="button" class="btn" data-bk="orders">Send my open orders to the phone again</button></div>
 <p class="status">What the phone sends waits in Home › “From suppliers — to check” under “My phone”, with MY TOOL's recommendation. Nothing enters a record without your Yes.</p></div>
 <div class="ppsec"><h3 style="margin:0 0 8px">Use</h3>
 ${step("→","The button on the screen","Switch it on in the helper (Accessibility). Select text or tap Copy in WhatsApp, WeChat, anywhere: “→ MY TOOL” shows at the edge. Tap it, choose the order and what it is. “This screen” sends a picture of what you see.")}
 ${step("→","Share › “MY TOOL basket”","From any app: a photo, a PDF, several files, a link, a message.")}
 ${step("→","Select text › “MY TOOL basket”","In the little menu that appears over selected text (under ⋮ on some phones).")}
 ${step("→","Working on","Type an order such as 074 in the helper: it travels with everything you add until you clear it.")}
 ${step("→","Ask or Quiet","Ask: each time “send now or keep collecting”. Quiet: it just keeps it; send from the notification, the tile or the helper.")}
 ${step("→","Send to MY TOOL","MY TOOL opens with “Shared to MY TOOL” and suggests where each thing goes.")}</div>
 <p class="status">iPhone: there is no helper app. Use Safari › Share on a file or photo, or open MY TOOL and use Import / Documents.</p></div>`;
 document.body.appendChild(w)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-bk]");if(!b)return;if(b.dataset.bk==="close")document.getElementById("bkwin")?.remove();if(b.dataset.bk==="handclose")document.getElementById("bkhand")?.remove();if(b.dataset.bk==="copycode"){const u=document.getElementById("bkgo")?.dataset.code||"";(async()=>{try{await navigator.clipboard.writeText(u);b.textContent="Copied ✓ — now open MY TOOL Basket and paste"}catch(_){const ta=document.createElement("textarea");ta.value=u;ta.setAttribute("readonly","");ta.style.cssText="width:100%;height:90px;margin-top:8px;font-size:12px";b.after(ta);ta.select();b.textContent="Press and hold the text below › Copy"}})()}if(b.dataset.bk==="connect")bkConnect();if(b.dataset.bk==="orders")bkSendOrders();if(b.dataset.bk==="copy"){try{navigator.clipboard.writeText(BK_URL);toast("Link copied")}catch(_){toast(BK_URL)}}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("bkwin")&&!document.getElementById("ccask"))document.getElementById("bkwin").remove()});
/* ---- the phone sends straight into the company inbox (owner, 4 Dec 2026: "without the tool coming to the front") ----
   The helper uses the SAME door a supplier's upload link uses: a secret link that can only drop files into "MY TOOL – INBOX".
   It reads nothing. What arrives waits in "From suppliers — to check" with MY TOOL's recommendation; nothing enters a record
   without a Yes. The link belongs to a party "My phone"; the Owner can switch it off there like any upload link. */
const BK_PARTY="My phone";
function bkParty(){return live(D.parties||[]).find(p=>p.phoneHelper||norm(p.name)===norm(BK_PARTY))}
function bkOrders(){return live(D.purchases||[]).filter(p=>!["closed","cancelled"].includes(p.status)).sort((a,b)=>String(b.no).localeCompare(String(a.no))).slice(0,80).map(p=>{try{return refLine(p).split(" · ").slice(0,3).join(" · ")}catch(_){return p.no}})}
async function bkConnect(){try{return await bkConnect0()}catch(e){console.error("connect",e);try{await ccAsk({title:"Connecting stopped",lines:[{text:"MY TOOL could not finish connecting the phone."},{text:"What went wrong: "+String(e&&e.message||e)}],result:["Nothing was half-saved that matters — press Connect again. If it stops again, send this message to support."],yes:"OK",no:"Close"})}catch(_){toast("Connecting stopped: "+(e&&e.message||e),{ms:9000})}}}
async function bkConnect0(){const stop=(t,why)=>ccAsk({title:t,lines:[{text:why}],yes:"OK",no:"Close"});if(!S.isOwner){await stop("This sign-in cannot connect a phone","Only an Owner (aemporio6 or vartleaves.data) can connect the phone helper. Sign in here as the Owner and press Connect again.");return}const gid=slGwId()||(((window.MYTOOL&&MYTOOL.companyGateway)||"").match(/\/macros\/s\/([A-Za-z0-9_-]+)\/exec$/)||[])[1]||"";if(!gid){await stop("Not connected to the company data","MY TOOL is not on the company data on this device, so there is no inbox to send to. Open MY TOOL signed in with Google (not the demo) and press Connect again.");return}
 let p=bkParty();const had=p&&p.upload&&p.upload.on!==false&&p.upload.t;
 const a=await ccAsk({title:"Connect this phone?",lines:[{text:had?"The phone helper link is already made — the same link is handed to the phone again.":"A party “My phone” is made with its own upload link (like a supplier's link, 365 days, 200 things a day)."},{text:"The link and the short names of your open orders go to the MY TOOL Basket app on THIS phone."}],result:["From then on the helper drops what you send into the inbox “From suppliers — to check”. The only thing it can read is a short brief MY TOOL keeps for it: open orders, what is still to pay on each, the next step.","You can switch the link off any time: Suppliers › Upload links › My phone."],yes:"Yes, connect",no:"Not now"});if(a!=="yes")return;
 if(!p){let types=[];try{types=(items("partyType")||[]).map(t=>t&&(t.id||t.k)).filter(Boolean)}catch(_){}const type=["other","inspector","customs"].find(t=>types.includes(t))||types.find(t=>t!=="supplier"&&t!=="forwarder")||"supplier";const code=partyCode(type);
  await writeDoc("parties",code,{code,type,name:BK_PARTY,phoneHelper:true,status:"active",tags:[],links:[],docs:{},notes:"The Owner's phone helper (MY TOOL Basket). Not a supplier — it only owns the phone's upload link."},"My phone added (phone helper)");p=(D.parties||[]).find(d=>d.code===code)}
 if(!p){toast("Could not make the party");return}
 let tok=had?p.upload.t:null;if(!tok){tok=slTok();const h=await slHash(tok);const up={h,t:tok,on:true,days:3650,exp:addDays(today(),3650),max:200,orders:false,quiet:true,made:nowIso(),by:uid||"local"};if(await updateDoc("parties",p.id||p.code,{upload:up},"My phone: helper link made")===false)return}
 const url="mytoolbasket://link?u="+encodeURIComponent(tok)+"&g="+encodeURIComponent(gid)+"&d="+encodeURIComponent(JSON.stringify(bkOrders()));
 bkHand(url,"Last step: tap the button","MY TOOL Basket opens and says “Connected to MY TOOL ✓”. This is needed only once — the phone stays connected.")}
/* A browser only opens another app from a real tap — so the hand-over is a button the person presses (the first version tried to
   open the helper by itself after saving, and the phone silently ignored it: "Send" then still opened MY TOOL). */
/* intent:// names the app itself, so Android opens MY TOOL Basket and nothing else (a plain mytoolbasket:// link is sometimes ignored) */
function bkIntent(url){try{const u=String(url).replace(/^mytoolbasket:\/\//,"");return"intent://"+u+"#Intent;scheme=mytoolbasket;package=com.vartleaves.mytool.basket;end"}catch(_){return url}}
function bkHand(url,title,hint){document.getElementById("bkhand")?.remove();const w=document.createElement("div");w.id="bkhand";w.className="ccwrap";w.setAttribute("role","dialog");w.setAttribute("aria-modal","true");w.setAttribute("aria-label",title);
 w.innerHTML=`<div class="cccard"><div class="cct">${esc(title)}</div><p class="note" style="margin:6px 0 14px">${esc(hint)}</p><a class="btn pri" id="bkgo" data-code="${esc(url)}" href="${esc(bkIntent(url))}" style="display:flex;justify-content:center;min-height:52px;align-items:center;font-size:16px">Open MY TOOL Basket</a><p class="status" style="margin:12px 0 6px">If that button does nothing, use the other way: copy the code here, open MY TOOL Basket and press “…or paste the connect code”.</p><button type="button" class="btn" data-bk="copycode" style="width:100%;min-height:48px">Copy the code</button><p class="status" style="margin:12px 0 0">Nothing happens? The helper is not installed on this device — this step must be done on the phone where MY TOOL Basket is installed.</p><div class="ixbar" style="margin-top:12px;justify-content:flex-end"><button type="button" class="btn" data-bk="handclose">Done</button></div></div>`;document.body.appendChild(w)}
function bkSendOrders(){bkHand("mytoolbasket://orders?d="+encodeURIComponent(JSON.stringify(bkOrders())),"Send the order list to the helper","Tap the button below on the phone. The helper says how many orders it received.")}
/* "For 074" written by the helper (the order chosen on the phone) outranks every guess */
dbRank=(function(orig){return function(f){const r=orig.apply(this,arguments);try{const txt=[f&&f.note,f&&f.text,f&&f.name].filter(Boolean).join(" ");const m=/\bFor\s+#?(\d{1,4})\b/.exec(txt);if(m&&r&&r.list){const n=String(+m[1]).padStart(3,"0");const p=live(D.purchases||[]).find(x=>refNum(x)===n);if(p){const why="for "+n+" — chosen on the phone";let e=r.list.find(o=>o.col==="purchases"&&o.id===p.no);if(e){e.s=Math.max(e.s,60);e.why=[why,...(e.why||[]).filter(w=>w!==why)]}else{e={col:"purchases",id:p.no,s:60,why:[why]};r.list.push(e)}r.list.sort((a,b)=>b.s-a.s);r.list.forEach(o=>{o.pct=Math.max(5,Math.min(99,Math.round(o.s)));if(!o.label){const x=docOf(o.col,o.id);o.label=x?dbLabel(o.col,x):o.id}})}}}catch(_){}return r}})(dbRank);
try{if(/[?&]helper=connect\b/.test(location.search)){const go=()=>{if(S.ready&&typeof D==="object"&&D.parties){try{bkConnect()}catch(_){}}else setTimeout(go,600)};setTimeout(go,1200)}else if(/[?&]helper=1\b/.test(location.search)){const go=()=>{if(S.ready&&typeof D==="object"&&D.parties){try{bkOpen()}catch(_){}}else setTimeout(go,600)};setTimeout(go,900)}}catch(_){}
/* ---- what the phone sends goes to ITS PLACE by itself (owner, 4 Dec 2026: "once connected, it goes to its place — the tool must not
   have to be opened"). The order and the kind chosen on the phone ARE the person's Yes, so no second question is asked here.
   The phone puts it in the company inbox at once (MY TOOL does not open). The first MY TOOL that is open on an Owner's device —
   phone or laptop, now or later — moves it onto that order (a tracking number with only one shipment on the order goes onto the
   shipment). Each placing is in the Diary and can be taken off (Supplier inbox › History › Take off). Without an order chosen it
   stays in the inbox with MY TOOL's recommendation, as before. */
function bkPhoneItem(f){const pa=bkParty();return!!pa&&f&&f.party===(pa.code||pa.id)}
function bkTarget(f){const m=/\bFor\s+#?0*(\d{1,4})\b/.exec(String(f.note||""));if(!m)return null;const n=String(+m[1]).padStart(3,"0");const p=live(D.purchases||[]).find(x=>refNum(x)===n);if(!p)return null;
 const kind=String(f.kind||"").toLowerCase();if(/freight|tracking/.test(kind)){const sh=live(D.shipments||[]).filter(s=>s.status!=="cancelled"&&dbOrderOf("shipments",s).includes(p.no));if(sh.length===1)return{col:"shipments",id:sh[0].no,po:p}}return{col:"purchases",id:p.no,po:p}}
async function bkPlace(list){if(!S.isOwner||S._bkPlacing||!Array.isArray(list))return 0;const todo=list.filter(f=>bkPhoneItem(f)&&bkTarget(f));if(!todo.length)return 0;S._bkPlacing=true;let n=0;const done=[];
 try{for(const f of todo){const t=bkTarget(f);const rec=docOf(t.col,t.id);if(!rec)continue;try{const r=await MYTOOL.gwCall("inboxDone",{id:f.id,attach:true,to:t.col+":"+t.id});const url=r.url||f.link;if(!url)continue;
   const kind=String(f.kind||"").trim()||"From the phone";let text=String(f.note||"").replace(/^For\s+#?\w+/,"");if(f.kind)text=text.replace(new RegExp("^\\s*·\\s*"+String(f.kind).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")),"");text=text.replace(/^[\s·:—-]+/,"").trim();const label=`${kind}${text?": "+text.slice(0,80):""} (from the phone)`;
   const key=rec.no||rec.id;const links=(rec.links||[]).concat([{label,url,from:"phone",party:f.party,by:uid||"",at:nowIso(),kind}]);await updateDoc(t.col,key,{links},`${label} put on ${key} — sent from the phone`);
   try{logEv("phone",t.col,key,`From the phone: ${label} → ${key}`)}catch(_){}try{if(typeof ccNote==="function")ccNote(key,label,"from the phone")}catch(_){}n++;done.push(f.id);
  }catch(e){console.warn("phone place",e)}}}finally{S._bkPlacing=false}
 if(done.length&&S.slIn&&Array.isArray(S.slIn.list))S.slIn.list=S.slIn.list.filter(x=>!done.includes(x.id));
 if(n){toast(`${n} thing${n===1?"":"s"} from your phone put on ${n===1?"its":"their"} order${n===1?"":"s"} — see Diary`);try{render()}catch(_){}}return n}
if(typeof slLoad==="function")slLoad=(function(orig){return async function(){const r=await orig.apply(this,arguments);try{if(S.slIn&&S.slIn.list&&S.slIn.list.length)await bkPlace(S.slIn.list)}catch(e){console.warn(e)}return r}})(slLoad);
/* look for phone items every 2 minutes while MY TOOL is open on an Owner's device (the inbox list is otherwise refreshed every 5) */
setInterval(()=>{try{if(S.ready&&S.isOwner&&bkParty()&&document.visibilityState==="visible")slLoad(true)}catch(_){}},120000);
chRegister({k:"basketapp",title:"Phone helper app (Android): MY TOOL Basket",hint:"Collect screenshots, files and text on the phone and send them to MY TOOL together — download and how to use",page:"import",words:"phone mobile android app apk basket helper agent whatsapp wechat alibaba share screenshot collect install download tile notification",when:()=>true,run:()=>bkOpen()});
(function(){try{const st=document.createElement("style");st.textContent=`.bkstep{display:flex;gap:12px;align-items:flex-start;padding:8px 0}.bkstep .d2n{margin-top:2px}`;document.head.appendChild(st)}catch(_){}})();
/* ---------- The phone can READ a short brief (owner's yes, 4 Dec 2026: "finish what is left") ----------
   An Owner device keeps a small summary on the "My phone" party (upload.brief): open orders by their short name, what is still to
   pay on each, the next step, and the total still owed to suppliers. The gateway hands it ONLY to the phone's own link
   (supplierInfo answers with it for a phoneHelper party) and strips it for everybody except the Owners — so a team member with
   hidden money never sees it. The phone still cannot read anything else. Refreshed every 10 minutes while an Owner MY TOOL is
   open, only when something changed. */
function bkBrief(){const cut=s=>String(s||"").slice(0,70);const open=live(D.purchases||[]).filter(p=>!p.historic&&!["closed","cancelled","draft"].includes(p.status)).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).slice(0,40);
 let oweG=0;const orders=open.map(p=>{let st={outstandingCur:0};try{st=poState(p)}catch(_){}const left=st.outstandingCur>1?fmt(st.outstandingCur,p.cur):"";try{if(st.outstandingCur>1)oweG+=toGbp(st.outstandingCur,p.cur,today())||0}catch(_){}
  let nx="";try{nx=ofNextText(p).replace(/^Next:\s*/,"")}catch(_){}const o={k:refNum(p),t:cut(refLine(p)),left,next:cut(nx)};
  /* extra facts so the phone can match a file to this order with evidence (only numbers/codes/names already on the order) */
  try{if(p.piNo)o.pi=String(p.piNo).slice(0,30);if(p.folderNo)o.folder=String(p.folderNo).slice(0,12);if(p.party){const pr=(D.parties||[]).find(x=>x&&(x.code===p.party||x.id===p.party));const n=(pr&&pr.name)||pname(p.party);if(n)o.sup=cut(n)}
   const sk=[...new Set((p.lines||[]).map(l=>l&&l.sku).filter(Boolean))].slice(0,12);if(sk.length)o.skus=sk;
   const tt=poTotal(p);if(tt>0)o.total=Math.round(tt*100)/100;o.cur=p.cur||"RMB";if(st.outstandingCur>1)o.leftN=Math.round(st.outstandingCur*100)/100}catch(_){}
  return o});
 return{orders,owe:oweG?fmt(oweG,"GBP"):"",n:orders.length}}
function bkBriefSave(){try{if(!S.ready||!S.isOwner||(window.MYTOOL&&MYTOOL.demo&&!window.__BK_TEST))return false;const p=bkParty();if(!p||!p.upload||p.upload.on===false)return false;const b=bkBrief();const old=p.upload.brief||{};
 if(JSON.stringify({...old,at:0})===JSON.stringify({...b,at:0}))return false;b.at=nowIso();return updateDoc("parties",p.id,{upload:{...p.upload,brief:b}},"Phone brief refreshed",{derived:true,quiet:true,noUndo:true})}catch(e){console.warn("bkBrief",e);return false}}
setInterval(()=>{if(document.visibilityState==="visible")bkBriefSave()},600000);setTimeout(()=>bkBriefSave(),45000);
