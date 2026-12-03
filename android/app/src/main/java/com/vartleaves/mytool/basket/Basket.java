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
    }

    static int waiting(Context c) { JSONArray a = items(c); int n = 0; for (int i = 0; i < a.length(); i++) if (!a.optJSONObject(i).optBoolean("sent")) n++; return n; }

    static void addText(Context c, String text, String from) {
        if (text == null || text.trim().isEmpty()) return;
        try {
            JSONArray a = items(c);
            JSONObject o = new JSONObject(); o.put("kind", "text"); o.put("text", text.trim()); o.put("at", System.currentTimeMillis()); o.put("from", from == null ? "" : from); o.put("for", workingOn(c));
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

    /** Hands everything that waits to MY TOOL (the installed web app), or to the phone's share list when it cannot be found. */
    static boolean send(Context c) {
        JSONArray a = items(c);
        ArrayList<Uri> files = new ArrayList<>(); StringBuilder text = new StringBuilder(); String mime = null;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i); if (o.optBoolean("sent")) continue;
            String f = o.optString("for", "");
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
            PendingIntent send = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class).putExtra("send", true).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), fl);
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
