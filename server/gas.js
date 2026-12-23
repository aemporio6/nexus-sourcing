/* MY TOOL server — the Google Apps Script services the gateway (tools/gateway.gs) uses, rebuilt on the server's own disk.
   The gateway's rules run unchanged; only where things are kept changes. Everything lives under one folder (MYTOOL_HOME). */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

function makeGas(home, opts){
  opts = opts || {};
  const OWNER = (opts.owner || "vartleaves.data@gmail.com").toLowerCase();
  fs.mkdirSync(path.join(home, "blobs"), { recursive: true });
  const IDX = path.join(home, "index.json"), PROPS = path.join(home, "props.json");
  let idx = fs.existsSync(IDX) ? JSON.parse(fs.readFileSync(IDX, "utf8")) : { items: {} };
  const save = () => { const t = IDX + ".tmp"; fs.writeFileSync(t, JSON.stringify(idx)); fs.renameSync(t, IDX); };
  const ROOT = "root";
  if(!idx.items[ROOT]){ idx.items[ROOT] = { t: "d", name: "My Drive", parent: null, at: new Date().toISOString() }; save(); }
  const newId = () => crypto.randomBytes(18).toString("base64url");
  const blobPath = id => path.join(home, "blobs", id);

  /* Apps Script byte arrays are signed (-128..127) */
  const toSigned = buf => Array.from(buf, b => b << 24 >> 24);
  const toBuf = x => Buffer.isBuffer(x) ? x : Array.isArray(x) ? Buffer.from(x.map(b => b & 255)) : Buffer.from(String(x), "utf8");

  function Iter(list){ let i = 0; return { hasNext: () => i < list.length, next: () => { if(i >= list.length) throw new Error("no more"); return list[i++]; } }; }
  function Blob(bytes, mime, name){ const b = toBuf(bytes); return { getBytes: () => toSigned(b), _buf: b, getDataAsString: () => b.toString("utf8"), getContentType: () => mime || "application/octet-stream", getName: () => name || "", setName(n){ name = n; return this; }, getAs(){ return this; } }; }
  const kids = (pid, t) => Object.keys(idx.items).filter(k => { const x = idx.items[k]; return x.parent === pid && x.t === t && !x.trashed; });

  function Owner(){ return { getEmail: () => OWNER }; }
  function FileObj(id){
    const it = () => { const x = idx.items[id]; if(!x) throw new Error("file not found"); return x; };
    return {
      getId: () => id, getName: () => it().name, setName(n){ it().name = n; save(); return this; },
      getDescription: () => it().desc || "", setDescription(d){ it().desc = String(d); it().up = new Date().toISOString(); save(); return this; },
      getMimeType: () => it().mime || "application/octet-stream", getSize: () => { try{ return fs.statSync(blobPath(id)).size; }catch(_){ return 0; } },
      getBlob: () => Blob(fs.readFileSync(blobPath(id)), it().mime, it().name),
      setContent(text){ fs.writeFileSync(blobPath(id) + ".tmp", String(text)); fs.renameSync(blobPath(id) + ".tmp", blobPath(id)); it().up = new Date().toISOString(); save(); return this; },
      getParents: () => Iter(it().parent ? [FolderObj(it().parent)] : []),
      moveTo(folder){ it().parent = folder.getId(); it().up = new Date().toISOString(); save(); return this; },
      makeCopy(name, folder){ const nid = newId(); fs.copyFileSync(blobPath(id), blobPath(nid)); idx.items[nid] = { ...it(), name: name || it().name, parent: folder ? folder.getId() : it().parent, at: new Date().toISOString(), up: new Date().toISOString() }; save(); return FileObj(nid); },
      getUrl: () => (opts.baseUrl || "") + "/files/" + id,
      getOwner: Owner, getLastUpdated: () => new Date(it().up || it().at), getDateCreated: () => new Date(it().at),
      getEditors: () => [], getViewers: () => [], addEditor(){ return this; }, addViewer(){ return this; }, removeEditor(){ return this; }, removeViewer(){ return this; }, setSharing(){ return this; },
      setTrashed(v){ it().trashed = !!v; save(); return this; }, isTrashed: () => !!it().trashed
    };
  }
  function FolderObj(id){
    const it = () => { const x = idx.items[id]; if(!x) throw new Error("folder not found"); return x; };
    return {
      getId: () => id, getName: () => it().name, getOwner: Owner, getParents: () => Iter(it().parent ? [FolderObj(it().parent)] : []),
      getFoldersByName: n => Iter(kids(id, "d").filter(k => idx.items[k].name === n).map(FolderObj)),
      getFilesByName: n => Iter(kids(id, "f").filter(k => idx.items[k].name === n).map(FileObj)),
      getFiles: () => Iter(kids(id, "f").map(FileObj)), getFolders: () => Iter(kids(id, "d").map(FolderObj)),
      createFolder(n){ const nid = newId(); idx.items[nid] = { t: "d", name: n, parent: id, at: new Date().toISOString() }; save(); return FolderObj(nid); },
      createFile(a, b, c){ let name, buf, mime; if(a && a._buf){ name = a.getName(); buf = a._buf; mime = a.getContentType(); } else { name = a; buf = Buffer.from(String(b == null ? "" : b), "utf8"); mime = c || "text/plain"; }
        const nid = newId(); fs.writeFileSync(blobPath(nid), buf); idx.items[nid] = { t: "f", name, parent: id, mime, at: new Date().toISOString(), up: new Date().toISOString() }; save(); return FileObj(nid); },
      getEditors: () => [], getViewers: () => [], addEditor(){ return this; }, addViewer(){ return this; }, removeEditor(){ return this; }, removeViewer(){ return this; }, setSharing(){ return this; },
      getUrl: () => "", getLastUpdated: () => new Date(it().up || it().at)
    };
  }
  const allByName = (n, t) => Object.keys(idx.items).filter(k => { const x = idx.items[k]; return x.t === t && x.name === n && !x.trashed; });
  const DriveApp = {
    Access: { PRIVATE: "PRIVATE", ANYONE_WITH_LINK: "ANYONE_WITH_LINK" }, Permission: { NONE: "NONE", VIEW: "VIEW", EDIT: "EDIT" },
    getRootFolder: () => FolderObj(ROOT),
    getFoldersByName: n => Iter(allByName(n, "d").map(FolderObj)),
    getFilesByName: n => Iter(allByName(n, "f").map(FileObj)),
    getFileById: id => { const x = idx.items[String(id)]; if(!x || x.t !== "f") throw new Error("No item with the given ID could be found"); return FileObj(String(id)); },
    getFolderById: id => { const x = idx.items[String(id)]; if(!x || x.t !== "d") throw new Error("No item with the given ID could be found"); return FolderObj(String(id)); },
    createFolder: n => FolderObj(ROOT).createFolder(n)
  };

  let props = fs.existsSync(PROPS) ? JSON.parse(fs.readFileSync(PROPS, "utf8")) : {};
  const PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] == null ? null : String(props[k]), setProperty(k, v){ props[k] = String(v); fs.writeFileSync(PROPS, JSON.stringify(props)); return this; }, getProperties: () => ({ ...props }) }) };
  const cache = new Map();
  const CacheService = { getScriptCache: () => ({ get: k => { const e = cache.get(k); if(!e) return null; if(e.until < Date.now()){ cache.delete(k); return null; } return e.v; }, put: (k, v, s) => { cache.set(k, { v: String(v), until: Date.now() + 1000 * Math.min(Number(s) || 600, 21600) }); }, remove: k => cache.delete(k) }) };
  /* one process, and every request runs to the end before the next one starts: the lock is always free */
  const LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {}, hasLock: () => true }) };

  function formatDate(d, tz, pat){
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz === "UTC" ? "UTC" : tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d).map(x => [x.type, x.value]));
    return pat.replace(/yyyy|MM|dd|HH|mm|ss/g, t => ({ yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second })[t]);
  }
  const Utilities = {
    DigestAlgorithm: { SHA_256: "sha256", SHA_1: "sha1", MD5: "md5" }, Charset: { UTF_8: "utf8" },
    computeDigest: (alg, v) => toSigned(crypto.createHash(alg).update(toBuf(v)).digest()),
    computeHmacSha256Signature: (v, k) => toSigned(crypto.createHmac("sha256", toBuf(k)).update(toBuf(v)).digest()),
    base64Encode: x => toBuf(x).toString("base64"), base64EncodeWebSafe: x => toBuf(x).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    base64Decode: s => toSigned(Buffer.from(String(s), "base64")), newBlob: (b, mime, name) => Blob(b, mime, name),
    getUuid: () => crypto.randomUUID(), formatDate, sleep: () => {}
  };
  const ContentService = { MimeType: { JSON: "application/json", TEXT: "text/plain" }, createTextOutput: t => ({ _t: t, setMimeType(){ return this; }, getContent(){ return this._t; } }) };
  /* Email is not sent from this server (owner's rule: no notifications). The one email the Owner sends by hand still goes through the Google gateway. */
  const MailApp = { sendEmail(){ throw new Error("email is not sent from the MY TOOL server"); } };
  const UrlFetchApp = { fetch(){ throw new Error("UrlFetchApp is not used on the MY TOOL server"); } };
  return { DriveApp, PropertiesService, CacheService, LockService, Utilities, ContentService, MailApp, UrlFetchApp, Logger: { log(){} }, _idx: () => idx };
}
module.exports = { makeGas };
