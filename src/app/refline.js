/* ---------- One face for every order (owner, 3 Dec 2026) ----------
   An order is shown the same way EVERYWHERE — lists, every dropdown, search, cards, sentences:
        075 · F110 · 300 Plunger · 99 ctn · ¥12,400          (below, small: Joyce Wen · WAP-UK-JW20261114001)
   - 075   MY TOOL's own short number: 001, 002 … 074, 075 … 124. It is the last part of the record's key (PO-26-0075), so
           nothing stored changes and nothing old breaks; new orders simply continue.
   - F110  the owner's Drive folder number (field "Folder no."; older orders: taken from the old reference VAL-110).
   - name  "My reference" when the owner typed one; otherwise made by the tool: units + what it is (300 Plunger).
   - ctn, total — from the order.  The supplier's own invoice number stays, small, underneath — people who know that number
           still find the order by it; search works with all three.
   ONE centre: refNum / refLine / refSub. label() and the document matcher use it; a pass over the page gives every dropdown
   option and every place a key is written the same face — also in screens built later. Change the reference on the order and
   it changes everywhere at once. */
/* create: no entry of its own — it is how every order is named everywhere; "My reference" is a field of the order form */
const RF_KEY=/\bPO-\d{2}-\d{3,5}\b/g;
function rfIs(k){return/^PO-\d{2}-\d{3,5}$/.test(String(k||""))}
function refNum(x){const k=typeof x==="string"?x:(x&&x.no)||"";const m=String(k).match(/(\d+)$/);return m?String(+m[1]).padStart(3,"0"):String(k)}
function refFolder(x){if(!x)return"";const f=String(x.folderNo||"").trim();if(f&&!/^https?:/i.test(f)&&f.length<=12)return f.replace(/^#|^F(?=\d)/i,"");const o=[].concat(x.oldRef||[]).join(" ").match(/\bVAL-0*(\d{1,4})\b/i);return o?o[1]:""}
/* what the order is, in three or four words — the owner's own words win */
function refGoods(x){if(!x)return"";if(x.refName&&String(x.refName).trim())return String(x.refName).trim();const by={};let units=0;(x.lines||[]).forEach(l=>{const q=+l.q||0;units+=q;const p=product(l.sku);const cat=p&&p.category?String(p.category).split("-")[0]:"";let name=cat?(L("category",cat)||""):"";if(!name||name===cat){name=String((p&&p.name)||l.p||"").replace(/\(.*?\)/g," ").replace(/\b(material|weight|pack of|with|for the|full new|pp|white|black|grey|gray)\b.*$/i," ").trim().split(/\s+/).slice(0,3).join(" ")||String((p&&p.name)||l.p||"").split(/\s+/).slice(0,3).join(" ")}
  if(name)by[name]=(by[name]||0)+Math.max(q,1)});const names=Object.keys(by).sort((a,b)=>by[b]-by[a]);
 if(!names.length)return String(poDesc(x)||x.desc||"").replace(/\s+/g," ").trim().split(" ").slice(0,4).join(" ");return`${units?units.toLocaleString()+" ":""}${names[0]}${names.length>1?" +"+(names.length-1):""}`}
function refMoney(x){const t=Number(x&&x.total)||0;if(!t)return"";const c=x.cur||"";const sym={RMB:"¥",CNY:"¥",GBP:"£",USD:"$",EUR:"€"}[c];return(sym||c+" ")+Math.round(t).toLocaleString()}
function refParts(x){const ctn=Number(x.ctn)||(x.lines||[]).reduce((a,l)=>a+(+l.ctn||0),0);return{num:refNum(x),folder:refFolder(x),goods:refGoods(x),ctn:ctn?ctn+" ctn":"",money:refMoney(x)}}
function refLine(x){if(!x)return"";const p=refParts(x);return[p.num,p.folder?"F"+p.folder:"",p.goods,p.ctn,p.money].filter(Boolean).join(" · ")}
function refSub(x){if(!x)return"";return[pname(x.party),x.yourRef||x.piNo||""].filter(Boolean).join(" · ")}
function refShort(x){if(!x)return"";const p=refParts(x);return[p.num,p.folder?"F"+p.folder:"",p.goods].filter(Boolean).join(" · ")}
function refTitle(x){return`${refLine(x)}\n${refSub(x)}\n(record ${x.no}${x.date?" · "+fmtD(x.date):""})`}
/* the centre the rest of the tool already calls */
label=(function(orig){return function(col,x){if(col==="purchases"&&x&&rfIs(x.no))return`${refLine(x)} — ${refSub(x)}`;return orig.apply(this,arguments)}})(label);
dbLabel=(function(orig){return function(col,x){if(col==="purchases"&&x&&rfIs(x.no))return`${refLine(x)} — ${refSub(x)}`;return orig.apply(this,arguments)}})(dbLabel);
/* the field */
try{const L0=FORM_DEFAULTS.purchase;if(L0&&!L0.some(f=>f.k==="refName")){const i=L0.findIndex(f=>f.k==="folderNo");L0.splice(i>=0?i+1:3,0,{k:"refName",l:"My reference (how you call this order)",t:"text",hint:"Leave empty and MY TOOL names it from the goods, e.g. “300 Plunger”. Whatever you type here shows in every list and dropdown."})}}catch(e){console.warn("refline form",e)}
/* ---------- the pass: every option and every written key gets the face ---------- */
function rfChip(x){const s=document.createElement("span");s.className="rf";s.dataset.rf=x.no;s.title=refTitle(x);const h=document.createElement("i");h.hidden=true;h.textContent=x.no;s.appendChild(h);s.appendChild(document.createTextNode(refNum(x)));return s}
const RF_SKIP=new Set(["SCRIPT","STYLE","TEXTAREA","INPUT","SELECT","OPTION","CODE","PRE","TITLE","NOSCRIPT"]);
function rfText(node){const t=node.nodeValue;if(!t||t.length<10||t.indexOf("PO-")<0)return;const par=node.parentNode;if(!par||RF_SKIP.has(par.nodeName)||par.isContentEditable||(par.closest&&par.closest(".rf,[data-raw],#mt_gate")))return;RF_KEY.lastIndex=0;let m,last=0,frag=null;
 while((m=RF_KEY.exec(t))){const x=docOf("purchases",m[0]);if(!x)continue;frag=frag||document.createDocumentFragment();if(m.index>last)frag.appendChild(document.createTextNode(t.slice(last,m.index)));frag.appendChild(rfChip(x));last=m.index+m[0].length}
 if(!frag)return;if(last<t.length)frag.appendChild(document.createTextNode(t.slice(last)));par.replaceChild(frag,node)}
function rfOption(o){const v=o.value;if(!rfIs(v)||o.dataset.rfDone===v+"|"+o.dataset.rfV)return;const x=docOf("purchases",v);if(!x)return;const raw=o.dataset.rfRaw||(o.dataset.rfRaw=o.textContent);const keep=(raw.match(/^\s*((?:●\s)?(?:\d{1,3}%\s·\s)?(?:↳\s)?)/)||["",""])[1];const seg=raw.split(" · ").pop().trim();const tail=/^(owes|owed|paid|part|partly|unpaid|not paid|deposit|balance|overpaid|no payment)/i.test(seg)?" · "+seg:"";const want=`${keep}${refLine(x)} — ${refSub(x)}${tail}`;if(o.textContent!==want)o.textContent=want;o.dataset.rfDone=v+"|"+o.dataset.rfV}
function rfRow(el){/* list rows: the number, and under it folder + name */if(el.dataset.rfRow==="1")return;const x=docOf("purchases",el.dataset.id);if(!x)return;const ref=el.querySelector(":scope > .ref");if(!ref)return;el.dataset.rfRow="1";let sm=ref.querySelector("small");if(!sm){sm=document.createElement("small");ref.appendChild(sm)}const p=refParts(x);const old=sm.textContent.trim();sm.textContent=[p.folder?"F"+p.folder:"",p.goods].filter(Boolean).join(" · ")||old;sm.title=old}
function rfWalk(root){if(!root)return;if(root.nodeType===3){rfText(root);return}if(root.nodeType!==1||RF_SKIP.has(root.nodeName)&&root.nodeName!=="SELECT"&&root.nodeName!=="OPTION")return;if(root.nodeName==="OPTION"){rfOption(root);return}
 if(root.nodeName==="SELECT"){for(const o of root.options)rfOption(o);return}
 root.querySelectorAll&&root.querySelectorAll("option").forEach(rfOption);
 const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.nodeValue&&n.nodeValue.indexOf("PO-")>=0?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP});const list=[];let n;while((n=tw.nextNode()))list.push(n);list.forEach(rfText);
 root.querySelectorAll&&root.querySelectorAll('.row[data-open="purchases"][data-id]').forEach(rfRow);if(root.matches&&root.matches('.row[data-open="purchases"][data-id]'))rfRow(root)}
