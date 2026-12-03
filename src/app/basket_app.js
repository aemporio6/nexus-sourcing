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
 <div class="ppsec"><h3 style="margin:0 0 8px">Use</h3>
 ${step("→","Share › “MY TOOL basket”","From any app: a photo, a PDF, several files, a link, a message.")}
 ${step("→","Select text › “MY TOOL basket”","In the little menu that appears over selected text (under ⋮ on some phones).")}
 ${step("→","Working on","Type an order such as 074 in the helper: it travels with everything you add until you clear it.")}
 ${step("→","Ask or Quiet","Ask: each time “send now or keep collecting”. Quiet: it just keeps it; send from the notification, the tile or the helper.")}
 ${step("→","Send to MY TOOL","MY TOOL opens with “Shared to MY TOOL” and suggests where each thing goes.")}</div>
 <p class="status">iPhone: there is no helper app. Use Safari › Share on a file or photo, or open MY TOOL and use Import / Documents.</p></div>`;
 document.body.appendChild(w)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-bk]");if(!b)return;if(b.dataset.bk==="close")document.getElementById("bkwin")?.remove();if(b.dataset.bk==="copy"){try{navigator.clipboard.writeText(BK_URL);toast("Link copied")}catch(_){toast(BK_URL)}}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("bkwin")&&!document.getElementById("ccask"))document.getElementById("bkwin").remove()});
chRegister({k:"basketapp",title:"Phone helper app (Android): MY TOOL Basket",hint:"Collect screenshots, files and text on the phone and send them to MY TOOL together — download and how to use",page:"import",words:"phone mobile android app apk basket helper agent whatsapp wechat alibaba share screenshot collect install download tile notification",when:()=>true,run:()=>bkOpen()});
(function(){try{const st=document.createElement("style");st.textContent=`.bkstep{display:flex;gap:12px;align-items:flex-start;padding:8px 0}.bkstep .d2n{margin-top:2px}`;document.head.appendChild(st)}catch(_){}})();
