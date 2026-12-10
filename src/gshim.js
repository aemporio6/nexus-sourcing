/* MY TOOL — runtime: Google sign-in + data in the owner's Google Drive (aemporio6), with an on-device cache.
   Provides window.claude.use("db"|"user"|"assets"|"downloads") with the same API the app modules expect.
   Demo mode (?demo): no Google, data only in this browser (used for tests and trying things safely). */
(function(){
"use strict";
const CFG = {
  clientId: "605045779540-pjncsnms1af0s9al9k0de2om67fg0hce.apps.googleusercontent.com",
  scopes: "openid email profile https://www.googleapis.com/auth/drive",
  scopeBasic: "openid email profile",   // the team signs in with name + email only (owner, 21 Nov 2026) — Drive is asked for only by Owners or when a person uses a Drive feature
  admins: ["aemporio6@gmail.com", "vartleaves.data@gmail.com"], // the Owner accounts — can never be locked out (owner, 20 Nov 2026)
  dataOwner: "aemporio6@gmail.com",           // the account whose Drive holds the data
  folderName: "MY TOOL – DATA",
  fileName: "MYTOOL-DATA.json",
  filesFolder: "MY TOOL – FILES",
  pollMs: 45000,
  gateway: "https://script.google.com/macros/s/AKfycbz-u5DF_FLlebBVGM0Wb1rsWPsFMEhit3c5DsxGtc9SIIu9jgX5smzux02x0fEx_Cui/exec",   // company account vartleaves.data since 20 Nov 2026 (before: aemporio6, …AKfycby2Gxcqs4…, now a frozen backup that points here)
  //   // Apps Script data gateway URL (tools/gateway.gs). Empty = direct Drive. Admins can set one per device with MYTOOL.setGateway(url)
};
window.MYTOOL_CFG = CFG;
const DEMO = /[?&]demo\b/.test(location.search) || location.protocol === "file:";
const API = "https://www.googleapis.com";
/* ---------------- data gateway (roles enforced at the data boundary; tools/gateway.gs) ---------------- */
let GW = "", gwFallback = ""; try{ const g = localStorage.getItem("mt_gw"); GW = g === "off" ? "" : (g || CFG.gateway || ""); }catch(_){ GW = CFG.gateway || ""; }   /* "off" = this device uses Drive directly */
/* workspace (17 Nov 2026): "" = the company data (Vartleaves, through the gateway) · "own" = this person's own Drive, their own data, they are its Owner */
let WS = (() => { try{ return localStorage.getItem("mt_ws") === "own" ? "own" : ""; }catch(_){ return ""; } })();
if(WS === "own") GW = "";
function pickWorkspace(ws){ WS = ws === "own" ? "own" : ""; try{ if(WS) localStorage.setItem("mt_ws", "own"); else localStorage.removeItem("mt_ws"); }catch(_){} let g = ""; try{ g = localStorage.getItem("mt_gw") || ""; }catch(_){} GW = WS === "own" || g === "off" ? "" : (g || CFG.gateway || ""); }
const viaGw = () => !DEMO && !!GW;
async function gw(op, extra){
  for(let attempt = 0; attempt < 2; attempt++){
    const t = await getToken();
    let r;
    try{ r = await fetch(GW, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ op, token: t, ...(extra || {}) }) }); }
    catch(e){ throw new Error("Gateway not reachable (" + e.message + ")"); }
    const j = await r.json().catch(() => ({ error: "gateway answered with something that is not JSON", status: 502 }));
    if(j.status === 401 && attempt === 0){ token = null; continue; }
    if(j.status === 410 && j.moved) followMove({ data: { setup: { main: { movedTo: j.moved } } } });
    try{ window.__gwv = j.gv || "0000-00-00"; }catch(_){}
    if(j.error){ const e = new Error(j.error); e.status = j.status || 500; throw e; }
    return j;
  }
  throw new Error("Signed out — sign in again");
}
/* the same call to ANOTHER gateway (moving the data to the company account talks to both) */
async function gwAt(url, op, extra){
  if(DEMO){ if(window.__DEMO_GW) return window.__DEMO_GW(op, extra || {}, url); throw new Error("not in the demo"); }
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(url || ""))) throw new Error("That is not an Apps Script web-app URL (…/macros/s/…/exec)");
  const t = await getToken(); let r;
  try{ r = await fetch(url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ op, token: t, ...(extra || {}) }) }); }
  catch(e){ throw new Error("That gateway is not reachable (" + e.message + ")"); }
  const j = await r.json().catch(() => ({ error: "it answered with something that is not JSON — is it deployed as a Web app, access: Anyone?", status: 502 }));
  if(j.error){ const e = new Error(j.error); e.status = j.status || 500; throw e; }
  return j;
}
/* owner, 20 Nov 2026: when the data has moved to another account, the old copy carries a pointer (setup.movedTo). Every device that
   reads it switches to the new gateway by itself; the old copy is never used again (not even by an Owner in direct-Drive mode). */
function followMove(j){
  const m = j && j.data && j.data.setup && (j.data.setup.main || j.data.setup), mv = m && m.movedTo;
  if(!mv || !mv.gateway || mv.gateway === GW || DEMO) return;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(mv.gateway)) return;
  let n = 0; try{ n = +sessionStorage.getItem("mt_mvtry") || 0; }catch(_){}
  if(n >= 2){ const e = new Error("The data now lives in the company account (" + (mv.account || "new account") + ") and its gateway cannot be reached right now — try again in a few minutes. The old copy is not used any more."); e.moved = true; throw e; }
  try{ sessionStorage.setItem("mt_mvtry", String(n + 1)); localStorage.setItem("mt_gw", mv.gateway); }catch(_){}
  try{ gate('<p><b>The data has moved to the company account' + (mv.account ? ' (' + esc(mv.account) + ')' : '') + '.</b></p><p>MY TOOL is switching to it…</p>'); }catch(_){}
  setTimeout(() => location.reload(), 900);
  const e = new Error("The data has moved — switching to the company account"); e.moved = true; throw e;
}
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const nowIso = () => new Date().toISOString();
const lc = s => String(s || "").trim().toLowerCase();

/* ---------------- on-device cache (IndexedDB) ---------------- */
const DBN = "mytool", ST = "kv";
let _idb = null;
function idb(){ if(_idb) return _idb; _idb = new Promise((res, rej) => { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); return _idb; }
async function kvGet(k){ try{ const d = await idb(); return await new Promise(res => { const t = d.transaction(ST).objectStore(ST).get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(undefined); }); }catch(_){ return undefined; } }
async function kvSet(k, v){ try{ const d = await idb(); return await new Promise(res => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }catch(_){ return false; } }
async function kvDel(k){ try{ const d = await idb(); return await new Promise(res => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).delete(k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }catch(_){ return false; } }

/* ---------------- state ---------------- */
let me = null;            // {email, name, picture}
let token = null, tokenExp = 0, tokenClient = null;
let store = null;         // {col:{id:doc}}
let tomb = {};            // {"col/id": iso} deletions not yet seen by everyone
let dirty = {};           // {"col/id": true} local changes not yet in Drive
let shadow = {};          // last version of the data known to be in Drive (the common base for 3-way merges)
let revs = {};            // {"col/id": {r, h:[older revs]}} revision of every document (kept in the Drive file)
let sent = {};            // {"col/id": {r, at, del}} what this device wrote recently — to spot a write that someone else's save rolled back
let conflicts = [];       // same field changed by two people at once / renumbered records — shown in Alerts until dismissed
let metaDirty = false;
let lastPacked = null, retryN = 0;
let retryT = null, polling = false;
let remote = { fileId: null, folderId: null, filesFolderId: null, version: null, owner: null };
let readyRes; const ready = new Promise(r => readyRes = r);
const subs = {};
let pushT = null, pushing = false, pushAgain = false, pollT = null;
const cacheKey = () => "db:" + (DEMO ? "demo" : lc(me && me.email)) + (WS === "own" ? ":own" : "");

/* ---------------- small UI helpers (login / status) ---------------- */
const LOGO = '<div style="filter:drop-shadow(0 8px 20px rgba(35,54,72,.14))">' + (window.MT_LOGO_FULL ? window.MT_LOGO_FULL(180) : '<img src="assets/logo.svg" alt="MY TOOL" width="150" height="150">') + '</div>';
function gate(html){
  let g = document.getElementById("mt_gate");
  if(!g){ g = document.createElement("div"); g.id = "mt_gate"; document.body.appendChild(g); }
  g.innerHTML = '<div class="mt_card">' + LOGO + html + '<p class="mt_small" style="margin-top:18px;opacity:.7">Your data stays in your own Google Drive.</p></div>';
  g.hidden = false;
  return g;
}
function ungate(){ const g = document.getElementById("mt_gate"); if(g) g.hidden = true; }
let lastSt = { t: "", k: "ok" };
/* one place for the sync state the person sees: Synced · Syncing… · Saved on this device (waiting) · Conflict · Failed */
let lastOkAt = 0;
function status(t, kind){
  let open = 0; try{ open = conflicts.filter(x => !x.done).length; }catch(_){}
  if(open && kind !== "bad") t += " · " + open + " conflict" + (open > 1 ? "s" : "") + " to check";
  lastSt = { t, k: open && kind === "ok" ? "warn" : (kind || "ok") }; if((kind || "ok") === "ok" && /^Synced/.test(String(t))) lastOkAt = Date.now();
  const f = document.getElementById("mt_sync"); if(!f) return;
  f.textContent = t; f.dataset.kind = lastSt.k; f.title = t;
}
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }

/* ---------------- Google sign-in ---------------- */
function loadGis(){
  return new Promise((res, rej) => {
    if(window.google && google.accounts && google.accounts.oauth2) return res();
    const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.defer = true;
    s.onload = () => res(); s.onerror = () => rej(new Error("Google sign-in could not load. Check the internet connection."));
    document.head.appendChild(s);
  });
}
/* which permission this device asks Google for: Drive only for Owners, for "my own Drive", or after a Drive feature was used */
let scopeFull = false, wantFull = false;
const ownerDevice = () => { try{ return localStorage.getItem("mt_owner") === "1"; }catch(_){ return false; } };
function requestToken(prompt, full){
  if(full === undefined) full = wantFull || WS === "own";
  return new Promise((res, rej) => {
    tokenClient.callback = r => {
      if(r && r.access_token){ token = r.access_token; tokenExp = Date.now() + (Number(r.expires_in || 3500) - 120) * 1000; scopeFull = /auth\/drive(\s|$)/.test(String(r.scope || "")) || (full && !r.scope); if(scopeFull) wantFull = true; try{ sessionStorage.setItem("mt_tok", JSON.stringify({ token, tokenExp, full: scopeFull })); if(localStorage.getItem("mt_rem") && WS === "") localStorage.setItem("mt_ltok", JSON.stringify({ token, tokenExp, full: scopeFull })); }catch(_){} res(token); }
      else rej(new Error((r && (r.error_description || r.error)) || "Sign-in was cancelled"));
    };
    tokenClient.error_callback = e => rej(new Error((e && (e.message || e.type)) || "Sign-in window closed"));
    try{ tokenClient.requestAccessToken({ prompt: prompt == null ? "" : prompt, hint: localStorage.getItem("mt_hint") || undefined, scope: full ? CFG.scopes : CFG.scopeBasic }); }catch(e){ rej(e); }
  });
}
async function getToken(){
  if(token && Date.now() < tokenExp) return token;
  try{ await requestToken(""); return token; }
  catch(e){ status("Signed out — tap to sign in again", "bad"); throw e; }
}
async function gfetch(url, opt){
  opt = opt || {};
  if(!scopeFull && !DEMO && /googleapis\.com\/(upload\/)?drive\//.test(String(url))){ try{ await requestToken("", true); }catch(e){ throw new Error("This needs your permission to use Google Drive — tap again and choose Allow (" + (e.message || e) + ")"); } }
  for(let attempt = 0; attempt < 3; attempt++){
    const t = await getToken();
    const r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: "Bearer " + t } });
    if(r.status === 401){ token = null; continue; }
    if(r.status === 429 || r.status >= 500){ await new Promise(z => setTimeout(z, 800 * (attempt + 1))); continue; }
    return r;
  }
  throw new Error("Google did not answer — try again in a minute");
}
async function gjson(url, opt){ const r = await gfetch(url, opt); const j = await r.json().catch(() => ({})); if(!r.ok) throw new Error((j.error && j.error.message) || ("Google error " + r.status)); return j; }

