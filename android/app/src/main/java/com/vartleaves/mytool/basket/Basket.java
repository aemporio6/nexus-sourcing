package com.vartleaves.mytool.basket;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** The basket: things kept on the phone until they are handed to MY TOOL. Nothing leaves the phone from here by itself. */
final class Basket {
    static final String TOOL_URL = "https://mytool.vartleaves.com/";
    static final String AUTH = "com.vartleaves.mytool.basket.files";
    static final String CH = "basket";
    static final int NOTE_ID = 1;
    static final long MAX_BYTES = 25L * 1024 * 1024;

    private Basket() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("basket", Context.MODE_PRIVATE); }
    static boolean quiet(Context c) { return prefs(c).getBoolean("quiet", false); }
    static void setQuiet(Context c, boolean q) { prefs(c).edit().putBoolean("quiet", q).apply(); }
    static String workingOn(Context c) { return prefs(c).getString("working", ""); }
    static void setWorkingOn(Context c, String s) { prefs(c).edit().putString("working", s == null ? "" : s.trim()).apply(); }

    static File dir(Context c) { File d = new File(c.getFilesDir(), "basket"); if (!d.exists()) d.mkdirs(); return d; }
    private static File index(Context c) { return new File(c.getFilesDir(), "basket.json"); }

    static synchronized JSONArray items(Context c) {
        try {
            File f = index(c);
            if (!f.exists()) return new JSONArray();
            byte[] b = new byte[(int) f.length()];
            try (InputStream in = new java.io.FileInputStream(f)) { int o = 0, n; while (o < b.length && (n = in.read(b, o, b.length - o)) > 0) o += n; }
            return new JSONArray(new String(b, StandardCharsets.UTF_8));
        } catch (Exception e) { return new JSONArray(); }
    }

    private static synchronized void save(Context c, JSONArray a) {
        try (OutputStream out = new FileOutputStream(index(c))) { out.write(a.toString().getBytes(StandardCharsets.UTF_8)); } catch (Exception ignored) { }
        notifyBasket(c);
        BasketWidget.refresh(c);
    }

    static int waiting(Context c) { JSONArray a = items(c); int n = 0; for (int i = 0; i < a.length(); i++) if (!a.optJSONObject(i).optBoolean("sent")) n++; return n; }

    static void addText(Context c, String text, String from) { addText(c, text, from, workingOn(c), ""); }

    /** Orders received from MY TOOL (short names only, e.g. "074 · F42 · Window Handle"), for the panel's list. */
    static ArrayList<String> orders(Context c) {
        ArrayList<String> l = new ArrayList<>();
        try { JSONArray a = new JSONArray(prefs(c).getString("orders", "[]")); for (int i = 0; i < a.length(); i++) l.add(a.optString(i)); } catch (Exception ignored) { }
        return l;
    }
    static long ordersAt(Context c) { return prefs(c).getLong("ordersAt", 0); }
    static int setOrders(Context c, String json) {
        try { JSONArray a = new JSONArray(json), b = new JSONArray(); for (int i = 0; i < a.length() && i < 200; i++) { String s = a.optString(i, "").trim(); if (!s.isEmpty() && s.length() <= 120) b.put(s); }
            prefs(c).edit().putString("orders", b.toString()).putLong("ordersAt", System.currentTimeMillis()).apply(); return b.length();
        } catch (Exception e) { return -1; }
    }

    /** A picture this app made itself (the screen), already inside the basket folder. */
    static void addOwnFile(Context c, File f, String name, String forWhat, String kind) {
        try { JSONArray a = items(c); JSONObject o = new JSONObject(); o.put("kind", "file"); o.put("path", f.getAbsolutePath()); o.put("name", name); o.put("mime", "image/png"); o.put("size", f.length()); o.put("at", System.currentTimeMillis()); o.put("from", "screen"); o.put("for", forWhat == null ? "" : forWhat.trim()); o.put("what", kind == null ? "" : kind); a.put(o); save(c, a); } catch (Exception ignored) { }
    }

    /** A file the app prepared (read / cut / converted on the phone), already inside the basket folder, with its type, order and kind. */
    static void addFileOf(Context c, File f, String name, String mime, String forWhat, String kind) {
        try { JSONArray a = items(c); JSONObject o = new JSONObject(); o.put("kind", "file"); o.put("path", f.getAbsolutePath()); o.put("name", name); o.put("mime", mime == null ? "application/octet-stream" : mime); o.put("size", f.length()); o.put("at", System.currentTimeMillis()); o.put("from", "file"); o.put("for", forWhat == null ? "" : forWhat.trim()); o.put("what", kind == null ? "" : kind); a.put(o); save(c, a); } catch (Exception ignored) { }
    }

    static void addText(Context c, String text, String from, String forWhat, String kind) {
        if (text == null || text.trim().isEmpty()) return;
        try {
            JSONArray a = items(c);
            JSONObject o = new JSONObject(); o.put("kind", "text"); o.put("text", text.trim()); o.put("at", System.currentTimeMillis()); o.put("from", from == null ? "" : from); o.put("for", forWhat == null ? "" : forWhat.trim()); o.put("what", kind == null ? "" : kind);
            a.put(o); save(c, a);
        } catch (Exception ignored) { }
    }

    /** Copies the shared file into the basket. Returns null when done, or a plain reason when it could not be kept. */
    static String addFile(Context c, Uri u, String from) {
        try {
            ContentResolver cr = c.getContentResolver();
            String name = null; long size = -1;
            try (Cursor q = cr.query(u, null, null, null, null)) {
                if (q != null && q.moveToFirst()) {
                    int ni = q.getColumnIndex(OpenableColumns.DISPLAY_NAME), si = q.getColumnIndex(OpenableColumns.SIZE);
                    if (ni >= 0) name = q.getString(ni);
                    if (si >= 0 && !q.isNull(si)) size = q.getLong(si);
                }
            } catch (Exception ignored) { }
            String mime = cr.getType(u); if (mime == null) mime = "application/octet-stream";
            if (name == null || name.trim().isEmpty()) { String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime); name = "shared-" + System.currentTimeMillis() + (ext != null ? "." + ext : ""); }
            name = name.replaceAll("[\\\\/:*?\"<>|\\n\\r]", "_");
            if (size > MAX_BYTES) return name + " is bigger than 25 MB — put it in Drive and share its link instead";
            File f = new File(dir(c), System.currentTimeMillis() + "_" + name);
            long total = 0;
            try (InputStream in = cr.openInputStream(u); OutputStream out = new FileOutputStream(f)) {
                if (in == null) return name + " could not be opened";
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) { total += n; if (total > MAX_BYTES) { out.close(); f.delete(); return name + " is bigger than 25 MB — put it in Drive and share its link instead"; } out.write(buf, 0, n); }
            }
            JSONArray a = items(c);
            JSONObject o = new JSONObject(); o.put("kind", "file"); o.put("path", f.getAbsolutePath()); o.put("name", name); o.put("mime", mime); o.put("size", total); o.put("at", System.currentTimeMillis()); o.put("from", from == null ? "" : from); o.put("for", workingOn(c));
            a.put(o); save(c, a);
            return null;
        } catch (Exception e) { return "A file could not be kept: " + e.getMessage(); }
    }

    static void remove(Context c, int ix) {
        JSONArray a = items(c), b = new JSONArray();
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (i == ix) { String p = o.optString("path", ""); if (!p.isEmpty()) new File(p).delete(); } else b.put(o); }
        save(c, b);
    }

    static void clear(Context c, boolean onlySent) {
        JSONArray a = items(c), b = new JSONArray();
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (onlySent && !o.optBoolean("sent")) { b.put(o); continue; } String p = o.optString("path", ""); if (!p.isEmpty()) new File(p).delete(); }
        save(c, b);
    }

    private static void markSent(Context c) {
        try { JSONArray a = items(c); for (int i = 0; i < a.length(); i++) a.optJSONObject(i).put("sent", true); save(c, a); } catch (Exception ignored) { }
    }

    /** The newest picture whose name or folder says "screenshot", not older than maxAgeSec, copied into the basket folder. Null when there is none (or pictures are not allowed). */
    static File lastScreenshot(Context c, int maxAgeSec) {
        try {
            String perm = Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE;
            if (c.checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) return null;
            Uri base = android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI; Uri found = null;
            try (Cursor q = c.getContentResolver().query(base, new String[]{"_id", "_display_name", "date_added", Build.VERSION.SDK_INT >= 29 ? "relative_path" : "_display_name"}, null, null, "date_added DESC")) {
                int n = 0; long now = System.currentTimeMillis() / 1000;
                while (q != null && q.moveToNext() && n++ < 8) { if (now - q.getLong(2) > maxAgeSec) break; String nm = String.valueOf(q.getString(1)).toLowerCase(), pa = String.valueOf(q.getString(3)).toLowerCase(); if (nm.contains("screenshot") || pa.contains("screenshot")) { found = android.content.ContentUris.withAppendedId(base, q.getLong(0)); break; } }
            }
            if (found == null) return null;
            File f = new File(dir(c), "screen-" + System.currentTimeMillis() + ".png");
            try (InputStream in = c.getContentResolver().openInputStream(found); OutputStream out = new FileOutputStream(f)) { byte[] b = new byte[65536]; int n; while (in != null && (n = in.read(b)) > 0) out.write(b, 0, n); }
            if (f.length() == 0) { f.delete(); return null; }
            return f;
        } catch (Exception e) { return null; }
    }

    /** Takes what MY TOOL hands over (mytoolbasket://link?u=&g=&d=  or  mytoolbasket://orders?d=) and says in plain words what happened. */
    static String applyLink(Context c, Uri u) {
        try {
            if (u == null || !"mytoolbasket".equals(u.getScheme())) return "That is not a MY TOOL connect code";
            String d = u.getQueryParameter("d"); int n = d == null ? -1 : setOrders(c, d);
            if ("link".equals(u.getHost())) {
                String tok = u.getQueryParameter("u"), gid = u.getQueryParameter("g");
                boolean ok = tok != null && gid != null && tok.matches("[A-Za-z0-9_-]{24,80}") && gid.matches("[A-Za-z0-9_-]{20,120}");
                if (!ok) return "The code from MY TOOL was not complete — press Connect in MY TOOL again";
                prefs(c).edit().putString("tok", tok).putString("gid", gid).putBoolean("linkOk", true).putLong("linkAt", System.currentTimeMillis()).apply();
                if (waiting(c) > 0) deliver(c, null);
                return "Connected to MY TOOL ✓" + (waiting(c) > 0 ? " · sending what waits" : "") + (n >= 0 ? " · " + n + " orders received" : "");
            }
            return n >= 0 ? n + " orders received from MY TOOL (this does not connect the phone — use “Connect this phone” for that)" : "The list from MY TOOL could not be read";
        } catch (Exception e) { return "The code from MY TOOL could not be read"; }
    }

    static boolean linked(Context c) { return !prefs(c).getString("tok", "").isEmpty() && !prefs(c).getString("gid", "").isEmpty(); }
    interface Checked { void checked(boolean ok, String text); }
    /** Asks MY TOOL whether the phone's link is still on (the gateway answers only "yes, it is on" — it reads nothing else). */
    static void check(Context ctx, Checked cb) {
        final Context c = ctx.getApplicationContext(); final Handler main = new Handler(android.os.Looper.getMainLooper());
        if (!linked(c)) { cb.checked(false, "not connected"); return; }
        new Thread(() -> { boolean ok = false; String t;
            try { JSONObject r = new JSONObject(post(prefs(c).getString("gid", ""), new JSONObject().put("op", "supplierInfo").put("tok", prefs(c).getString("tok", ""))));
                ok = r.optBoolean("ok"); t = ok ? "checked " + android.text.format.DateFormat.format("HH:mm", System.currentTimeMillis()) : r.optBoolean("expired") ? "the link has expired — press Connect again" : "the link was switched off in MY TOOL — press Connect again";
                prefs(c).edit().putBoolean("linkOk", ok).putLong("linkAt", System.currentTimeMillis()).apply();
                /* the short brief MY TOOL keeps for this phone (4 Dec 2026): open orders, what is left to pay, next step */
                JSONObject br = ok ? r.optJSONObject("brief") : null;
                if (br != null) { prefs(c).edit().putString("brief", br.toString()).putLong("briefAt", System.currentTimeMillis()).apply();
                    JSONArray bo = br.optJSONArray("orders"), names = new JSONArray(); if (bo != null) for (int i = 0; i < bo.length(); i++) { JSONObject o = bo.optJSONObject(i); if (o != null && !o.optString("t").isEmpty()) names.put(o.optString("t")); }
                    if (names.length() > 0) setOrders(c, names.toString()); }
            } catch (Exception e) { t = "could not reach MY TOOL just now (no internet?) — still connected"; ok = true; }
            final boolean fo = ok; final String ft = t; main.post(() -> cb.checked(fo, ft)); }).start();
    }

    /** The brief as lines for the main screen ("" when MY TOOL has not sent one yet). */
    static String briefText(Context c) {
        try { String raw = prefs(c).getString("brief", ""); if (raw.isEmpty()) return ""; JSONObject b = new JSONObject(raw); StringBuilder sb = new StringBuilder();
            if (!b.optString("owe").isEmpty()) sb.append("Still to pay suppliers: ").append(b.optString("owe")).append("\n");
            JSONArray a = b.optJSONArray("orders"); int shown = 0;
            if (a != null) for (int i = 0; i < a.length() && shown < 12; i++) { JSONObject o = a.optJSONObject(i); if (o == null) continue; String left = o.optString("left"), nx = o.optString("next");
                if (left.isEmpty() && nx.isEmpty()) continue; shown++; sb.append("\n").append(o.optString("t")); if (!left.isEmpty()) sb.append("\n   to pay ").append(left); if (!nx.isEmpty()) sb.append("\n   next: ").append(nx); }
            sb.append("\n\nfrom MY TOOL ").append(android.text.format.DateFormat.format("d MMM HH:mm", prefs(c).getLong("briefAt", 0)));
            return sb.toString().trim();
        } catch (Exception e) { return ""; } }

    static void unlink(Context c) { prefs(c).edit().remove("tok").remove("gid").apply(); }

    private static String post(String gid, JSONObject body) throws Exception {
        java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL("https://script.google.com/macros/s/" + gid + "/exec").openConnection();
        h.setInstanceFollowRedirects(false); h.setConnectTimeout(20000); h.setReadTimeout(90000); h.setRequestMethod("POST"); h.setDoOutput(true);
        h.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
        try (OutputStream o = h.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        int code = h.getResponseCode();
        for (int hop = 0; hop < 4 && (code == 301 || code == 302 || code == 303 || code == 307); hop++) {
            String loc = h.getHeaderField("Location"); h.disconnect(); if (loc == null) break;
            h = (java.net.HttpURLConnection) new java.net.URL(loc).openConnection(); h.setInstanceFollowRedirects(false); h.setConnectTimeout(20000); h.setReadTimeout(90000);
            code = h.getResponseCode();
        }
        InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
        if (in != null) while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        h.disconnect();
        return new String(bo.toByteArray(), StandardCharsets.UTF_8);
    }

    interface Done { void done(int sent, int failed, String why); }

    /** Sends what waits straight into MY TOOL's inbox (the company data's upload door). MY TOOL does not open.
     *  Runs off the main thread; each thing is marked as sent only after MY TOOL answered "received". */
    static void deliver(Context ctx, Done cb) {
        final Context c = ctx.getApplicationContext();
        final Handler main = new Handler(android.os.Looper.getMainLooper());
        new Thread(() -> {
            int sent = 0, failed = 0; String why = "";
            String tok = prefs(c).getString("tok", ""), gid = prefs(c).getString("gid", "");
            JSONArray a = items(c);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i); if (o == null || o.optBoolean("sent")) continue;
                try {
                    String f = o.optString("for", ""), what = o.optString("what", "");
                    JSONObject b = new JSONObject(); b.put("op", "supplierUpload"); b.put("tok", tok); b.put("kind", what);
                    String head = (f.isEmpty() ? "" : "For " + f) + (what.isEmpty() ? "" : (f.isEmpty() ? "" : " · ") + what);
                    if ("file".equals(o.optString("kind"))) {
                        File file = new File(o.optString("path")); if (!file.exists()) { o.put("sent", true); continue; }
                        byte[] bytes = new byte[(int) file.length()];
                        try (InputStream in = new java.io.FileInputStream(file)) { int off = 0, n; while (off < bytes.length && (n = in.read(bytes, off, bytes.length - off)) > 0) off += n; }
                        b.put("name", o.optString("name", file.getName())); b.put("mime", o.optString("mime", "application/octet-stream")); b.put("b64", android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)); b.put("note", head);
                    } else {
                        String t = o.optString("text"); String first = t.replaceAll("[\\s]+", " ").trim(); if (first.length() > 40) first = first.substring(0, 40);
                        b.put("name", ("NOTE " + (f.isEmpty() ? "" : f.replaceAll("[^A-Za-z0-9 ]", " ").trim() + " ") + first).replaceAll("[\\\\/:*?\"<>|]", "_").trim() + ".txt"); b.put("mime", "text/plain");
                        b.put("b64", android.util.Base64.encodeToString(((head.isEmpty() ? "" : head + "\n") + t + "\n").getBytes(StandardCharsets.UTF_8), android.util.Base64.NO_WRAP));
                        String note = (head.isEmpty() ? "" : head + ": ") + t.replaceAll("[\\s]+", " "); b.put("note", note.length() > 290 ? note.substring(0, 290) : note);
                    }
                    JSONObject r = new JSONObject(post(gid, b));
                    if (r.optBoolean("ok")) { o.put("sent", true); o.remove("err"); sent++; }
                    else { failed++; why = r.optString("error", "MY TOOL did not accept it"); o.put("err", why); }
                } catch (Exception e) { failed++; why = "No connection to MY TOOL — it stays in the basket"; try { o.put("err", why); } catch (Exception ignored) { } }
            }
            save(c, a);
            final int s = sent, f = failed; final String w = why;
            main.post(() -> { if (cb != null) cb.done(s, f, w); });
        }).start();
    }

    /** One call for every "Send": straight into MY TOOL when the phone is connected, else through the phone's Share. */
    static void sendAny(Context ctx) {
        final Context c = ctx.getApplicationContext();
        if (!linked(c)) { android.widget.Toast.makeText(c, "Kept in the basket — this phone is not connected yet. Open MY TOOL Basket and press “Connect to MY TOOL”; then everything waiting goes by itself.", android.widget.Toast.LENGTH_LONG).show(); return; }
        android.widget.Toast.makeText(c, "Sending to MY TOOL…", android.widget.Toast.LENGTH_SHORT).show();
        deliver(c, (s, f, w) -> android.widget.Toast.makeText(c, f == 0 ? (s == 1 ? "Sent to MY TOOL ✓" : s + " sent to MY TOOL ✓") : (s > 0 ? s + " sent · " : "") + f + " not sent: " + w, android.widget.Toast.LENGTH_LONG).show());
    }

    /** Hands everything that waits to MY TOOL (the installed web app), or to the phone's share list when it cannot be found. */
    static boolean send(Context c) {
        JSONArray a = items(c);
        ArrayList<Uri> files = new ArrayList<>(); StringBuilder text = new StringBuilder(); String mime = null;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i); if (o.optBoolean("sent")) continue;
            String f = o.optString("for", ""); String what = o.optString("what", "");
            if (!what.isEmpty()) f = f.isEmpty() ? what : f + " · " + what;
            if ("file".equals(o.optString("kind"))) {
                File file = new File(o.optString("path")); if (!file.exists()) continue;
                files.add(FileProvider.getUriForFile(c, AUTH, file));
                String m = o.optString("mime", "*/*"); mime = mime == null ? m : (mime.equals(m) ? mime : "*/*");
                if (!f.isEmpty() && text.indexOf("For " + f) < 0) text.append(text.length() > 0 ? "\n" : "").append("For ").append(f);
            } else {
                if (text.length() > 0) text.append("\n\n");
                if (!f.isEmpty()) text.append("For ").append(f).append(": ");
                text.append(o.optString("text"));
            }
        }
        if (files.isEmpty() && text.length() == 0) return false;
        Intent i;
        if (files.size() > 1) { i = new Intent(Intent.ACTION_SEND_MULTIPLE); i.setType(mime == null ? "*/*" : mime); i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, files); }
        else { i = new Intent(Intent.ACTION_SEND); if (files.size() == 1) { i.setType(mime); i.putExtra(Intent.EXTRA_STREAM, files.get(0)); } else i.setType("text/plain"); }
        if (text.length() > 0) i.putExtra(Intent.EXTRA_TEXT, text.toString());
        if (!files.isEmpty()) {
            ClipData cd = ClipData.newRawUri("MY TOOL basket", files.get(0));
            for (int k = 1; k < files.size(); k++) cd.addItem(new ClipData.Item(files.get(k)));
            i.setClipData(cd); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        ResolveInfo tool = findTool(c, i);
        Intent go;
        if (tool != null) { go = i; go.setClassName(tool.activityInfo.packageName, tool.activityInfo.name); }
        else go = Intent.createChooser(i, "Choose MY TOOL in this list");
        go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(go); } catch (Exception e) { return false; }
        markSent(c);
        return true;
    }

    /** The installed MY TOOL web app shows up in the share list under the name "MY TOOL". */
    static ResolveInfo findTool(Context c, Intent i) {
        try {
            PackageManager pm = c.getPackageManager();
            List<ResolveInfo> l = pm.queryIntentActivities(i, 0);
            for (ResolveInfo r : l) {
                if (r.activityInfo == null || c.getPackageName().equals(r.activityInfo.packageName)) continue;
                String label = String.valueOf(r.loadLabel(pm)).trim();
                if (label.equalsIgnoreCase("MY TOOL")) return r;
            }
        } catch (Exception ignored) { }
        return null;
    }

    static void openTool(Context c) {
        try { c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(TOOL_URL)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
    }

    /** One quiet line in the notification shade while something waits: Send · Clear. No sound, no pop-up. */
    static void notifyBasket(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int n = waiting(c);
            if (n == 0) { nm.cancel(NOTE_ID); return; }
            NotificationChannel ch = new NotificationChannel(CH, "Basket", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false); nm.createNotificationChannel(ch);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent open = PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class), fl);
            PendingIntent send = linked(c) ? PendingIntent.getBroadcast(c, 4, new Intent(c, ActionReceiver.class).setAction("send"), fl) : PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class).putExtra("send", true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), fl);
            PendingIntent clear = PendingIntent.getBroadcast(c, 3, new Intent(c, ActionReceiver.class).setAction("clear"), fl);
            String w = workingOn(c);
            Notification.Builder b = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(n + (n == 1 ? " thing" : " things") + " in the basket")
                    .setContentText(w.isEmpty() ? "Tap Send when you are ready" : "Working on " + w)
                    .setContentIntent(open).setOnlyAlertOnce(true).setOngoing(false)
                    .addAction(new Notification.Action.Builder(null, "Send to MY TOOL", send).build())
                    .addAction(new Notification.Action.Builder(null, "Clear", clear).build());
            if (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) nm.notify(NOTE_ID, b.build());
        } catch (Exception ignored) { }
    }
}
