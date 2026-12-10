package com.vartleaves.mytool.basket;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Log;
import android.view.accessibility.AccessibilityNodeInfo;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** "This is a PDF — pick it up?": finds file names written on the screen (WhatsApp, WeChat, Files…) and the file itself on the phone.
 *  Android does not let one app copy another app's file, so the name on the screen is used to find the same file in
 *  Downloads / Documents / WhatsApp's folders (needs "All files access", given once by the owner). */
final class FileFind {
    private FileFind() { }

    static final Pattern NAME = Pattern.compile("([\\p{L}\\p{N}_\\-()\\[\\].,&'+# ]{1,120}\\.(pdf|docx?|xlsx?|csv|jpe?g|png|webp|heic|txt|zip))(?![\\p{L}\\p{N}])", Pattern.CASE_INSENSITIVE);

    /** file names written in a piece of text */
    static ArrayList<String> namesIn(CharSequence text) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        if (text == null) return new ArrayList<>();
        Matcher m = NAME.matcher(text);
        while (m.find() && out.size() < 4) { String n = m.group(1).trim(); if (n.length() >= 5 && !n.startsWith(".")) out.add(n); }
        return new ArrayList<>(out);
    }

    static final Pattern DOCWORDS = Pattern.compile("(?i)\\b(pdf|docx?|xlsx?|csv|excel|word|document|\\d+\\s*pages?|\\d+(\\.\\d+)?\\s*(kb|mb))\\b");
    /** does the pressed item look like a file (PDF / pages / kB…), even when its name has no ending */
    static boolean looksLikeFile(AccessibilityNodeInfo source) { return source != null && (DOCWORDS.matcher(textsOf(source, 5)).find() || (source.getParent() != null && DOCWORDS.matcher(textsOf(source.getParent(), 5)).find())); }
    /** words of the pressed item that may be the file's title (WhatsApp often hides ".pdf") */
    static ArrayList<String> hints(AccessibilityNodeInfo source) {
        if (source == null) return new ArrayList<>(); ArrayList<String> h = hintsText(textsOf(source, 5)); if (h.isEmpty() && source.getParent() != null) h = hintsText(textsOf(source.getParent(), 5)); return h;
    }
    static ArrayList<String> hintsText(String all) {
        ArrayList<String> out = new ArrayList<>();
        for (String l : all.split("\n")) { String t = l.replace("…", "").replace("...", "").trim();
            if (t.length() < 3 || t.length() > 120 || DOCWORDS.matcher(t).matches() || t.matches("(?i)[\\d:.\\s]+(am|pm)?") || t.matches("(?i).*\\b(\\d+\\s*pages?|kb|mb)\\b.*") && t.length() < 30) continue;
            if (!out.contains(t) && out.size() < 6) out.add(t); }
        return out;
    }
    private static String norm(String x) { return x == null ? "" : x.toLowerCase(Locale.ROOT).replaceAll("\\.(pdf|docx?|xlsx?|csv|jpe?g|png|webp|heic|txt|zip)$", "").replaceAll("[^\\p{L}\\p{N}]", ""); }
    static final Pattern EXT = Pattern.compile("(?i).*\\.(pdf|docx?|xlsx?|csv|jpe?g|png|webp|heic|txt|zip)$");
    /** newest files in Downloads / WhatsApp / Documents (documents and pictures) */
    static ArrayList<File> recent(int max) {
        ArrayList<File> all = new ArrayList<>(); int looked = 0;
        for (File root : roots()) { ArrayDeque<File> q = new ArrayDeque<>(); ArrayDeque<Integer> dq = new ArrayDeque<>(); q.add(root); dq.add(0);
            while (!q.isEmpty() && looked < 30000) { File dir = q.poll(); int d = dq.poll(); File[] fs = dir.listFiles(); if (fs == null) continue;
                for (File f : fs) { looked++; if (f.isDirectory()) { if (d < 3 && !f.getName().startsWith(".")) { q.add(f); dq.add(d + 1); } } else if (EXT.matcher(f.getName()).matches() && !all.contains(f)) all.add(f); } } }
        all.sort((a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        while (all.size() > max) all.remove(all.size() - 1); return all;
    }
    /** best file for the words seen on the pressed item */
    static File byHints(ArrayList<String> hs) {
        if (hs == null || hs.isEmpty()) return null; File best = null; int bestScore = 0;
        for (File f : recent(300)) { String n = norm(f.getName()); if (n.isEmpty()) continue;
            for (String h : hs) { String k = norm(h); if (k.length() < 4) continue;
                int sc = n.equals(k) ? 100 : n.startsWith(k) || k.startsWith(n) ? 80 : n.contains(k) || k.contains(n) ? 60 : 0;
                if (sc > bestScore) { bestScore = sc; best = f; } } }
        Log.i("MTStudy", "hints " + hs + " → " + (best == null ? "none" : best.getName() + " (" + bestScore + ")"));
        return best;
    }

    /** file names on the screen: the long-pressed / selected item first, then anything else visible */
    static ArrayList<String> namesOnScreen(AccessibilityNodeInfo source, AccessibilityNodeInfo root) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        if (source != null) out.addAll(namesIn(textsOf(source, 4)));
        if (root != null && out.size() < 2) {
            StringBuilder sel = new StringBuilder(), all = new StringBuilder();
            walk(root, 0, sel, all);
            out.addAll(namesIn(sel)); if (out.isEmpty()) out.addAll(namesIn(all));
        }
        ArrayList<String> l = new ArrayList<>(out); while (l.size() > 2) l.remove(l.size() - 1); return l;
    }
    private static String textsOf(AccessibilityNodeInfo n, int depth) {
        StringBuilder sb = new StringBuilder(); collect(n, depth, sb); return sb.toString();
    }
    private static void collect(AccessibilityNodeInfo n, int depth, StringBuilder sb) {
        if (n == null || depth < 0 || sb.length() > 4000) return;
        if (n.getText() != null) sb.append(n.getText()).append('\n');
        if (n.getContentDescription() != null) sb.append(n.getContentDescription()).append('\n');
        for (int i = 0; i < n.getChildCount() && i < 40; i++) { try { collect(n.getChild(i), depth - 1, sb); } catch (Exception ignored) { } }
    }
    private static int seen;
    private static void walk(AccessibilityNodeInfo n, int depth, StringBuilder sel, StringBuilder all) {
        if (depth == 0) seen = 0;
        if (n == null || depth > 25 || ++seen > 600 || all.length() > 20000) return;
        String t = (n.getText() == null ? "" : n.getText().toString()) + "\n" + (n.getContentDescription() == null ? "" : n.getContentDescription().toString()) + "\n";
        all.append(t);
        if (n.isSelected() || n.isChecked() || n.isAccessibilityFocused()) sel.append(textsOf(n, 4));
        for (int i = 0; i < n.getChildCount() && i < 80; i++) { try { walk(n.getChild(i), depth + 1, sel, all); } catch (Exception ignored) { } }
    }

    static boolean canRead() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return true;
    }

    /** where phones keep received and downloaded files */
    static ArrayList<File> roots() {
        File s = Environment.getExternalStorageDirectory(); ArrayList<File> r = new ArrayList<>();
        String[] p = {"Download", "Documents",
                "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents", "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Images",
                "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/WhatsApp Business Documents", "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/WhatsApp Business Images",
                "WhatsApp/Media/WhatsApp Documents", "WhatsApp/Media/WhatsApp Images",
                "Download/WeiXin", "Download/WeChat", "Pictures", "DCIM/Screenshots", "Pictures/Screenshots", "Telegram"};
        for (String x : p) { File f = new File(s, x); if (f.isDirectory()) r.add(f); }
        return r;
    }

    /** the newest file with this name (or "name (1).pdf" / "name-1.pdf" as apps rename copies) */
    static File find(String name) {
        if (name == null || name.isEmpty()) return null;
        String want = name.toLowerCase(Locale.ROOT).trim();
        int dot = want.lastIndexOf('.'); String base = dot > 0 ? want.substring(0, dot) : want, ext = dot > 0 ? want.substring(dot) : "";
        File best = null; int looked = 0;
        for (File root : roots()) {
            ArrayDeque<File[]> q = new ArrayDeque<>(); q.add(new File[]{root}); ArrayDeque<Integer> dq = new ArrayDeque<>(); dq.add(0);
            while (!q.isEmpty() && looked < 30000) {
                File dir = q.poll()[0]; int d = dq.poll(); File[] fs = dir.listFiles(); if (fs == null) continue;
                for (File f : fs) {
                    looked++;
                    if (f.isDirectory()) { if (d < 4 && !f.getName().startsWith(".")) { q.add(new File[]{f}); dq.add(d + 1); } continue; }
                    String n = f.getName().toLowerCase(Locale.ROOT);
                    boolean hit = n.equals(want) || (n.endsWith(ext) && n.startsWith(base) && n.substring(base.length(), n.length() - ext.length()).matches("\\s*[-_ ]?\\(?\\d{1,3}\\)?"));
                    if (hit && (best == null || f.lastModified() > best.lastModified())) best = f;
                }
            }
        }
        Log.i("MTStudy", "find '" + name + "' → " + (best == null ? "not found" : best.getAbsolutePath()) + " (looked at " + looked + ")");
        return best;
    }

    /** pick the file up and read it; tells plainly what is missing when it cannot */
    static void take(Context c, String name) { take(c, name, null); }
    static void take(Context c, String name, ArrayList<String> hs) {
        if (!canRead()) { c.startActivity(new Intent(c, MainActivity.class).putExtra("askFiles", name == null ? "" : name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return; }
        new Thread(() -> {
            File f0 = name == null || name.isEmpty() ? null : find(name);
            final File f = f0 != null ? f0 : byHints(hs);
            android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
            h.post(() -> {
                if (f != null) {
                    ArrayList<Uri> us = new ArrayList<>(); us.add(Uri.fromFile(f));
                    c.startActivity(new Intent(c, StudyActivity.class).putParcelableArrayListExtra("uris", us).putExtra("pick", false).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } else {
                    /* not found by its name: show the newest files so the owner taps the right one (no system file list) */
                    c.startActivity(new Intent(c, StudyActivity.class).putExtra("recent", true).putExtra("pick", false).putExtra("why", name == null || name.isEmpty() ? "" : name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                }
            });
        }).start();
    }

    /** one-time question: allow reading files (opens Android's own switch for this app) */
    static void ask(android.app.Activity a, String name) {
        new AlertDialog.Builder(a).setTitle("Allow MY TOOL Basket to pick up files")
                .setMessage((name == null || name.isEmpty() ? "" : "To pick up “" + name + "”, ") + "MY TOOL Basket needs to look in Downloads and WhatsApp's folders for the file with that name.\n\nOn the next screen turn ON “Allow access to manage all files”, then come back. The app only opens a file when you tap it; nothing is sent by itself.")
                .setPositiveButton("Open the switch", (d, w) -> {
                    try { a.startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + a.getPackageName()))); }
                    catch (Exception e) { try { a.startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)); } catch (Exception ignored) { } }
                }).setNegativeButton("Not now", null).show();
    }
}