async function signIn(){
  await loadGis();
  tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CFG.clientId, scope: CFG.scopes, callback: () => {} });
  /* owner, 18 Nov 2026: every time MY TOOL opens it asks WHICH data (company / own Drive) and Google asks WHICH account — never opens by itself */
  /* owner, 20 Nov 2026 (the way banking apps do it): a RELOAD in the same tab (new version, Chrome re-loading the page) within 12 hours
     of the full sign-in does not ask again — opening MY TOOL fresh (new tab / app closed) always asks which data and which account */
  let resumed = false;
  try{ const ss = JSON.parse(sessionStorage.getItem("mt_sess") || "null"), tk = JSON.parse(sessionStorage.getItem("mt_tok") || "null");
    if(ss && Date.now() - ss.at < 12 * 3600e3 && tk && tk.token && tk.tokenExp > Date.now() + 60000){ pickWorkspace(ss.ws); token = tk.token; tokenExp = tk.tokenExp; scopeFull = !!tk.full; wantFull = scopeFull; resumed = true; } }catch(_){}
  /* owner, 4 Dec 2026: "on MY device, MY account — do not ask again and again; a new device, a new account or someone else: ask".
     An Owner who signed in on this device is remembered here for 30 days: MY TOOL opens straight away while Google's pass is still
     valid (about an hour), and after that it is ONE tap "Continue as …" — no list of accounts, no question which data.
     Not for team members (they are asked every time, as before). "Use another account" forgets it. The PIN / fingerprint lock stays. */
  let rem = null; try{ rem = JSON.parse(localStorage.getItem("mt_rem") || "null"); }catch(_){}
  if(rem && (!rem.email || !CFG.admins.includes(rem.email) || Date.now() - (rem.at || 0) > 30 * 864e5 || !ownerDevice())){ rem = null; try{ localStorage.removeItem("mt_rem"); localStorage.removeItem("mt_ltok"); }catch(_){} }
  if(!resumed && rem && WS === ""){ try{ const lt = JSON.parse(localStorage.getItem("mt_ltok") || "null"); if(lt && lt.token && lt.tokenExp > Date.now() + 60000){ pickWorkspace(""); token = lt.token; tokenExp = lt.tokenExp; scopeFull = !!lt.full; wantFull = true; resumed = true; try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); sessionStorage.setItem("mt_tok", JSON.stringify({ token, tokenExp, full: scopeFull })); }catch(_){} } }catch(_){} }
  if(!resumed){ token = null; try{ sessionStorage.removeItem("mt_tok"); sessionStorage.removeItem("mt_sess"); }catch(_){} }
  if(!resumed) await new Promise((res) => {
    /* owner, 21 Nov 2026: "my own Drive" is only for the Owners. Everybody else gets one button, and Google is asked for name + email only. */
    if(!ownerDevice()){
      pickWorkspace(""); wantFull = false;
      const g1 = gate('<p><b>MY TOOL — Vartleaves</b></p><button type="button" class="mt_btn" id="mt_signin">Sign in with Google</button><p class="mt_small">Google asks which account to use. MY TOOL only receives your name and email address.</p><p class="mt_small" id="mt_err"></p>');
      g1.querySelector("#mt_signin").onclick = async () => { try{ await requestToken("select_account", false); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); }catch(_){} res(); }catch(e){ g1.querySelector("#mt_err").textContent = e.message;
          /* safety net: if the short sign-in ever fails on a device, the older (full) sign-in is one tap away */
          if(!g1.querySelector("#mt_signin_full")){ g1.querySelector("#mt_err").insertAdjacentHTML("afterend", '<button type="button" class="mt_btn ghost" id="mt_signin_full">Sign-in did not work? Try the older sign-in</button>');
            g1.querySelector("#mt_signin_full").onclick = async () => { try{ await requestToken("select_account", true); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); }catch(_){} res(); }catch(e2){ g1.querySelector("#mt_err").textContent = e2.message; } }; } } };
      return;
    }
    /* owner, 25 Nov 2026: MY TOOL always opens the COMPANY data (Vartleaves). Another data place is not offered here any more — an
       Owner switches it on for ONE device in Settings › Where the data lives; only such a device sees the second button, with a warning. */
    const own = WS === "own"; wantFull = true;
    if(rem && !own){
      const g0 = gate('<p><b>MY TOOL — Vartleaves</b></p><button type="button" class="mt_btn" id="mt_cont">Continue as ' + rem.email.replace(/[<>&"]/g, "") + '</button><p class="mt_small">Company data. This device remembers you — no list of accounts.</p><button type="button" class="mt_btn ghost" id="mt_other">Use another account</button><p class="mt_small" id="mt_err"></p>');
      g0.querySelector("#mt_cont").onclick = async () => { try{ pickWorkspace(""); await requestToken("", true); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); }catch(_){} res(); }catch(e){ g0.querySelector("#mt_err").textContent = e.message + " — tap “Use another account” to choose it from the list"; } };
      g0.querySelector("#mt_other").onclick = async () => { try{ localStorage.removeItem("mt_rem"); localStorage.removeItem("mt_ltok"); }catch(_){} try{ pickWorkspace(""); await requestToken("select_account", true); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); }catch(_){} res(); }catch(e){ g0.querySelector("#mt_err").textContent = e.message; } };
      return;
    }
    const g = gate(own
      ? '<p><b>⚠ This device is set to ANOTHER data place</b></p><p class="mt_small">Not the company data. What you enter there is NOT seen by the team and is not in the company backups.</p>' +
        '<button type="button" class="mt_btn" id="mt_signin">🏢 Back to the company data — Vartleaves</button>' +
        '<button type="button" class="mt_btn ghost" id="mt_signin_own">📁 Open the other data place (my own Drive)</button>' +
        '<p class="mt_small">Google then asks which account to use.</p><p class="mt_small" id="mt_err"></p>'
      : '<p><b>MY TOOL — Vartleaves</b></p><button type="button" class="mt_btn" id="mt_signin">🏢 Sign in — company data (Vartleaves)</button>' +
        '<p class="mt_small">Always the company data. Google asks which account to use.</p><p class="mt_small" id="mt_err"></p>');
    const go = async (ws) => { try{ pickWorkspace(ws); await requestToken("select_account", true); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: WS })); }catch(_){} res(); }catch(e){ g.querySelector("#mt_err").textContent = e.message; } };
    g.querySelector("#mt_signin").onclick = () => go("");
    { const o = g.querySelector("#mt_signin_own"); if(o) o.onclick = () => go("own"); }
  });
  const u = await gjson("https://www.googleapis.com/oauth2/v3/userinfo");
  me = { email: lc(u.email), name: u.name || u.email, picture: u.picture || "" };
  try{ localStorage.setItem("mt_hint", me.email); }catch(_){}
  try{ if(CFG.admins.includes(me.email) && WS === ""){ localStorage.setItem("mt_rem", JSON.stringify({ email: me.email, at: (rem && rem.email === me.email && rem.at) || Date.now() })); if(token) localStorage.setItem("mt_ltok", JSON.stringify({ token, tokenExp, full: scopeFull })); } else { localStorage.removeItem("mt_rem"); localStorage.removeItem("mt_ltok"); } }catch(_){}
  /* an Owner on a device that did not know it yet: remember it, and get the Drive permission once (Owners use Drive for backups, moving data, the Drive picker) */
  const isAdm = CFG.admins.includes(me.email);
  try{ if(isAdm) localStorage.setItem("mt_owner", "1"); else if(WS !== "own") localStorage.removeItem("mt_owner"); }catch(_){}
  if(isAdm && !scopeFull && !DEMO){
    await new Promise(res => { const g2 = gate('<p>Signed in as <b>' + esc(me.email) + '</b> — an <b>Owner</b> account.</p><p>Owners also use Google Drive (backups, moving the data, picking files). Allow it once on this device.</p><button type="button" class="mt_btn" id="mt_full">Continue as Owner</button><p class="mt_small" id="mt_err"></p>');
      g2.querySelector("#mt_full").onclick = async () => { try{ await requestToken("", true); res(); }catch(e){ g2.querySelector("#mt_err").textContent = e.message; } }; });
  }
}
async function signOut(){
  try{ if(token && google && google.accounts) google.accounts.oauth2.revoke(token, () => {}); }catch(_){}
  try{ sessionStorage.removeItem("mt_tok"); sessionStorage.removeItem("mt_sess"); localStorage.removeItem("mt_hint"); localStorage.removeItem("mt_rem"); localStorage.removeItem("mt_ltok"); }catch(_){}
  /* a shared computer must not keep the business data after sign-out: the on-device cache goes too (only when nothing is unsaved) */
  try{ if(!Object.keys(dirty).length){ await kvDel(cacheKey()); for(const y of Object.keys(archMeta)) await kvDel("arch:" + y); } }catch(_){}
  location.reload();
}

