/* MY TOOL server (Hostinger). Serves the app and answers the same calls as the Google gateway, using the gateway's own rules (tools/gateway.gs).
   Node built-ins only — no packages. Settings come from the environment (never from this public repo):
     MYTOOL_HOME   folder for MY TOOL's data and files (only MY TOOL's own folder)
     SESSION_KEY   long random secret that signs the 30-day sign-in cookie
     GOOGLE_GW     the old Google gateway URL (for the one thing still sent from Google: email the Owner sends by hand)
     PORT          given by Hostinger */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const { makeGas } = require("./gas");

const APP = path.resolve(__dirname, "..");
const HOME = process.env.MYTOOL_HOME || path.join(APP, ".mytool-home");
const KEY = process.env.SESSION_KEY || "";
const GOOGLE_GW = process.env.GOOGLE_GW || "";
const DAYS = 30, MAX_BODY = 30 * 1024 * 1024;
if(!KEY || KEY.length < 32) console.warn("SESSION_KEY is missing or short — sign-in cookies are turned off until it is set");

const gas = makeGas(HOME, { owner: process.env.MYTOOL_OWNER || "vartleaves.data@gmail.com", baseUrl: process.env.BASE_URL || "" });
const ctx = vm.createContext({ ...gas, console, JSON, Date, Math, Object, Array, String, Number, Boolean, RegExp, Error, encodeURIComponent, decodeURIComponent, escape, unescape, isNaN, parseInt, parseFloat });
vm.runInContext(fs.readFileSync(path.join(APP, "tools", "gateway.gs"), "utf8"), ctx, { filename: "gateway.gs" });
const GW_VERSION = vm.runInContext("GW_VERSION", ctx), CLIENT_ID = vm.runInContext("CLIENT_ID", ctx);
/* email the Owner sends by hand still goes through the Google gateway */
const VIA_GOOGLE = new Set(["mailOut"]);

/* ---- sign-in: Google once, then our own signed cookie for 30 days ---- */
function sign(email, until){ const p = Buffer.from(JSON.stringify({ e: email, u: until })).toString("base64url"); return p + "." + crypto.createHmac("sha256", KEY).update(p).digest("base64url"); }
function unsign(c){ if(!KEY || !c) return null; const [p, s] = String(c).split("."); if(!p || !s) return null; const want = crypto.createHmac("sha256", KEY).update(p).digest("base64url");
  if(s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return null; try{ const j = JSON.parse(Buffer.from(p, "base64url").toString()); return j.u > Date.now() ? j.e : null; }catch(_){ return null; } }
const cookieOf = req => { const m = /(?:^|;\s*)mt_s=([^;]+)/.exec(req.headers.cookie || ""); return m ? m[1] : null; };
async function googleEmail(token){
  if(!token) return null;
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token)).catch(() => null);
  if(!r || r.status !== 200) return null; const j = await r.json().catch(() => ({}));
  if(j.aud !== CLIENT_ID || String(j.email_verified) !== "true" || !j.email) return null;
  return { email: String(j.email).trim().toLowerCase(), ttl: Math.min(Number(j.expires_in || 300), 1500) };
}
/* the gateway checks the token through the cache first; a checked person is put there under the same key */
function vouch(token, email){ const key = "tok:" + gas.Utilities.base64EncodeWebSafe(gas.Utilities.computeDigest("sha256", token)).slice(0, 40); gas.CacheService.getScriptCache().put(key, email, 1500); }

async function gw(req, body){
  let p; try{ p = JSON.parse(body || "{}"); }catch(_){ return [{ error: "bad request", status: 400 }]; }
  if(VIA_GOOGLE.has(p.op)){ if(!GOOGLE_GW) return [{ error: "this is not set up on the new server yet", status: 501, gv: GW_VERSION }];
    const r = await fetch(GOOGLE_GW, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body }).catch(e => ({ ok: false, e }));
    const j = r && r.json ? await r.json().catch(() => ({ error: "Google gateway answered badly", status: 502 })) : { error: "Google gateway not reachable", status: 502 }; return [j]; }
  let setCookie = null;
  if(p.op !== "supplierInfo" && p.op !== "supplierUpload"){
    let email = null; const g = await googleEmail(p.token);
    if(g) email = g.email; else email = unsign(cookieOf(req));
    if(!email) return [{ error: "sign in again", status: 401, gv: GW_VERSION }];
    if(!p.token) p.token = "session:" + crypto.randomBytes(12).toString("hex");
    vouch(p.token, email);
    if(KEY) setCookie = `mt_s=${sign(email, Date.now() + DAYS * 864e5)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
  }
  ctx.__req = { postData: { contents: JSON.stringify(p) } };
  const out = vm.runInContext("doPost(__req)", ctx);
  let j; try{ j = JSON.parse(out.getContent()); }catch(_){ j = { error: "server error", status: 500 }; }
  if(j.status === 401 || j.status === 403) setCookie = null;
  return [j, setCookie];
}

/* ---- the app's own files (index.html, sw.js, assets, vendor …) ---- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".traineddata": "application/octet-stream", ".gz": "application/gzip" };
const PUBLIC = /^\/(index\.html|sw\.js|upload\.html|manifest\.webmanifest|(assets|vendor)\/[A-Za-z0-9._\/-]+)$/;
function serveStatic(req, res, url){
  let p = url.pathname === "/" ? "/index.html" : url.pathname;
  if(!PUBLIC.test(p) || p.includes("..")) { res.writeHead(404); return res.end("not found"); }
  const f = path.join(APP, p); fs.stat(f, (e, st) => { if(e || !st.isFile()){ res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": /\/(index\.html|sw\.js)$/.test(p) ? "no-cache" : "public, max-age=3600", "X-Content-Type-Options": "nosniff" });
    fs.createReadStream(f).pipe(res); });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if(req.method === "POST" && url.pathname === "/gw"){
    let n = 0; const parts = [];
    req.on("data", c => { n += c.length; if(n > MAX_BODY){ res.writeHead(413); res.end(); req.destroy(); } else parts.push(c); });
    req.on("end", async () => { if(res.writableEnded) return; let j, ck;
      try{ [j, ck] = await gw(req, Buffer.concat(parts).toString("utf8")); }catch(e){ j = { error: String(e && e.message || e), status: 500 }; }
      const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }; if(ck) h["Set-Cookie"] = ck;
      res.writeHead(200, h); res.end(JSON.stringify(j)); });
    return;
  }
  if(req.method === "POST" && url.pathname === "/signout"){ res.writeHead(200, { "Set-Cookie": "mt_s=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict" }); return res.end("{}"); }
  if(req.method === "GET" && url.pathname === "/health"){ res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ app: "MY TOOL server", ok: true, gv: GW_VERSION })); }
  if(req.method === "GET") return serveStatic(req, res, url);
  res.writeHead(405); res.end();
});
if(require.main === module) server.listen(Number(process.env.PORT || 3000), () => console.log("MY TOOL server on", process.env.PORT || 3000));
module.exports = { server, gas, ctx };