let rfBusy=false;
const rfObs=new MutationObserver(muts=>{if(rfBusy)return;rfBusy=true;try{for(const m of muts){if(m.type==="characterData")rfWalk(m.target);else m.addedNodes.forEach(rfWalk)}}catch(e){console.warn("refline",e)}rfBusy=false});
(function(){const start=()=>{try{rfObs.observe(document.body,{childList:true,subtree:true,characterData:true});rfWalk(document.body)}catch(_){}};if(document.body)start();else document.addEventListener("DOMContentLoaded",start)})();
/* when an order's reference, folder number or totals change, its face is refreshed wherever it is on screen */
function rfRefresh(){try{document.querySelectorAll(".rf[data-rf]").forEach(s=>{const x=docOf("purchases",s.dataset.rf);if(!x)return;const want=refNum(x);if(s.lastChild&&s.lastChild.nodeValue!==want)s.lastChild.nodeValue=want;s.title=refTitle(x)});document.querySelectorAll("option").forEach(o=>{if(rfIs(o.value)){delete o.dataset.rfDone;rfOption(o)}});document.querySelectorAll('.row[data-open="purchases"][data-rf-row]').forEach(r=>{delete r.dataset.rfRow;rfRow(r)})}catch(_){}}
updateDoc=(function(orig){return async function(col){const r=await orig.apply(this,arguments);if(col==="purchases")setTimeout(rfRefresh,50);return r}})(updateDoc);
/* search: the short number finds its order first; the owner's reference counts like the goods */
searchText=(function(orig){return function(col,x){const t=orig.apply(this,arguments);if(col!=="purchases"||!x||!rfIs(x.no))return t;return t+" | "+refNum(x)+" #"+refNum(x)+" | "+refLine(x)}})(searchText);
searchAll=(function(orig){return function(q){let out=orig.apply(this,arguments);try{const nq=norm(q||"");if(nq.length>=3&&!/^\d+$/.test(nq)){/* the name YOU gave an order wins over everything that only mentions the same words */const mine=out.filter(o=>o.col==="purchases"&&o.x.refName&&norm(o.x.refName).includes(nq));if(mine.length)out=mine.map(o=>({...o,sc:o.sc+60})).concat(out.filter(o=>!mine.includes(o)))}const n=String(q||"").trim().replace(/^#/,"");if(/^\d{1,4}$/.test(n)){const i=out.findIndex(o=>o.col==="purchases"&&+refNum(o.x)===+n);if(i>0){const[o]=out.splice(i,1);out.unshift({...o,sc:o.sc+80})}else if(i<0){const x=live(D.purchases||[]).find(p=>+refNum(p)===+n);if(x)out.unshift({col:"purchases",x,sc:99,ref:x.no,extra:refLine(x),close:false})}}}catch(_){}return out}})(searchAll);
/* a link pasted into "Folder no." is a document, not a number: Fix it moves it and asks for the number */
fxFind=(function(orig){return function(){const out=orig.apply(this,arguments);try{live(D.purchases||[]).filter(p=>/^https?:/i.test(String(p.folderNo||""))).forEach(p=>out.push({id:"folderlink:"+p.no,sev:2,col:"purchases",rec:p.no,title:`${p.no}: “Folder no.” holds a link, not a number`,why:`${refLine(p)}. The field is for the number you give the folder (like 110) — with it, files named “110 …” are matched to this order at once. The link is kept: it goes to the order's documents as “Drive folder”.`,steps:[{label:"Move the link to the order's documents",act:"folderlink"},{label:"Open the order to type the number",act:"open"}]}))}catch(_){}return out.sort((a,b)=>a.sev-b.sev)}})(fxFind);
fxRun=(function(orig){return async function(x,s){if(s.act==="folderlink"){const p=docOf("purchases",x.rec);const url=String(p.folderNo||"");const links=(p.links||[]).slice();if(!links.some(l=>l.url===url))links.push({label:"Drive folder",url,kind:"other",from:"document check",by:uid||"",at:nowIso()});await updateDoc("purchases",x.rec,{links,folderNo:""},`Folder link of ${x.rec} moved to its documents`);try{logEv("fix","purchases",x.rec,"Fix it: the Drive link in “Folder no.” was moved to the order's documents")}catch(_){}return"Moved. Now type the folder number on the order (Folder no.)"}return orig.apply(this,arguments)}})(fxRun);
(function(){try{const st=document.createElement("style");st.textContent=`.rf{font-variant-numeric:tabular-nums;font-weight:650;letter-spacing:.01em;white-space:nowrap}.row .ref .rf{font-size:1.06em}`;document.head.appendChild(st)}catch(_){}})();