/* ---------------- Drive data file ---------------- */
async function findOrCreateFolder(name, parent, create){
  const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and name='" + name.replace(/'/g, "\\'") + "'" + (parent ? " and '" + parent + "' in parents" : "");
  const j = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent(q) + "&fields=files(id,name,owners(emailAddress))&pageSize=10");
  const own = (j.files || []).find(f => (f.owners || []).some(o => lc(o.emailAddress) === CFG.dataOwner)) || (WS === "own" ? null : (j.files || [])[0]);
  if(own) return own.id;
  if(!create) return null;
  const f = await gjson(API + "/drive/v3/files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: parent ? [parent] : undefined }) });
  return f.id;
}
async function findDataFile(){
  if(viaGw()){
    let m;
    try{ m = await gw("meta"); }
    catch(e){ /* gateway down or mis-deployed: admins (who have Drive access anyway) carry on directly so nobody is stuck; others see the reason */
      if(CFG.admins.includes(me.email) && e.status !== 401 && e.status !== 403){ GW = ""; gwFallback = e.message; console.warn("gateway fallback:", e.message); }
      else throw new Error("Gateway: " + e.message);
    }
    if(GW){ if(!m.exists) return null; remote.gw = true; return { id: "gateway", version: m.version, parents: ["gateway"], role: m.role }; }
  }
  const q = "name='" + CFG.fileName + "' and trashed=false";
  const j = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent(q) + "&fields=files(id,version,modifiedTime,owners(emailAddress),parents)&pageSize=20&orderBy=modifiedTime desc");
  const files = j.files || [];
  return files.find(f => (f.owners || []).some(o => lc(o.emailAddress) === CFG.dataOwner)) || null;
}
function checkFile(j){
  if(j && typeof j === "object" && j.schema && j.schema > SCHEMA){ status("The data file was saved by a newer MY TOOL — reload the app", "bad"); throw new Error("newer data schema " + j.schema); }
  if(j && typeof j !== "object" || Array.isArray(j)) throw new Error("data file is not readable");
  return j;
}
async function readRemote(){
  if(viaGw()){ const m = await gw("read"); remote.version = m.version; followMove(m.file); try{ sessionStorage.removeItem("mt_mvtry"); }catch(_){} return checkFile(m.file); }
  const r = await gfetch(API + "/drive/v3/files/" + remote.fileId + "?alt=media");
  if(!r.ok) throw new Error("Could not read the data file (" + r.status + ")");
  const j = await r.json();
  followMove(j);
  return checkFile(j);
}
async function metaVersion(){
  if(viaGw()){ const m = await gw("meta"); return { version: m.version, lastModifyingUser: { emailAddress: m.savedBy, displayName: m.savedBy } }; }
  const j = await gjson(API + "/drive/v3/files/" + remote.fileId + "?fields=version,modifiedTime,lastModifyingUser(emailAddress,displayName)");
  return j;
}
const SCHEMA = 1;   /* data-file schema; raise only with a tested migration, older apps refuse newer files */
function packFile(){ return JSON.stringify({ format: "mytool-1", schema: SCHEMA, savedAt: nowIso(), savedBy: me ? me.email : "", data: store, tomb, revs, conflicts: conflicts.slice(-300) }); }
async function writeRemote(){
  let body = packFile(); lastPacked = body;
  if(viaGw()){
    /* compare-and-swap: a save from an old version comes back with the newer file → merge it in and save again (at most 3 rounds) */
    for(let round = 0; round < 3; round++){
      let m;
      try{ m = await gw("write", { base: remote.version, body }); }
      catch(e){ if(e.status === 403){ const err = new Error("Not allowed: " + e.message); err.noRetry = true; throw err; } throw e; }
      if(m.ok){ remote.version = m.version; return; }
      if(m.conflict){ mergeRemote(checkFile(m.file)); remote.version = m.version; const again = packFile(); lastPacked = again; if(again === body) return; body = again; continue; }
      throw new Error("Save failed");
    }
    throw new Error("The file keeps changing under us — will retry");
  }
  const r = await gfetch("https://www.googleapis.com/upload/drive/v3/files/" + remote.fileId + "?uploadType=media&fields=version", { method: "PATCH", headers: { "Content-Type": "application/json" }, body });
  const j = await r.json().catch(() => ({}));
  if(!r.ok) throw new Error((j.error && j.error.message) || ("Save failed " + r.status));
  remote.version = j.version;
}
async function createRemote(initial){
  remote.folderId = await findOrCreateFolder(CFG.folderName, null, true);
  const boundary = "mt" + Math.random().toString(36).slice(2);
  const meta = { name: CFG.fileName, mimeType: "application/json", parents: [remote.folderId], description: "MY TOOL data — do not edit by hand" };
  store = initial || {}; shadow = clone(store); revs = {};
  const body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + packFile() + "\r\n--" + boundary + "--";
  const j = await gjson("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body });
  remote.fileId = j.id; remote.version = j.version;
}

/* ---------------- merge (remote file + this device's changes) ----------------
   Per document, 3-way: base = the common version both sides started from, theirs = Drive now, mine = this device.
   - only I changed it → mine;  only they changed it → theirs;  both → merged field by field
     (objects go deeper; lists of records such as Setup users / companies are merged record by record by their id;
      a field changed by both differently → my value, and the clash is listed in Alerts so nobody's change is lost unseen)
   - two people created the same number (PO-26-0070) at the same moment → mine is renumbered; only MY records that point to it follow
   - Drive has no "save only if unchanged", so two saves can cross: every document this device wrote in the last hour is remembered
     (what it wrote + the base it wrote from). If a later save did not include it, it is merged back in, never silently dropped. */
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const newRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function bumpRev(k, extra){ const o = revs[k] || {}; revs[k] = { r: newRev(), h: [o.r || "0", ...(extra || []), ...(o.h || [])].filter(Boolean).slice(0, 16) }; }
let editSeq = 0;
let inflight = new Set();       // documents being written right now — an edit to one of them gets a fresh revision
let forceMine = new Set();      // restored copy / older-app cache: these win as they are
let shadowRevs = {};            // revisions of the shadow copy — to know whether Drive's copy grew from it
let held = {};                  // my edits to a record whose number was taken over by another record — waiting for it to reappear under its new number
const ident = d => d && d.createdAt ? d.createdAt + "|" + (d.createdBy || "") : null;   // who made a record, when: its identity, whatever its number
const QUIET = new Set(["updatedAt", "updatedBy", "createdAt", "createdBy", "refText", "folderName", "statusWhy", "landedAt", "_k", "fa"]); /* bookkeeping fields: later value kept, not reported */
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const rkey = x => isObj(x) ? (x.id != null ? "id:" + x.id : x.uid != null ? "uid:" + x.uid : x.email != null ? "em:" + x.email : x.code != null ? "code:" + x.code : x.no != null ? "no:" + x.no : null) : null;
function keyedArr(a){ if(!Array.isArray(a)) return null; const m = new Map(); for(const x of a){ const k = rkey(x); if(k == null || m.has(k)) return null; m.set(k, x); } return m; }
function mergeArr(s0, t0, m0, path, clash){
  const S0 = keyedArr(s0 || []), T0 = keyedArr(t0), M0 = keyedArr(m0);
  if(!S0 || !T0 || !M0) return undefined;                         // not a list of records → caller treats as one value
  const out = [];
  const keys = [...T0.keys()]; for(const k of M0.keys()) if(!T0.has(k)) keys.push(k);
  for(const k of keys){
    const s = S0.get(k), t = T0.get(k), m = M0.get(k);
    if(t === undefined){ if(s === undefined) out.push(clone(m)); else if(!eq(m, s)){ out.push(clone(m)); clash.push({ field: path.concat(k).join("."), theirs: undefined, mine: m }); } continue; } // they removed it
    if(m === undefined){ if(s === undefined || eq(t, s)) { if(s === undefined) out.push(clone(t)); continue; } out.push(clone(t)); continue; } // I removed it (theirs changed → keep theirs)
    if(eq(m, s) || eq(m, t)){ out.push(clone(t)); continue; }
    if(eq(t, s)){ out.push(clone(m)); continue; }
    out.push(merge3(s || {}, t, m, path.concat(k), clash));
  }
  return out;
}
function merge3(sh, th, mi, path, clash){
  const out = clone(th) || {};
  const keys = new Set([...Object.keys(sh || {}), ...Object.keys(mi || {}), ...Object.keys(th || {})]);
  for(const f of keys){
    const s0 = (sh || {})[f], t0 = (th || {})[f], m0 = (mi || {})[f];
    if(eq(m0, s0)) continue;                                      // I did not touch this field → keep theirs
    if(eq(t0, s0) || eq(t0, m0)){ if(m0 === undefined) delete out[f]; else out[f] = clone(m0); continue; }
    if(isObj(s0) && isObj(t0) && isObj(m0)){ out[f] = merge3(s0, t0, m0, path.concat(f), clash); continue; }
    if(Array.isArray(t0) && Array.isArray(m0)){ const a = mergeArr(s0, t0, m0, path.concat(f), clash); if(a !== undefined){ out[f] = a; continue; } }
    if(!(path.length === 0 && (QUIET.has(f) || /^fix\d{8}[a-z]?$/.test(f)))) clash.push({ field: path.concat(f).join("."), theirs: t0, mine: m0 });
    if(m0 === undefined) delete out[f]; else out[f] = clone(m0);
  }
  return out;
}
function noteConflict(o){ conflicts.push({ at: nowIso(), by: me ? me.email : "", ...o }); conflicts = conflicts.slice(-300); metaDirty = true; }
function mergeDoc(k, sh, th, mi, theirsBy){
  const clash = []; const out = merge3(sh, th, mi, [], clash);
  if(clash.length) noteConflict({ kind: "field", key: k, fields: clash.map(x => x.field), theirs: Object.fromEntries(clash.map(x => [x.field, x.theirs])), mine: Object.fromEntries(clash.map(x => [x.field, x.mine])), other: theirsBy || "" });
  return out;
}
const NUMBERED = /^(.*?)(\d{3,})$/;
const renumberable = (c, id) => c !== "setup" && /-\d{3,}$/.test(String(id));
function freeNumber(id, taken){
  const m = String(id).match(NUMBERED); if(!m) return null;
  let max = 0; for(const k of taken){ const mm = String(k).match(NUMBERED); if(mm && mm[1] === m[1]) max = Math.max(max, +mm[2]); }
  return m[1] + String(max + 1).padStart(m[2].length, "0");
}
/* did Drive's copy of document k include what this device wrote (sv.r)? */
function sawMine(k, sv, base, rrevs, rtomb){
  const [c, id] = k.split("/"); const has = !!(base[c] && base[c][id]); const rv = rrevs[k];
  if(rv && (rv.r === sv.r || (rv.h || []).includes(sv.r))) return true;
  if(!has && rtomb[k] && sv.del) return true;                     // still deleted
  /* deleted by someone: only counts as "after my write" if their deletion's revision grew from mine (clocks on devices can differ, so no time check) */
  return false;
}
function mergeRemote(rj){
  try{ return mergeRemote3(rj); }
  catch(e){                                                       // never let an unexpected case stop saving: fall back to "my unsent changes win", and say so
    console.error("merge fallback", e);
    const base = (rj && rj.data) || {}; const next = clone(base);
    for(const k of Object.keys(dirty)){ const [c, id] = k.split("/"); next[c] = next[c] || {}; const d = store[c] && store[c][id]; if(d) next[c][id] = clone(d); else delete next[c][id]; }
    noteConflict({ kind: "merge", key: "setup/main", note: "Two saves crossed in an unusual way — this device's changes were kept. Please check recent edits. (" + (e && e.message) + ")" });
    store = next; shadow = clone(base); shadowRevs = clone((rj && rj.revs) || {}); tomb = { ...((rj && rj.tomb) || {}), ...tomb };
  }
}
function mergeRemote3(rj){
  const base = (rj && rj.data) || {};
  const rtomb = (rj && rj.tomb) || {};
  const rrevs = (rj && rj.revs) || {};
  const theirsBy = (rj && rj.savedBy) || "";
  const mine = store || {};
  const T = Date.now();
  /* 1. what base to merge each of my documents against */
  const baseOf = {};                                              // k → base doc (undefined = I created it)
  for(const [k, sv] of Object.entries(sent)){
    if(T - sv.at > 3600e3){ delete sent[k]; continue; }
    if(sawMine(k, sv, base, rrevs, rtomb)) continue;           // kept for the hour: a slower device may still save over it
    /* a later save did not include my write → merge my write back in, against the base it was made from */
    baseOf[k] = { b: sv.base, br: sv.baseR };
    if(!dirty[k]) dirty[k] = ++editSeq;
  }
  for(const k of Object.keys(dirty)) if(!baseOf[k]){ const [c, id] = k.split("/"); baseOf[k] = { b: shadow[c] && shadow[c][id], br: shadowRevs[k] && shadowRevs[k].r }; }
  /* if Drive's copy of a document did NOT grow from my base (a save that crossed), my base is not a common ancestor:
     merge as a union (nothing either side has is dropped; same field different → clash, mine kept, reported) */
  for(const [k, o] of Object.entries(baseOf)){ const rv = rrevs[k]; if(o.b !== undefined && o.br && (!rv || (rv.r !== o.br && !(rv.h || []).includes(o.br)))){ o.orig = o.b; o.b = {}; } }
  const next = clone(base); const nrevs = clone(rrevs);
  const renamed = {};
  const relocated = new Set();                                   // keys that received another record's edits in this merge — must be saved
  const t = { ...rtomb };
  for(const k of Object.keys(dirty)){
    const [c, id] = k.split("/");
    const mi = mine[c] && mine[c][id];
    const sh = baseOf[k].b;
    const th = base[c] && base[c][id];
    next[c] = next[c] || {};
    const keepMine = () => { if(mi){ next[c][id] = clone(mi); delete t[k]; } else { delete next[c][id]; t[k] = tomb[k] || nowIso(); } bumpRev(k, [rrevs[k] && rrevs[k].r]); nrevs[k] = revs[k]; };
    const sh0 = baseOf[k].orig !== undefined ? baseOf[k].orig : sh;   // the real base (not the union stand-in) decides which record this is
    const shId = ident(sh0); const sameRecordStamps = sh0 !== undefined && !shId;   /* an old record that got its maker/time stamp on two devices at once is still one record */
    if(!forceMine.has(k) && !sameRecordStamps && mi && th && ident(mi) && ident(th) && ident(mi) !== ident(th) && (sh0 === undefined || shId === ident(mi) || shId === ident(th))){
      /* the number now belongs to a DIFFERENT record (two records were created with the same number) */
      const im = ident(mi); const k2id = Object.keys(next[c]).find(x => x !== id && ident(next[c][x]) === im);
      if(k2id){ const b2 = ident(sh0) === im && baseOf[k].orig === undefined ? sh : {}; next[c][k2id] = mergeDoc(c + "/" + k2id, b2, next[c][k2id], { ...mi, id: next[c][k2id].id, no: next[c][k2id].no }, theirsBy); dirty[c + "/" + k2id] = ++editSeq; relocated.add(c + "/" + k2id); bumpRev(c + "/" + k2id, [rrevs[c + "/" + k2id] && rrevs[c + "/" + k2id].r]); nrevs[c + "/" + k2id] = revs[c + "/" + k2id]; delete dirty[k]; delete held[k + "#" + im]; continue; }
      const hk = k + "#" + im;                                    // one held entry per record (several records can wait on one number)
      const mineToRenumber = mi.createdBy === (me && me.email) || (held[hk] && Date.now() - held[hk].since > 10 * 60000);
      if(renumberable(c, id) && mineToRenumber){
        const taken = [...Object.keys(next[c]), ...Object.keys(mine[c] || {}), ...Object.values(renamed).map(x => x.nid), ...Object.keys(rtomb).filter(x => x.startsWith(c + "/")).map(x => x.slice(c.length + 1))];
        const nid = freeNumber(id, taken); if(nid){ renamed[k] = { c, id, nid }; delete held[hk]; continue; }
      }
      if(renumberable(c, id)){ held[hk] = { doc: clone(mi), base: clone(ident(sh0) === ident(mi) && baseOf[k].orig === undefined ? sh : {}), since: (held[hk] && held[hk].since) || Date.now() }; delete dirty[k]; continue; }   // the maker's device will renumber it; my edit follows it there
    }
    if(forceMine.has(k) || eq(th, sh) || eq(th, mi)){ keepMine(); continue; }
    if(!mi){                                                      // I deleted it, someone else changed it → keep theirs
      if(th){ noteConflict({ kind: "delete", key: k, other: theirsBy, note: "Deleted on one device but changed by " + (theirsBy || "someone") + " at the same time — their version was kept" }); delete tomb[k]; delete t[k]; }
      delete dirty[k]; delete sent[k]; continue;
    }
    if(th === undefined){                                         // gone from Drive, I have it
      if(rtomb[k] && sh !== undefined) noteConflict({ kind: "undelete", key: k, other: theirsBy, note: "Someone deleted this while you were changing it — your version was kept" });
      keepMine(); continue;
    }
    if(sh === undefined){                                         // both created the same id (records without a maker/time stamp)
      if(renumberable(c, id) && !(ident(mi) && ident(mi) === ident(th))){
        const taken = [...Object.keys(next[c]), ...Object.keys(mine[c] || {}), ...Object.values(renamed).map(x => x.nid), ...Object.keys(rtomb).filter(x => x.startsWith(c + "/")).map(x => x.slice(c.length + 1))];
        const nid = freeNumber(id, taken);
        if(nid){ renamed[k] = { c, id, nid }; continue; }
      }
      next[c][id] = mergeDoc(k, {}, th, mi, theirsBy); bumpRev(k, [rrevs[k] && rrevs[k].r]); nrevs[k] = revs[k]; delete t[k]; continue;
    }
    next[c][id] = mergeDoc(k, sh, th, mi, theirsBy); bumpRev(k, [rrevs[k] && rrevs[k].r]); nrevs[k] = revs[k]; delete t[k];
  }
  /* renumber my new records that clashed with someone else's new record of the same number.
     Only MY records (and only the fields I changed) are rewritten to point to the new number. */
  const rn = Object.values(renamed);
  if(rn.length){
    const fix = o => { if(o === undefined || o === null || typeof o !== "object" && typeof o !== "string") return o; let s = JSON.stringify(o); for(const r of rn) s = s.split('"' + r.id + '"').join('"' + r.nid + '"'); return JSON.parse(s); };
    for(const r of rn){ const k = r.c + "/" + r.id; if(!(mine[r.c] && mine[r.c][r.id])) continue; const nd = fix(mine[r.c][r.id]); nd.id = r.nid; if(nd.no === r.id || nd.no === r.nid) nd.no = r.nid; next[r.c][r.nid] = nd; }
    for(const k2 of Object.keys(dirty)){
      if(renamed[k2]) continue; const [c2, id2] = k2.split("/"); const m2 = mine[c2] && mine[c2][id2]; const d2 = next[c2] && next[c2][id2]; if(!m2 || !d2) continue;
      const b2 = (baseOf[k2] && baseOf[k2].b) || {};
      for(const f of Object.keys(m2)) if(!eq(m2[f], b2[f])) d2[f] = fix(d2[f]);   // only fields I changed
    }
    for(const r of rn){
      const ok = r.c + "/" + r.id, nk = r.c + "/" + r.nid;
      if(relocated.has(ok)) dirty[ok] = ++editSeq; else delete dirty[ok]; delete sent[ok]; dirty[nk] = ++editSeq; revs[nk] = { r: newRev(), h: ["0"] }; nrevs[nk] = revs[nk]; delete t[nk];
      noteConflict({ kind: "renumber", key: nk, from: r.id, to: r.nid, other: theirsBy, note: (theirsBy || "Someone") + " saved " + r.id + " at the same moment — yours is now " + r.nid });
    }
  }
  /* held edits: apply them to their record wherever it now lives (found by who made it and when) */
  for(const [k, h] of Object.entries(held)){
    const [c, rest] = k.split("/"); const hid = rest.split("#")[0]; const im = ident(h.doc); next[c] = next[c] || {};
    const k2id = Object.keys(next[c]).find(x => ident(next[c][x]) === im);
    if(k2id){ const k2 = c + "/" + k2id; next[c][k2id] = mergeDoc(k2, h.base || {}, next[c][k2id], { ...h.doc, id: next[c][k2id].id, no: next[c][k2id].no }, theirsBy); dirty[k2] = ++editSeq; bumpRev(k2, [rrevs[k2] && rrevs[k2].r]); nrevs[k2] = revs[k2]; delete held[k]; continue; }
    if(Date.now() - h.since > 10 * 60000){                        // its maker never renumbered it → give it a new number here
      const nid = freeNumber(hid, [...Object.keys(next[c]), ...Object.keys(rtomb).filter(x => x.startsWith(c + "/")).map(x => x.slice(c.length + 1))]);
      if(nid){ next[c][nid] = { ...clone(h.doc), id: nid, no: nid }; const nk = c + "/" + nid; dirty[nk] = ++editSeq; revs[nk] = { r: newRev(), h: ["0"] }; nrevs[nk] = revs[nk]; delete held[k]; noteConflict({ kind: "renumber", key: nk, from: hid, to: nid, note: "Two records had the same number — this one is now " + nid }); }
    }
  }
  /* one record must live under one number: if the same record (same maker + time) ended up under two numbers, keep the later number */
  for(const [c, docs] of Object.entries(next)){
    if(c === "setup" || !docs) continue; const by = {};
    for(const id of Object.keys(docs)){ if(!renumberable(c, id)) continue; const im = ident(docs[id]); if(im) (by[im] = by[im] || []).push(id); }
    for(const ids of Object.values(by)){ if(ids.length < 2) continue; ids.sort(); const keep = ids[ids.length - 1];
      for(const o of ids.slice(0, -1)){ const kk = c + "/" + keep, ko = c + "/" + o; docs[keep] = mergeDoc(kk, {}, docs[keep], { ...docs[o], id: docs[keep].id, no: docs[keep].no }, theirsBy); delete docs[o]; t[ko] = nowIso(); bumpRev(ko, [rrevs[ko] && rrevs[ko].r]); nrevs[ko] = revs[ko]; delete dirty[c + "/" + o]; dirty[kk] = ++editSeq; bumpRev(kk, [rrevs[kk] && rrevs[kk].r]); nrevs[kk] = revs[kk]; } }
  }
  for(const key of Object.keys(t)){ if(dirty[key] && !(next[key.split("/")[0]] || {})[key.split("/")[1]]) continue; const [c, id] = key.split("/"); if(!dirty[key] && next[c]) delete next[c][id]; }
  for(const [c, docs] of Object.entries(next)) for(const id of Object.keys(docs || {})) delete t[c + "/" + id];   // a document that exists is never also marked deleted
  const cutoff = Date.now() - 30 * 864e5;           // keep deletion notes for 30 days
  for(const [k, v] of Object.entries(t)) if(Date.parse(v) < cutoff) delete t[k];
  /* conflicts list: union of theirs + mine (a "checked" mark on either side wins) */
  const seen = new Map(conflicts.map(x => [x.at + x.key + x.kind, x]));
  for(const x of (rj && rj.conflicts) || []){ const y = seen.get(x.at + x.key + x.kind); if(!y) conflicts.push(x); else if(x.done && !y.done) y.done = x.done; }
  conflicts.sort((a, b) => a.at < b.at ? -1 : 1); conflicts = conflicts.slice(-300);
  store = next; tomb = t; revs = nrevs; shadow = clone(base); shadowRevs = clone(rrevs); forceMine = new Set();
}
async function saveCache(){ await kvSet(cacheKey(), { store, tomb, dirty, shadow, revs, sent, conflicts, forceMine: [...forceMine], held, shadowRevs, version: remote.version, fileId: remote.fileId, at: nowIso() }); }

function schedulePush(){
  clearTimeout(pushT);
  saveCache();
  if(DEMO){ status("Saved on this device (demo)", "ok"); return; }
  status("Syncing…", "busy");
  pushT = setTimeout(push, 1200);
}
async function push(){
  if(DEMO) return false;
  if(pushing || polling){ pushAgain = true; return false; }
  if(!Object.keys(dirty).length && !metaDirty){ status("Synced", "ok"); return true; }
  if(!navigator.onLine){ status("Saved on this device — waiting for internet", "warn"); return false; }
  pushing = true; clearTimeout(retryT); let ok = false;
  try{
    const m = await metaVersion();
    if(String(m.version) !== String(remote.version)){
      const rj = await readRemote(); mergeRemote(rj); remote.version = m.version; await saveCache(); notifyAll();
    }
    const wrote = { ...dirty }; metaDirty = false;
    const before = shadow, beforeRevs = shadowRevs;               // the base each written document was made from
    inflight = new Set(Object.keys(wrote));
    try{ await writeRemote(); } finally { inflight = new Set(); }
    const packed = JSON.parse(lastPacked);
    shadow = packed.data; shadowRevs = packed.revs || {};        // exactly what is in Drive now
    for(const [k, v] of Object.entries(wrote)){
      const [c, id] = k.split("/");
      const prev = sent[k] && Date.now() - sent[k].at < 3600e3 ? sent[k] : null;   /* keep the OLDEST base still within the hour, so every one of my writes since then counts as mine */
      sent[k] = { r: packed.revs && packed.revs[k] && packed.revs[k].r, at: prev ? prev.at : Date.now(), del: !(packed.data[c] && packed.data[c][id]), base: prev ? prev.base : (before[c] && before[c][id] !== undefined ? clone(before[c][id]) : undefined), baseR: prev ? prev.baseR : (beforeRevs[k] && beforeRevs[k].r) };
      if(dirty[k] === v) delete dirty[k];
    }
    if(Object.keys(dirty).length === 0) forceMine = new Set();
    dailyBackup().catch(() => {});
    await saveCache();
    status("Synced · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), "ok");
    ok = true; retryN = 0;
    try{ window.__mtBC && window.__mtBC.postMessage("saved"); }catch(_){}   // other MY TOOL tabs on this computer: look now
    clearTimeout(pollT); pollT = setTimeout(poll, 6000);           // look again soon: catches a save that crossed with ours
  }catch(e){
    console.warn(e);
    if(e.noRetry){ status(e.message + " — your changes stay on this device", "bad"); pushing = false; return false; }
    retryN = Math.min(retryN + 1, 5); const wait = 15000 * Math.pow(2, retryN - 1);   /* 15 s, 30 s, 1, 2, 4 min — then stays at 4 min */
    status("Save failed — retrying in " + Math.round(wait / 1000) + " s (" + e.message + ")", "warn");
    clearTimeout(retryT); retryT = setTimeout(push, wait);
  }finally{
    pushing = false;
    if(pushAgain){ pushAgain = false; setTimeout(push, 300); }
  }
  return ok;
}
async function poll(){
  clearTimeout(pollT);
  pollT = setTimeout(poll, CFG.pollMs);
  if(DEMO || document.hidden || pushing || polling || !remote.fileId || !navigator.onLine) return;
  polling = true;
  try{
    const m = await metaVersion();
    lastOkAt = Date.now();   /* the check itself succeeded: this device is in step with the company data (or is about to merge what changed) */
    if(String(m.version) !== String(remote.version) && !pushing){
      const rj = await readRemote(); mergeRemote(rj); remote.version = m.version; await saveCache(); notifyAll();
      if(!allowedUser()){ status("Your access was removed", "bad"); setTimeout(() => location.reload(), 1500); return; }
      const who = m.lastModifyingUser && (m.lastModifyingUser.displayName || m.lastModifyingUser.emailAddress);
      if(who && lc(m.lastModifyingUser.emailAddress) !== (me && me.email)) status("Updated by " + who, "ok");
    }
    dailyBackup().catch(() => {}); /* once a day, even on days nothing is edited */
    if(!window.__archAt || Date.now() - window.__archAt > 15 * 60000){ window.__archAt = Date.now(); loadArchives(); }
  }catch(e){ /* quiet; next poll */ }
  finally{
    polling = false;
    if(Object.keys(dirty).length || metaDirty || pushAgain){ pushAgain = false; schedulePush(); }   // merged-back or renumbered records go out now
  }
}

/* daily safety copy of the data file (one per day, never deleted by the app) — admin only */
async function dailyBackup(){
  if(DEMO || !CFG.admins.includes(me.email) || !remote.fileId) return;
  const day = new Date().toISOString().slice(0, 10);
  if(localStorage.getItem("mt_bk") === day) return;
  if(viaGw()){ await gw("backupNow"); localStorage.setItem("mt_bk", day); return; }
  const folder = remote.folderId || null; if(!folder) return;
  const bkName = "MYTOOL-DATA backup " + day + ".json";
  const ex = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent("name contains 'MYTOOL-DATA backup' and trashed=false and '" + folder + "' in parents") + "&fields=files(id,name)&orderBy=name desc&pageSize=50");
  const files = ex.files || [];
  if(!files.some(f => f.name === bkName)) await gjson(API + "/drive/v3/files/" + remote.fileId + "/copy?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: bkName, parents: [folder] }) });
  localStorage.setItem("mt_bk", day);
}

/* ---------------- yearly archives: closed records of past years live in their own read-only file ----------------
   MYTOOL-ARCHIVE-YYYY.json in the data folder. The live file stays small; archived records are still loaded (read-only) so stock,
   history and reports stay complete. Admin: MYTOOL.archiveYear(y) moves closed records out, MYTOOL.unarchiveYear(y) brings them back. */
let arch = {};                 // year → { col: { id: doc } }
let archMeta = {};             // year → { id, version }
const ARCH_COLS = ["purchases", "shipments", "payments", "inspections", "receipts", "credits", "moves", "imports"];
const archName = y => "MYTOOL-ARCHIVE-" + y + ".json";
function archivedDoc(c, id){ for(const y of Object.keys(arch)){ const d = arch[y][c] && arch[y][c][id]; if(d) return d; } return null; }
async function listArchives(){
  if(DEMO) return [];
  if(viaGw()) return (await gw("archives")).list || [];
  const folder = remote.folderId || (await findOrCreateFolder(CFG.folderName, null, false)); if(!folder) return [];
  const j = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent("name contains 'MYTOOL-ARCHIVE-' and trashed=false and '" + folder + "' in parents") + "&fields=files(id,name,version,modifiedTime)&pageSize=100");
  return (j.files || []).filter(f => /^MYTOOL-ARCHIVE-\d{4}\.json$/.test(f.name)).map(f => ({ id: f.id, name: f.name, version: String(f.version || f.modifiedTime) }));
}
async function readArchive(f){
  if(viaGw()) return (await gw("archiveRead", { id: f.id })).file;
  const r = await gfetch(API + "/drive/v3/files/" + f.id + "?alt=media"); if(!r.ok) throw new Error("Could not read " + f.name); return await r.json();
}
async function writeArchive(y, body, existing){
  const text = JSON.stringify(body);
  if(viaGw()){ const j = await gw("archiveWrite", { year: y, body: text }); return { id: j.id, version: String(j.version) }; }
  if(existing){ const r = await gfetch("https://www.googleapis.com/upload/drive/v3/files/" + existing.id + "?uploadType=media&fields=id,version", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: text }); const j = await r.json(); if(!r.ok) throw new Error("archive save failed"); return { id: j.id, version: String(j.version) }; }
  const folder = remote.folderId || (await findOrCreateFolder(CFG.folderName, null, true));
  const boundary = "mt" + Math.random().toString(36).slice(2);
  const meta = { name: archName(y), mimeType: "application/json", parents: [folder], description: "MY TOOL archive " + y + " — read-only records of a closed year" };
  const b = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + text + "\r\n--" + boundary + "--";
  const j = await gjson("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body: b });
  return { id: j.id, version: String(j.version) };
}
/* load every archive file (from the cache when its version is unchanged); runs after the live data so the app is usable at once */
async function loadArchives(){
  try{
    const list = await listArchives(); const seen = new Set(); let changed = false;
    for(const f of list){
      const y = f.name.slice(15, 19); seen.add(y);
      const c = await kvGet("arch:" + y);
      if(c && c.version === f.version && c.data){ if(!arch[y]){ arch[y] = c.data; changed = true; } archMeta[y] = { id: f.id, version: f.version }; continue; }
      const j = await readArchive(f); if(!j || typeof j !== "object") continue;
      arch[y] = j.data || {}; archMeta[y] = { id: f.id, version: f.version }; await kvSet("arch:" + y, { version: f.version, data: arch[y] }); changed = true;
    }
    for(const y of Object.keys(arch)) if(!seen.has(y)){ delete arch[y]; delete archMeta[y]; await kvDel("arch:" + y); changed = true; }
    if(changed) notifyAll();
  }catch(e){ console.warn("archives:", e); }
}
const yearEnd = y => y + "-12-31";
const docDate = (c, d) => d[{ purchases: "date", payments: "date", shipments: "dispatch", receipts: "date", credits: "date", moves: "date", inspections: "date", imports: "at" }[c]] || d.date || d.createdAt || "";
/* which live records can leave for year y: closed/cancelled/historic orders dated ≤ y, and the money / shipments / receipts that belong only to such orders */
function archivable(y){
  const end = yearEnd(y), st = store, pick = {};
  const po = st.purchases || {}; const keep = new Set();
  Object.values(po).forEach(p => { const gone = String(docDate("purchases", p)).slice(0, 10) <= end && (["closed", "cancelled"].includes(p.status) || p.historic); if(!gone) keep.add(p.no || p.id); });
  const refsKept = d => { const refs = []; (d.allocations || []).forEach(a => refs.push(a.ref)); (d.lines || []).forEach(l => { if(l.po) refs.push(l.po); }); (d.purchases || []).forEach(r => refs.push(r)); (d.pos || []).forEach(r => refs.push(r)); if(d.po) refs.push(d.po); return refs.some(r => keep.has(r)); };
  for(const c of ARCH_COLS){ pick[c] = []; Object.values(st[c] || {}).forEach(d => { if(d.deletedAt) return; const dt = String(docDate(c, d)).slice(0, 10); if(!dt || dt > end) return; if(c === "purchases"){ if(!keep.has(d.no || d.id)) pick[c].push(d.id); } else if(!refsKept(d)) pick[c].push(d.id); }); }
  return pick;
}
function allowedUser(){
  if(DEMO) return { role: "owner" };
  if(CFG.admins.includes(me.email)) return { role: "owner" };
  const users = (store && store.setup && store.setup.main && store.setup.main.users) || [];
  const u = users.find(x => lc(x.email || x.uid) === me.email && x.active !== false);
  return u ? { role: u.role || "va" } : null;
}

/* ---------------- start ---------------- */
async function start(){
  try{
    if(DEMO){
      me = { email: "demo@local", name: "Demo" };
      const c = await kvGet(cacheKey());
      store = (c && c.store) || clone(window.__SEED || {}) || {};
      tomb = (c && c.tomb) || {};
      if(!c) await saveCache();
      ungate(); readyRes(); return;
    }
    gate('<p>Connecting…</p>');
    await signIn();
    /* owner, 20 Nov 2026: someone the Owner added to the company (Setup › Users) always works in the company data — "My own Drive"
       is not offered to them, so nothing they enter can end up in a separate, empty copy. Owners and outsiders can use their own Drive. */
    if(WS === "own" && !DEMO && !CFG.admins.includes(me.email) && CFG.gateway){
      let member = false;
      try{ const r = await fetch(CFG.gateway, { method: "POST", body: JSON.stringify({ op: "meta", token }), headers: { "Content-Type": "text/plain;charset=utf-8" } }); const j = await r.json(); member = !!(j && j.ok && j.role); }catch(_){ member = false; }
      if(member){ pickWorkspace(""); try{ sessionStorage.setItem("mt_sess", JSON.stringify({ at: Date.now(), ws: "" })); }catch(_){}
        gate('<p>Signed in as <b>' + esc(me.email) + '</b>.</p><p>You are a member of the company workspace, so MY TOOL opens the <b>company data</b> for you (not a separate Drive).</p><p class="mt_small">Opening…</p>'); await new Promise(z => setTimeout(z, 1800)); }
    }
    if(WS === "own"){ CFG.dataOwner = me.email; if(!CFG.admins.includes(me.email)) CFG.admins.push(me.email); }
    gate('<p>Opening ' + (WS === "own" ? "your own data (" + esc(me.email) + ")" : "your data") + '…</p>');
    const c = await kvGet(cacheKey());
    if(c){ store = c.store || {}; tomb = c.tomb || {}; dirty = c.dirty || {}; shadow = c.shadow || clone(store); forceMine = new Set(c.forceMine || (c.shadow ? [] : Object.keys(dirty))); held = c.held || {}; shadowRevs = c.shadowRevs || {}; revs = c.revs || {}; sent = c.sent || {}; conflicts = c.conflicts || []; remote.version = c.version; remote.fileId = c.fileId; }
    let f = null;
    try{ f = await findDataFile(); }
    catch(e){ if(!c) throw e; }
    if(f){
      remote.fileId = f.id; remote.folderId = viaGw() ? null : ((f.parents || [])[0] || null);
      const rj = await readRemote(); mergeRemote(rj); remote.version = f.version;
      if(Object.keys(dirty).length) schedulePush();
    }else if(!c){
      if(me.email !== CFG.dataOwner){
        gate('<p>Signed in as <b>' + esc(me.email) + '</b>.</p><p>The data has not been shared with this account yet. Ask the admin (' + esc(CFG.dataOwner) + ') to add you in <b>Setup › Users</b> and share the Drive folder <b>' + esc(CFG.folderName) + '</b> with you.</p><button type="button" class="mt_btn ghost" id="mt_out">Use another account</button>');
        document.getElementById("mt_out").onclick = signOut; if(viaGw()) askGate(); return;
      }
      await firstRun(); return;
    }
    const ok = allowedUser();
    if(!ok){
      gate('<p>Signed in as <b>' + esc(me.email) + '</b>.</p><p>This account is not allowed to use MY TOOL. Ask the admin to add you in <b>Setup › Users</b>.</p><button type="button" class="mt_btn ghost" id="mt_out">Use another account</button>');
      document.getElementById("mt_out").onclick = signOut; if(viaGw()) askGate(); return;
    }
    await saveCache();
    ungate(); readyRes(); poll(); loadArchives();
    status(gwFallback ? "Gateway not reachable (" + gwFallback + ") — using Drive directly on this device" : (WS === "own" ? "Synced · your own Drive" : "Synced"), gwFallback ? "warn" : "ok");
  }catch(e){
    console.error(e);
    gate('<p class="mt_bad">' + esc(e.message || e) + '</p><button type="button" class="mt_btn" id="mt_retry">Try again</button> <button type="button" class="mt_btn ghost" id="mt_out">Use another account</button>');
    document.getElementById("mt_retry").onclick = () => location.reload();
    document.getElementById("mt_out").onclick = signOut;
    if((e && e.status === 403 || /not allowed/i.test(String(e && e.message || e))) && WS !== "own" && CFG.gateway && me && !CFG.admins.includes(me.email)) askGate();
  }
}
/* ---------------- no access yet → ask the Owner (owner, 21 Nov 2026) ----------------
   An account that is not in Setup › Users sees nothing of MY TOOL: only this screen. "Send request" tells the Owner (a card on
   their Home). Nothing opens until the Owner approves; then this page opens by itself. No "use your own Drive" for outsiders. */
async function askCall(op, extra){ const t = await getToken(); const r = await fetch(CFG.gateway && GW || CFG.gateway, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ op, token: t, ...(extra || {}) }) }); return r.json(); }
let askT = null;
async function askGate(){
  if(askT){ clearInterval(askT); askT = null; }
  const who = '<p>Signed in as <b>' + esc(me.name || "") + '</b> (' + esc(me.email) + ').</p>';
  const out = '<button type="button" class="mt_btn ghost" id="mt_out">Use another account</button>';
  const draw = (st) => {
    let h = who;
    if(st.state === "member"){ gate(who + '<p>Access approved — opening MY TOOL…</p>'); setTimeout(() => location.reload(), 1200); return; }
    if(st.state === "pending") h += '<p><b>Your request was sent' + (st.at ? ' on ' + esc(String(st.at).slice(0, 10)) : '') + '.</b></p><p>The Owner has to approve it. This page opens by itself as soon as that happens — you do not need to do anything.</p>' + out;
    else if(st.state === "blocked") h += '<p class="mt_bad">This account cannot ask for access to MY TOOL.</p>' + out;
    else if(st.state === "rejected") h += '<p><b>The Owner did not approve this request.</b></p><p class="mt_small">If this is a mistake, contact the Owner directly. You can ask again tomorrow.</p>' + out;
    else h += '<p><b>You do not have access to MY TOOL yet.</b></p><p>Nothing can be opened until the Owner approves you. Say who you are, then send the request:</p>' +
      '<textarea id="mt_asknote" maxlength="300" rows="3" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border-radius:8px;border:1px solid #ccd" placeholder="Who you are and what you need it for (e.g. Ali, new VA for eBay orders)"></textarea>' +
      '<button type="button" class="mt_btn" id="mt_asksend">Send request</button> ' + out + '<p class="mt_small" id="mt_err"></p>';
    const g = gate(h); const o = g.querySelector("#mt_out"); if(o) o.onclick = signOut;
    const b = g.querySelector("#mt_asksend"); if(b) b.onclick = async () => { b.disabled = true; try{ const j = await askCall("accessAsk", { name: me.name || "", note: (g.querySelector("#mt_asknote").value || "").trim() }); if(j.error) throw new Error(j.error); draw(j); }catch(e){ b.disabled = false; g.querySelector("#mt_err").textContent = e.message || String(e); } };
  };
  let st = { state: "none" };
  try{ const j = await askCall("accessState"); if(j && j.state) st = j; else if(j && j.error) st = { state: "old" }; /* a gateway from before 21 Nov 2026 does not know requests yet */ }catch(_){ st = { state: "old" }; }
  if(st.state === "old"){ const g = gate(who + '<p>This account is not allowed to use MY TOOL. Ask the Owner to add you in <b>Setup › Users</b>.</p>' + out); g.querySelector("#mt_out").onclick = signOut; return; }
  draw(st);
  askT = setInterval(async () => { try{ const j = await askCall("accessState"); if(j && j.state && j.state !== st.state){ st = j; draw(j); } }catch(_){} }, 25000);
}
async function firstRun(){
  const g = gate('<p>Welcome, <b>' + esc(me.name) + '</b>. This is the first time MY TOOL opens on ' + esc(CFG.dataOwner) + (WS === "own" ? ' (your own Drive)' : '') + '.</p>' +
    '<p>Choose how to start. Your data will be kept in your Google Drive, folder <b>' + esc(CFG.folderName) + '</b>.</p>' +
    '<label class="mt_btn">⬆ Load my starting file / old NEXUS backup<input type="file" id="mt_file" accept=".json,application/json" hidden></label>' +
    '<button type="button" class="mt_btn ghost" id="mt_empty">Start empty</button><p class="mt_small" id="mt_err"></p>');
  const go = async (data) => {
    try{ gate('<p>Creating your data file in Google Drive…</p>'); dirty = {}; tomb = {}; await createRemote(data); await saveCache(); ungate(); readyRes(); poll(); status("Synced", "ok"); }
    catch(e){ g.querySelector && (gate('<p class="mt_bad">' + esc(e.message) + '</p><button class="mt_btn" onclick="location.reload()">Try again</button>')); }
  };
  g.querySelector("#mt_file").onchange = async ev => {
    const file = ev.target.files[0]; if(!file) return;
    try{ const j = JSON.parse(await file.text()); const data = j.data || (j.setup ? j : null); if(!data || !data.setup) throw new Error("This file is not a MY TOOL / NEXUS backup."); await go(data); }
    catch(e){ g.querySelector("#mt_err").textContent = e.message; }
  };
  g.querySelector("#mt_empty").onclick = () => go({});
}

