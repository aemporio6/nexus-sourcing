/* ---------- MY TOOL learns from what you already did (owner, 3 Dec 2026) ----------
   Not three examples (brand, bank, email) but EVERY choice field of EVERY form, from one place:
   when a new form is opened — or you pick the supplier / company / category on it — each empty choice is filled with what
   you chose the last times in the same situation, and says so under the field ("as the last 4 times for Joyce Wen").
   - "Situation" = the most specific thing already on the form: supplier / forwarder → company → category → brand → kind …
   - Nothing is stored for this: it is read from the records themselves, so it is always in step, it already knows your whole
     history, every person gets the same answer, and a field added to a form later is learned without anything being built.
   - It never overwrites what you typed or chose yourself, never touches an existing record you open to edit, and one click on
     the note puts the field back to empty. Change your habit and the next form follows — the newest choices win. */
/* create: no entry of its own — it works inside every form of Create */
const LR_CTX=["party","po","account","company","category","brand","type","kind","mode"];
const LR_TYPES=new Set(["list","company","bank","person","email","loc","opts","bool","party"]);
const LR_NUM=/(Pct|pct|Days|days)$/;
const LR_SKIP=/^(party|po|status|refType|direction|isNew|vatIncluded|result|rateBasis)$/;   /* identity and state, never a habit */
function lrFields(form){return fields(form).filter(f=>!LR_SKIP.test(f.k)&&(LR_TYPES.has(f.t)||(f.t==="num"||f.t==="int")&&LR_NUM.test(f.k)||f.t==="text"&&/^(incoterm|terms|unit|material)$/.test(f.k)))}
function lrSame(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null)}
/* → {v, n, by, ctx} : value, how many times in a row (newest first), which situation */
function lrSuggest(form,k,cur){const col=FORM_COL[form];if(!col||!Array.isArray(D[col]))return null;for(const c of LR_CTX){if(c===k)continue;const cv=cur[c];if(cv==null||cv===""||Array.isArray(cv))continue;
  const rows=live(D[col]).filter(x=>x[c]===cv&&x[k]!=null&&x[k]!==""&&!(Array.isArray(x[k])&&!x[k].length)&&(!cur.__id||(x.no||x.sku||x.code||x.id)!==cur.__id)).sort((a,b)=>String(b.date||b.dispatch||b.createdAt||b.updatedAt||"").localeCompare(String(a.date||a.dispatch||a.createdAt||a.updatedAt||""))).slice(0,12);
  if(!rows.length)continue;const v=rows[0][k];let n=0;for(const r of rows){if(lrSame(r[k],v))n++;else break}  return{v,n,ctx:c,cv,of:rows.length}}return null}
function lrCtxName(c,cv){try{return c==="party"?pname(cv):c==="account"||c==="company"?cname(cv):c==="po"?refShort(docOf("purchases",cv)):c==="category"?(L("category",cv)||cv):c==="brand"?(L("brand",cv)||cv):c==="mode"?(L("mode",cv)||cv):String(cv)}catch(_){return String(cv)}}
function lrNote(k,s){const w=document.getElementById("fw_"+k);if(!w)return;w.querySelector(".lrn")?.remove();if(!s)return;const d=document.createElement("button");d.type="button";d.className="lrn";d.dataset.lrn=k;d.title="Filled from your earlier choices — click to clear it";d.textContent=`↺ as ${s.n>1?"the last "+s.n+" times":"last time"} for ${lrCtxName(s.ctx,s.cv)} · clear`;w.appendChild(d)}
function lrCur(form){const cur={};try{fields(form).forEach(f=>{if(f.t==="rows")return;const el=document.getElementById("f_"+f.k);if(el)cur[f.k]=val(f.k)})}catch(_){}return cur}
function lrApply(why){const dr=S.drawer;if(!dr||!dr.form||dr.id||dr.quiet||!FORM_COL[dr.form])return 0;dr.learned=dr.learned||{};const cur=lrCur(dr.form);let n=0;
 for(const f of lrFields(dr.form)){const k=f.k;const el=document.getElementById("f_"+k);if(!el||el.disabled)continue;const now=cur[k];const mine=dr.learned[k];const userSet=dr.touched&&dr.touched[k]&&!(mine&&lrSame(mine.v,now));if(userSet)continue;
  const s=lrSuggest(dr.form,k,cur);if(!s){continue}const empty=now==null||now===""||(Array.isArray(now)&&!now.length);const wasMine=mine&&lrSame(mine.v,now);
  if(!empty&&!wasMine){if(lrSame(now,s.v)){lrNote(k,s);continue}if(s.n<2)continue}   /* a general default the form set gives way only to a real habit (the same choice at least twice running) */
  if(lrSame(now,s.v)){lrNote(k,s);continue}try{setv(k,s.v,true);if(!lrSame(val(k),s.v))continue;dr.learned[k]=s;cur[k]=s.v;lrNote(k,s);n++}catch(_){}}
 return n}
openForm=(function(orig){return function(form,ctx){const r=orig.apply(this,arguments);try{if(S.drawer&&!S.drawer.id&&FORM_COL[form])setTimeout(()=>{try{lrApply("open")}catch(e){console.warn("learn",e)}},120)}catch(_){}return r}})(openForm);
document.addEventListener("change",e=>{const t=e.target;if(!S.drawer||S.drawer.id||!t||!t.id||!/^f_/.test(t.id))return;const k=t.id.slice(2);if(S.drawer.learned&&S.drawer.learned[k]&&!lrSame(S.drawer.learned[k].v,val(k))){delete S.drawer.learned[k];lrNote(k,null)}if(LR_CTX.includes(k))setTimeout(()=>{try{lrApply("change")}catch(_){}},60)});
document.addEventListener("click",e=>{const b=e.target.closest?.("[data-lrn]");if(!b||!S.drawer)return;e.preventDefault();const k=b.dataset.lrn;try{setv(k,"");S.drawer.touched[k]=true;delete (S.drawer.learned||{})[k];b.remove()}catch(_){}},true);
(function(){try{const st=document.createElement("style");st.textContent=`.lrn{display:block;margin-top:3px;background:none;border:0;padding:0;font:inherit;font-size:12px;color:var(--muted);cursor:pointer;text-align:left}.lrn:hover{color:var(--accent-strong,var(--accent));text-decoration:underline}`;document.head.appendChild(st)}catch(_){}})();
