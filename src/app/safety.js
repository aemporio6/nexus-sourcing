/* ---------- Nothing stops silently (4 Dec 2026) ----------
   The phone Connect failed after "Yes, connect" without a word: the work behind a button threw an error that nobody caught, so
   nothing happened and nothing was said. This net catches ANY such error, in every module, old and new: a bar at the bottom says
   that the step stopped, in which part and with what message, and that nothing more was done. It is also written to the Activity
   log (kind "error"), so it can be looked at later. The same message is shown once per minute at most. */
/* create: no entry of its own — it watches every button */
const SF={seen:{},shown:0};
function sfShow(msg,where){try{if(!S||!S.ready)return;const k=String(msg).slice(0,140);const now=Date.now();if(SF.seen[k]&&now-SF.seen[k]<60000)return;SF.seen[k]=now;
 let b=document.getElementById("sfbar");if(!b){b=document.createElement("div");b.id="sfbar";b.setAttribute("role","alert");document.body.appendChild(b)}
 b.innerHTML=`<div><b>That step stopped — nothing more was done.</b><div class="sfm">${esc(k)}${where?` <span class="sfw">(${esc(where)})</span>`:""}</div><div class="sfh">Try it once more. If it stops again, tell support this line — it is also in the Activity log.</div></div><button type="button" class="btn sm" data-sf="close">Close</button>`;b.hidden=false;SF.shown++;
 try{if(typeof logEv==="function"&&!SF.logging){SF.logging=true;Promise.resolve(logEv("error","setup","error",`Stopped: ${k}${where?" ("+where+")":""}`)).catch(()=>{}).finally(()=>{SF.logging=false})}}catch(_){SF.logging=false}}catch(_){}}
function sfWhere(stack){try{const m=/\bat\s+(?:async\s+)?([A-Za-z_$][\w$]*)/.exec(String(stack||""));return m?m[1]:""}catch(_){return""}}
function sfBenign(m){return/ResizeObserver|AbortError|The user aborted|Script error\.?$|cancelled|canceled|Sign-in (was cancelled|window closed)|Load failed|NetworkError when attempting|Failed to fetch/i.test(String(m||""))}
window.addEventListener("unhandledrejection",e=>{try{const r=e.reason;const m=r&&r.message||String(r||"");if(sfBenign(m))return;sfShow(m,sfWhere(r&&r.stack))}catch(_){}});
window.addEventListener("error",e=>{try{const m=e&&(e.message||(e.error&&e.error.message))||"";if(!m||sfBenign(m))return;if(e.filename&&!/index\.html|\/$|mytool/i.test(e.filename))return;sfShow(m,sfWhere(e.error&&e.error.stack))}catch(_){}});
document.addEventListener("click",e=>{if(e.target.closest?.('[data-sf="close"]')){const b=document.getElementById("sfbar");if(b)b.hidden=true}});
(function(){try{const st=document.createElement("style");st.textContent=`#sfbar{position:fixed;left:12px;right:12px;bottom:12px;z-index:90;display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;background:var(--panel);color:var(--fg);border:2px solid var(--bad,#b3261e);box-shadow:0 8px 30px rgba(0,0,0,.18);max-width:760px;margin:0 auto}#sfbar>div{flex:1;min-width:0}#sfbar .sfm{font-family:ui-monospace,monospace;font-size:13px;margin:4px 0;word-break:break-word}#sfbar .sfw{color:var(--muted)}#sfbar .sfh{color:var(--muted);font-size:13px}#sfbar[hidden]{display:none}@media(max-width:760px){#sfbar{bottom:76px}}`;document.head.appendChild(st)}catch(_){}})();