/* ---------------- db API used by the app ---------------- */
function notify(c){ (subs[c] || []).forEach(fn => { try{ fn(); }catch(e){ console.error(e); } }); }
function notifyAll(){ Object.keys(subs).forEach(notify); }
function touch(c, id, del){ const k = c + "/" + id; if(!dirty[k] || !revs[k] || inflight.has(k) || (sent[k] && sent[k].r === revs[k].r)) bumpRev(k); dirty[k] = ++editSeq; if(del) tomb[k] = nowIso(); else delete tomb[k]; schedulePush(); }
function docRef(c, id){
  return {
    id,
    async get(){ await ready; const d = store[c] && store[c][id]; return { id, exists: !!d, data: () => d && clone(d) }; },
    async set(d){ await ready; if(!(store[c] && store[c][id]) && archivedDoc(c, id)) throw new Error(id + " is archived (read-only) — Setup › Backup › Unarchive that year to change it"); store[c] = store[c] || {}; store[c][id] = clone(d); touch(c, id); notify(c); },
    async update(p){ await ready; if(!(store[c] && store[c][id]) && archivedDoc(c, id)) throw new Error(id + " is archived (read-only) — Setup › Backup › Unarchive that year to change it"); store[c] = store[c] || {}; store[c][id] = { ...(store[c][id] || {}), ...clone(p) }; touch(c, id); notify(c); },
    async delete(){ await ready; if(!(store[c] && store[c][id]) && archivedDoc(c, id)) throw new Error(id + " is archived (read-only)"); if(store[c]) delete store[c][id]; touch(c, id, true); notify(c); },
    onSnapshot(fn){ const run = () => { const d = store && store[c] && store[c][id]; fn({ id, exists: !!d, data: () => d && clone(d) }); }; (subs[c] = subs[c] || []).push(run); ready.then(() => setTimeout(run, 0)); return () => { subs[c] = (subs[c] || []).filter(x => x !== run); }; }
  };
}
function colRef(c){
  const snap = () => { const live = (store && store[c]) || {}; const docs = Object.values(live).map(d => ({ id: d.id, exists: true, data: () => clone(d) }));
    for(const y of Object.keys(arch)) for(const d of Object.values((arch[y] && arch[y][c]) || {})) if(!live[d.id]) docs.push({ id: d.id, exists: true, data: () => ({ ...clone(d), _arch: y }) });
    return { docs, size: docs.length, empty: !docs.length }; };
  return {
    doc(id){ return docRef(c, id || Math.random().toString(36).slice(2)); },
    async add(d){ await ready; const id = Math.random().toString(36).slice(2); store[c] = store[c] || {}; store[c][id] = { ...clone(d), id }; touch(c, id); notify(c); return docRef(c, id); },
    onSnapshot(fn){ const run = () => fn(snap()); (subs[c] = subs[c] || []).push(run); ready.then(() => setTimeout(run, 0)); return () => { subs[c] = (subs[c] || []).filter(x => x !== run); }; },
    where(){ return this; }, orderBy(){ return this; }, limit(){ return this; },
    async get(){ await ready; return snap(); }
  };
}
const db = { doc(p){ const [c, id] = p.split("/"); return docRef(c, id); }, collection(c){ return colRef(c); } };

/* files people attach → Drive folder "MY TOOL – FILES" (demo: kept in this browser) */
const assetMem = {};
const assets = {
  async upload(file){
    if(DEMO){
      const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
      const id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); assetMem[id] = url; await kvSet("asset:" + id, url); return { id, url };
    }
    if(file.size > 20 * 1024 * 1024) throw new Error("This file is bigger than 20 MB — attach a smaller copy or a link");
    if(viaGw()){
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(file); });
      const j = await gw("upload", { name: file.name || "file", mime: file.type || "application/octet-stream", b64 });
      upSeen.add(String(j.id));
      return { id: "drive:" + j.id, url: j.url };
    }
    if(!remote.filesFolderId){
      const parent = remote.folderId || (await findOrCreateFolder(CFG.folderName, null, me.email === CFG.dataOwner));
      remote.filesFolderId = await findOrCreateFolder(CFG.filesFolder, parent, true);
    }
    const boundary = "mt" + Math.random().toString(36).slice(2);
    const meta = { name: file.name || "file", parents: [remote.filesFolderId] };
    const buf = new Uint8Array(await file.arrayBuffer());
    const head = new TextEncoder().encode("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n--" + boundary + "\r\nContent-Type: " + (file.type || "application/octet-stream") + "\r\n\r\n");
    const tail = new TextEncoder().encode("\r\n--" + boundary + "--");
    const body = new Blob([head, buf, tail]);
    const j = await gjson("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body });
    upSeen.add(String(j.id));
    return { id: "drive:" + j.id, url: j.webViewLink || ("https://drive.google.com/file/d/" + j.id + "/view") };
  }
};
/* attachments through the gateway: the link opens the file in a new tab after fetching it as the signed-in user (no Drive sharing) */
const gwBlobCache = {};
async function gwOpen(fileId){
  if(gwBlobCache[fileId]){ window.open(gwBlobCache[fileId], "_blank", "noopener"); return; }
  status("Opening file…", "busy");
  const j = await gw("file", { id: fileId });
  const bin = atob(j.b64); const u8 = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u8], { type: j.mime || "application/octet-stream" })); gwBlobCache[fileId] = url;
  status(lastSt.k === "busy" ? "Synced" : lastSt.t, lastSt.k === "busy" ? "ok" : lastSt.k);
  const w = window.open(url, "_blank", "noopener"); if(!w){ const a = document.createElement("a"); a.href = url; a.download = j.name || "file"; a.click(); }
}
const upSeen = new Set();
document.addEventListener("click", e => {
  if(!viaGw()) return; const a = e.target.closest('a[href^="https://drive.google.com/file/d/"]'); if(!a) return;
  const m = a.href.match(/\/file\/d\/([^/]+)/); if(!m) return;
  /* only files MY TOOL itself uploaded go through the gateway; any other Drive link (supplier folders, CIs, sheets) opens normally in Drive */
  let mine = upSeen.has(m[1]); if(!mine) try{ const d = (typeof D !== "undefined" && D) || {}; mine = Object.keys(d).some(k => Array.isArray(d[k]) && JSON.stringify(d[k]).indexOf("drive:" + m[1]) >= 0); }catch(_){}
  if(!mine){ if(!a.target){ e.preventDefault(); window.open(a.href, "_blank", "noopener"); } return; }
  e.preventDefault(); gwOpen(m[1]).catch(err => { if(/not a MY TOOL attachment/.test(err.message)) window.open(a.href, "_blank", "noopener"); else status("Could not open the file: " + err.message, "bad"); });
}, true);
window.__blobUrl = id => { id = String(id || ""); if(id.startsWith("drive:")) return "https://drive.google.com/file/d/" + id.slice(6) + "/view"; if(/^https?:/.test(id)) return id; return assetMem[id] || ""; };
(async () => { try{ const d = await idb(); const keys = await new Promise(res => { const t = d.transaction(ST).objectStore(ST).getAllKeys(); t.onsuccess = () => res(t.result || []); t.onerror = () => res([]); }); for(const k of keys) if(String(k).startsWith("asset:")) assetMem[k.slice(6)] = await kvGet(k); }catch(_){} })();

function saveFile(blob, name){ const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return { ok: true }; }
const downloads = { async save(blob, name){ return saveFile(blob, name); } };

const userApi = {
  get name(){ return me ? me.name : ""; },
  get email(){ return me ? me.email : ""; },
  async id(){ await ready; return me ? me.email : null; },
  async isOwner(){ await ready; return DEMO || !!(me && CFG.admins.includes(me.email)); }
};
window.MYTOOL = {
  get workspace(){ return WS; }, get companyGateway(){ return CFG.gateway || ""; },
  forgetDevice(){ try{ localStorage.removeItem("mt_rem"); localStorage.removeItem("mt_ltok"); }catch(_){} }, get lastSyncAt(){ return lastOkAt; }, get ownerDevice(){ return ownerDevice(); },
  get driveOk(){ return DEMO || scopeFull; },   /* false = this person signed in with name + email only; Drive is asked for when they use a Drive feature */
  setWorkspace(ws){ try{ if(ws === "own") localStorage.setItem("mt_ws", "own"); else localStorage.removeItem("mt_ws"); sessionStorage.removeItem("mt_sess"); sessionStorage.removeItem("mt_tok"); }catch(_){} location.reload(); },
  get me(){ return me; }, get st(){ return lastSt; },
  async reauth(){ await requestToken(""); await push(); }, demo: DEMO, signOut, cfg: CFG,
  async syncNow(){ await push(); await poll(); },
  get gateway(){ return viaGw() ? GW : ""; },
  gwAt, async gwCall(op, extra){ if(DEMO){ if(window.__DEMO_GW) return window.__DEMO_GW(op, extra || {}, ""); throw new Error("not in the demo"); } if(!viaGw()) throw new Error("This needs the data gateway"); return gw(op, extra); },
  /* after the data has moved: this device uses the new gateway from now on */
  useGateway(url){ try{ localStorage.setItem("mt_gw", url); sessionStorage.removeItem("mt_mvtry"); }catch(_){} location.reload(); },
  /* admin: point this device at the data gateway (tools/gateway.gs). Checks it answers for this account before switching; "" goes back to direct Drive */
  async setGateway(url){
    url = String(url || "").trim();
    if(!CFG.admins.includes(me.email)) throw new Error("only an admin can change the gateway");
    if(url){ if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) throw new Error("That is not an Apps Script web-app URL (…/macros/s/…/exec)");
      const keep = GW; GW = url; try{ const m = await gw("meta"); if(!m.exists) throw new Error("the gateway sees no data file"); }catch(e){ GW = keep; throw new Error("Gateway check failed: " + e.message); } }
    try{ localStorage.setItem("mt_gw", url || "off"); }catch(_){}
    location.reload();
  },
  /* archives */
  async reloadArchives(){ await loadArchives(); },
  archives(){ return Object.keys(arch).sort().map(y => ({ year: y, n: ARCH_COLS.reduce((t, c) => t + Object.keys((arch[y] && arch[y][c]) || {}).length, 0) })); },
  archivable(y){ const p = archivable(String(y)); return Object.fromEntries(Object.entries(p).map(([c, ids]) => [c, ids.length])); },
  async archiveYear(y){
    y = String(y); if(DEMO) throw new Error("demo mode"); if(!CFG.admins.includes(me.email)) throw new Error("only an admin can archive");
    if(+y >= new Date().getFullYear()) throw new Error("only past years can be archived");
    if(Object.keys(dirty).length){ await push(); if(Object.keys(dirty).length) throw new Error("save the pending changes first"); }
    const pick = archivable(y); const n = Object.values(pick).reduce((t, a) => t + a.length, 0); if(!n) throw new Error("nothing to archive for " + y);
    /* 1. the archive file first (existing + new), verified by reading it back */
    const list = await listArchives(); const ex = list.find(f => f.name === archName(y)); const prev = ex ? (await readArchive(ex)).data || {} : {};
    const data = clone(prev); for(const c of ARCH_COLS){ data[c] = data[c] || {}; pick[c].forEach(id => { data[c][id] = clone(store[c][id]); }); }
    const body = { format: "mytool-archive-1", schema: SCHEMA, year: y, savedAt: nowIso(), savedBy: me.email, data };
    const w = await writeArchive(y, body, ex);
    const back = await readArchive({ id: w.id, name: archName(y) }); for(const c of ARCH_COLS) for(const id of pick[c]) if(!(back.data && back.data[c] && back.data[c][id])) throw new Error("archive check failed for " + id + " — nothing was removed");
    /* 2. only now leave the live file */
    for(const c of ARCH_COLS) for(const id of pick[c]){ delete store[c][id]; const k = c + "/" + id; dirty[k] = ++editSeq; tomb[k] = nowIso(); bumpRev(k); }
    arch[y] = back.data; archMeta[y] = { id: w.id, version: w.version }; await kvSet("arch:" + y, { version: w.version, data: arch[y] });
    await saveCache(); notifyAll();
    for(let i = 0; i < 4 && Object.keys(dirty).length; i++){ if(await push()) break; await new Promise(z => setTimeout(z, 2500)); }
    try{ window.__mtBC && window.__mtBC.postMessage("arch"); }catch(_){}
    return { year: y, moved: n, by: Object.fromEntries(Object.entries(pick).map(([c, a]) => [c, a.length])) };
  },
  async unarchiveYear(y){
    y = String(y); if(DEMO) throw new Error("demo mode"); if(!CFG.admins.includes(me.email)) throw new Error("only an admin can unarchive");
    const list = await listArchives(); const ex = list.find(f => f.name === archName(y)); if(!ex) throw new Error("no archive for " + y);
    const j = await readArchive(ex); const data = (j && j.data) || {}; let n = 0;
    for(const c of Object.keys(data)) for(const [id, d] of Object.entries(data[c])){ store[c] = store[c] || {}; store[c][id] = clone(d); const k = c + "/" + id; delete tomb[k]; dirty[k] = ++editSeq; bumpRev(k); forceMine.add(k); n++; }
    await saveCache(); for(let i = 0; i < 4 && Object.keys(dirty).length; i++){ if(await push()) break; await new Promise(z => setTimeout(z, 2500)); }
    if(Object.keys(dirty).length) throw new Error("brought back on this device but not yet saved — it will keep trying; the archive file is untouched until then");
    await writeArchive(y, { format: "mytool-archive-1", schema: SCHEMA, year: y, savedAt: nowIso(), savedBy: me.email, emptied: true, data: {} }, ex);
    delete arch[y]; delete archMeta[y]; await kvDel("arch:" + y); notifyAll();
    try{ window.__mtBC && window.__mtBC.postMessage("arch"); }catch(_){}
    return n;
  },
  /* throw away this device's unsaved changes that the gateway refused (or any unsent edits) and take Drive's version */
  async discardLocal(){
    if(DEMO) return 0; const n = Object.keys(dirty).length;
    dirty = {}; metaDirty = false; held = {}; forceMine = new Set(); for(const k of Object.keys(tomb)) if(!(shadow && shadow[k.split("/")[0]] && !shadow[k.split("/")[0]][k.split("/")[1]])) delete tomb[k];
    const rj = await readRemote(); store = clone(rj.data || {}); tomb = clone(rj.tomb || {}); revs = clone(rj.revs || {}); shadow = clone(store); shadowRevs = clone(revs);
    const m = await metaVersion(); remote.version = m.version; await saveCache(); notifyAll(); status("Synced", "ok"); return n;
  },
  async lockDataFolder(){ if(!viaGw()) throw new Error("switch to the gateway first"); return (await gw("revoke")).removed || []; },
  async pullNow(){ if(!pushing && !polling){ remote.version = remote.version; await poll(); } },
  pending(){ return Object.keys(dirty).length; },
  /* two people changed the same thing at the same time — listed in Alerts until someone checks and dismisses it */
  conflicts(){ return conflicts.filter(x => !x.done).map(x => clone(x)); },
  dismissConflict(at, key){ const x = conflicts.find(y => y.at === at && y.key === key); if(x){ x.done = { by: me ? me.email : "", at: nowIso() }; metaDirty = true; schedulePush(); } },
  /* version history: the daily backup copies in the data folder (newest first) */
  async listBackups(){
    if(DEMO) return [];
    if(viaGw()) return (await gw("backups")).list || [];
    const folder = remote.folderId; if(!folder) return [];
    /* copies made by the app (in the data folder) and by the nightly Apps Script (in its "backups" subfolder) */
    const sub = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent("name = 'backups' and mimeType = 'application/vnd.google-apps.folder' and trashed=false and '" + folder + "' in parents") + "&fields=files(id)");
    const parents = [folder].concat((sub.files || []).map(f => f.id));
    const q = "name contains 'MYTOOL-DATA backup' and trashed=false and (" + parents.map(p => "'" + p + "' in parents").join(" or ") + ")";
    const j = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent(q) + "&fields=files(id,name,modifiedTime,size,parents)&orderBy=name desc&pageSize=200");
    const seen = new Set(); return (j.files || []).filter(f => !seen.has(f.name) && seen.add(f.name)).map(f => ({ ...f, nightly: !(f.parents || []).includes(folder) }));
  },
  async readBackup(id){ if(viaGw()){ const j = (await gw("backupRead", { id })).file; return j.data || j; } const r = await gfetch(API + "/drive/v3/files/" + id + "?alt=media"); if(!r.ok) throw new Error("Could not read the backup (" + r.status + ")"); const j = await r.json(); return j.data || j; },
  async restoreFromDrive(id){
    if(DEMO) throw new Error("demo mode");
    if(!CFG.admins.includes(me.email)) throw new Error("only an admin can restore");
    const data = await this.readBackup(id); if(!data || !data.setup) throw new Error("This backup file is not complete");
    /* safety copy of today's data first, so the restore itself can be undone */
    if(viaGw()) await gw("snapshot"); else await gjson(API + "/drive/v3/files/" + remote.fileId + "/copy?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "MYTOOL-DATA before-restore " + nowIso().slice(0, 16).replace(":", "") + ".json", parents: [remote.folderId] }) });
    for(const c of Object.keys(store)) for(const id2 of Object.keys(store[c])) if(!(data[c] && data[c][id2])){ dirty[c + "/" + id2] = ++editSeq; tomb[c + "/" + id2] = nowIso(); bumpRev(c + "/" + id2); }
    store = clone(data);
    for(const c of Object.keys(store)) for(const id2 of Object.keys(store[c])){ dirty[c + "/" + id2] = ++editSeq; bumpRev(c + "/" + id2); }
    forceMine = new Set(Object.keys(dirty));                      // the restored copy wins over everything (kept in the cache until saved)
    await saveCache();
    for(let i = 0; i < 4 && Object.keys(dirty).length; i++){ if(await push()) break; await new Promise(z => setTimeout(z, 2500)); }
    if(Object.keys(dirty).length) throw new Error("Restored on this device but not yet saved to Drive — it will keep trying; do not close the app");
    location.reload();
  },
  /* activity older than N days → yearly archive file in Drive ("MYTOOL-LOG archive 2026.json"); keeps the main file small and fast */
  async archiveLog(days){
    if(DEMO || !CFG.admins.includes(me.email)) return 0;
    if(!remote.folderId){ try{ remote.folderId = await findOrCreateFolder(CFG.folderName, null, false); }catch(_){} if(!remote.folderId) return 0; }
    const cut = new Date(Date.now() - (days || 180) * 864e5).toISOString();
    const old = Object.values(store.log || {}).filter(e => e && e.at && e.at < cut); if(!old.length) return 0;
    const byYear = {}; old.forEach(e => (byYear[e.at.slice(0, 4)] = byYear[e.at.slice(0, 4)] || []).push(e));
    for(const [y, list] of Object.entries(byYear)){
      const name = "MYTOOL-LOG archive " + y + ".json";
      const ex = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent("name='" + name + "' and trashed=false and '" + remote.folderId + "' in parents") + "&fields=files(id)");
      let prev = []; const fid = ex.files && ex.files[0] && ex.files[0].id;
      if(fid){ const r = await gfetch(API + "/drive/v3/files/" + fid + "?alt=media"); if(r.ok){ const j = await r.json(); prev = j.log || []; } }
      const ids = new Set(prev.map(e => e.id)); const all = prev.concat(list.filter(e => !ids.has(e.id))).sort((a, b) => a.at < b.at ? -1 : 1);
      const content = JSON.stringify({ format: "mytool-log-1", year: y, log: all });
      if(fid){ const r = await gfetch("https://www.googleapis.com/upload/drive/v3/files/" + fid + "?uploadType=media", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: content }); if(!r.ok) throw new Error("archive write failed"); }
      else{ const boundary = "mt" + Math.random().toString(36).slice(2); const body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify({ name, mimeType: "application/json", parents: [remote.folderId] }) + "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + content + "\r\n--" + boundary + "--"; await gjson("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body }); }
    }
    for(const e of old){ delete store.log[e.id]; const k = "log/" + e.id; dirty[k] = ++editSeq; tomb[k] = nowIso(); }
    schedulePush(); return old.length;
  },
  _debug(){ return { dirty: clone(dirty), revs: clone(revs), sent: clone(sent), conflicts: clone(conflicts) }; },
  /* Drive browsing for the importer: folders/files the signed-in person can see */
  drive: {
    async list(parentId, opts){
      opts = opts || {};
      if(DEMO) return (window.__DEMO_DRIVE && window.__DEMO_DRIVE.list(parentId, opts)) || [];
      if(parentId === "drives"){ /* company (shared) drives the person is a member of — shown as folders */
        let ds = [], t = ""; do{ const j = await gjson(API + "/drive/v3/drives?pageSize=100&fields=nextPageToken,drives(id,name)" + (t ? "&pageToken=" + t : "")); ds = ds.concat(j.drives || []); t = j.nextPageToken || ""; }while(t && ds.length < 500);
        return ds.map(d => ({ id: d.id, name: d.name, mimeType: "application/vnd.google-apps.folder", sharedDrive: true })); }
      const q = [];
      if(parentId === "shared") q.push("sharedWithMe=true"); else q.push("'" + (parentId || "root") + "' in parents");
      q.push("trashed=false");
      if(opts.foldersOnly) q.push("mimeType='application/vnd.google-apps.folder'");
      if(opts.since) q.push("modifiedTime > '" + opts.since + "'");
      const run = async (extra) => { let out = [], pt = "";
        do{
          const j = await gjson(API + "/drive/v3/files?q=" + encodeURIComponent(q.join(" and ")) + "&fields=nextPageToken,files(id,name,mimeType,modifiedTime,size,parents,owners(emailAddress,displayName),sharingUser(emailAddress,displayName))&pageSize=200&orderBy=folder,name" + (pt ? "&pageToken=" + pt : "") + "&supportsAllDrives=true&includeItemsFromAllDrives=true" + (extra || ""));
          out = out.concat(j.files || []); pt = j.nextPageToken || "";
        }while(pt && out.length < 2000);
        return out; };
      let out = await run("");
      /* inside a company (shared) drive the default search can come back empty — ask across all drives once */
      if(!out.length && parentId && parentId !== "root" && parentId !== "shared"){ try{ out = await run("&corpora=allDrives"); }catch(_){} }
      return out;
    },
    async meta(id){
      if(DEMO) return (window.__DEMO_DRIVE && window.__DEMO_DRIVE.meta && window.__DEMO_DRIVE.meta(id)) || { id, name: "demo", mimeType: "application/vnd.google-apps.folder" };
      const r = await gfetch(API + "/drive/v3/files/" + encodeURIComponent(id) + "?fields=id,name,mimeType,modifiedTime,size,parents,driveId,shortcutDetails&supportsAllDrives=true");
      if(!r.ok){ const e = new Error(r.status === 404 ? "404 not found" : r.status === 403 ? "403 forbidden" : "Drive error " + r.status); e.status = r.status; throw e; }
      return await r.json();
    },
    async download(id, mime){
      if(DEMO) return window.__DEMO_DRIVE ? window.__DEMO_DRIVE.download(id) : null;
      const exp = { "application/vnd.google-apps.spreadsheet": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.google-apps.document": "text/plain" }[mime];
      const r = await gfetch(API + "/drive/v3/files/" + id + (exp ? "/export?mimeType=" + encodeURIComponent(exp) : "?alt=media&supportsAllDrives=true"));
      if(!r.ok) throw new Error("Could not download (" + r.status + ")");
      return await r.blob();
    }
  },
  async shareWith(email, role){
    if(DEMO) throw new Error("demo mode");
    if(me.email !== CFG.dataOwner && !CFG.admins.includes(me.email)) throw new Error("only an admin can share");
    if(viaGw()) return true;   /* nothing to share: data and attachments both come through the gateway */
    const folder = remote.folderId || (await findOrCreateFolder(CFG.folderName, null, false));
    if(!folder) throw new Error("data folder not found");
    await gjson(API + "/drive/v3/files/" + folder + "/permissions?sendNotificationEmail=false", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: role || "writer", type: "user", emailAddress: email }) });
    return true;
  },
  async backup(){ await ready; saveFile(new Blob([JSON.stringify({ app: "MY TOOL", version: 4, exportedAt: nowIso(), data: store })], { type: "application/json" }), "MYTOOL-backup-" + nowIso().slice(0, 16).replace(/[:T]/g, "-") + ".json"); },
  async restore(file){
    const j = JSON.parse(await file.text()); const data = j.data || (j.setup ? j : null);
    if(!data || !data.setup) throw new Error("This is not a MY TOOL / NEXUS backup file.");
    for(const c of Object.keys(store)) for(const id of Object.keys(store[c])) if(!(data[c] && data[c][id])){ dirty[c + "/" + id] = ++editSeq; tomb[c + "/" + id] = nowIso(); }
    store = clone(data);
    for(const c of Object.keys(store)) for(const id of Object.keys(store[c])){ dirty[c + "/" + id] = ++editSeq; bumpRev(c + "/" + id); }
    for(const k of Object.keys(dirty)) forceMine.add(k);           // the loaded file wins (deletions included), kept in the cache until saved
    await saveCache();
    if(!DEMO){ for(let i = 0; i < 4 && Object.keys(dirty).length; i++){ if(await push()) break; await new Promise(z => setTimeout(z, 2500)); }
      if(Object.keys(dirty).length) throw new Error("Loaded on this device but not yet saved to Drive — it will keep trying; do not close the app"); }
    location.reload();
  }
};
window.claude = { use: async n => { await ready; return n === "db" ? db : n === "user" ? userApi : n === "assets" ? assets : n === "downloads" ? downloads : null; } };

window.addEventListener("online", () => schedulePush());
document.addEventListener("pointerdown", () => { if(!DEMO && tokenClient && me && (!token || Date.now() > tokenExp - 10 * 60000)) requestToken("").catch(() => {}); }, true);
document.addEventListener("visibilitychange", () => { if(!document.hidden) poll(); });
window.addEventListener("beforeunload", e => { if(!DEMO && Object.keys(dirty).length){ push(); e.preventDefault(); e.returnValue = ""; } });
if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
