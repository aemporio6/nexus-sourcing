package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.PDPage;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/** "A file → MY TOOL": choose one or more files (PDF, Word, Excel, CSV, pictures, screenshots), the app reads each one on the phone,
 *  says what it is and which order it fits — with the evidence — offers the right choices, lets you fix it (cut, rotate, smaller, pick
 *  PDF pages, page → picture, pictures → one PDF) and sends it as it is or changed, straight into MY TOOL. */
public class StudyActivity extends Activity {
    static final class Item { File file; String name, mime; Reader.Study st; Spinner kind, order; EditText note; LinearLayout card; boolean busy = true; }
    private final ArrayList<Item> items = new ArrayList<>();
    private LinearLayout list; private Button joinBtn;
    private static final int PICK = 41;
    private static final int INK = 0xFF16202B, MUTED = 0xFF5B6673, BLUE = 0xFF1F4E79;

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    private TextView text(String s, int sp, boolean bold, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color); if (bold) t.setTypeface(null, android.graphics.Typeface.BOLD); return t; }
    private Button btn(String s, View.OnClickListener l) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setOnClickListener(l); return b; }
    private LinearLayout.LayoutParams lp(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = dp(top); return p; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView sv = new ScrollView(this); sv.setBackgroundColor(Color.WHITE); sv.setFillViewport(true);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(16), dp(16), dp(16), dp(32)); sv.addView(root);
        root.addView(text("Files → MY TOOL", 22, true, INK));
        root.addView(text("The app reads each file here and suggests what it is and which order. Nothing goes to MY TOOL until you press Send.", 13, false, 0xFF5B6673));
        root.addView(text("Choose files. Each one is read on this phone: what it is, which order it fits and why. Fix it if you want, then send it as it is or changed.", 15, false, MUTED), lp(4));
        LinearLayout top = new LinearLayout(this); top.setOrientation(LinearLayout.HORIZONTAL);
        top.addView(btn("📄 Choose files", v -> pick()));
        joinBtn = btn("Pictures → one PDF", v -> joinPictures()); joinBtn.setVisibility(View.GONE); top.addView(joinBtn);
        top.addView(btn("Send all", v -> sendAll()));
        HorizontalScrollView hs = new HorizontalScrollView(this); hs.addView(top); root.addView(hs, lp(10));
        list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list, lp(8));
        setContentView(sv);
        ArrayList<Uri> in = new ArrayList<>(); Intent i = getIntent();
        ArrayList<Uri> l = i.getParcelableArrayListExtra("uris"); if (l != null) in.addAll(l);
        if (in.isEmpty() && i.getBooleanExtra("pick", true)) pick(); else for (Uri u : in) add(u);
        if (i.getBooleanExtra("recent", false)) showRecent(i.getStringExtra("why"));
    }

    private void pick() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*", "text/*", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword", "*/*"});
        try { startActivityForResult(i, PICK); } catch (Exception e) { Toast.makeText(this, "No file chooser on this phone", Toast.LENGTH_LONG).show(); }
    }
    @Override protected void onActivityResult(int req, int res, Intent d) {
        if (req == EDIT) { super.onActivityResult(req, res, d); Item it = editing; editing = null; if (res == RESULT_OK && it != null && editOut != null) replace(it, editOut, it.name.replaceAll("\\.[A-Za-z0-9]{2,5}$", "") + "-edited.png", "image/png"); return; }
        super.onActivityResult(req, res, d); if (req != PICK || res != RESULT_OK || d == null) { if (items.isEmpty()) finish(); return; }
        if (d.getClipData() != null) for (int k = 0; k < d.getClipData().getItemCount(); k++) add(d.getClipData().getItemAt(k).getUri()); else if (d.getData() != null) add(d.getData());
    }

    /** copy into the app (the original stays where it was), then study it */
    private void add(Uri u) {
        try {
            ContentResolver cr = getContentResolver(); String name = null;
            try (Cursor q = cr.query(u, null, null, null, null)) { if (q != null && q.moveToFirst()) { int ni = q.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (ni >= 0) name = q.getString(ni); } } catch (Exception ignored) { }
            if (name == null && u.getLastPathSegment() != null) name = u.getLastPathSegment();
            if (name == null) name = "file-" + System.currentTimeMillis(); name = name.replaceAll("[\\\\/:*?\"<>|\\n\\r]", "_");
            File dir = new File(getCacheDir(), "study"); dir.mkdirs(); File f = new File(dir, System.currentTimeMillis() + "_" + name);
            long total = 0; try (InputStream is = cr.openInputStream(u); OutputStream os = new FileOutputStream(f)) { byte[] buf = new byte[65536]; int n; while (is != null && (n = is.read(buf)) > 0) { total += n; if (total > Basket.MAX_BYTES) break; os.write(buf, 0, n); } }
            if (total > Basket.MAX_BYTES) { f.delete(); Toast.makeText(this, name + " is bigger than 25 MB — share its Drive link instead", Toast.LENGTH_LONG).show(); return; }
            Item it = new Item(); it.file = f; it.name = name; it.mime = cr.getType(u); items.add(it); drawCard(it); study(it);
        } catch (Exception e) { android.util.Log.w("MTStudy", "open " + u, e); Toast.makeText(this, "Could not open the file: " + e.getMessage(), Toast.LENGTH_LONG).show(); }
    }
    private void study(Item it) {
        it.busy = true; redraw(it);
        new Thread(() -> { Reader.Study s = Reader.study(this, it.file, it.name, it.mime);
            android.util.Log.i("MTStudy", it.name + " | " + s.type + " | kind " + s.kind + " " + s.kindScore + "% | text " + s.text.length() + " chars | pages " + s.pages + " | best " + (s.matches.isEmpty() ? "-" : s.matches.get(0).order + " " + s.matches.get(0).score + " " + s.matches.get(0).why) + (s.err.isEmpty() ? "" : " | err " + s.err));
            runOnUiThread(() -> { it.st = s; it.busy = false; redraw(it); updateJoin(); }); }).start();
    }
    /** the newest files of WhatsApp / Downloads / Documents — tap the right one (no system file list) */
    private void showRecent(String why) {
        new Thread(() -> { final ArrayList<File> fs = FileFind.recent(25); runOnUiThread(() -> {
            if (fs.isEmpty()) { toast("No files found in WhatsApp / Downloads. In WhatsApp tap the file once so it is saved, then try again."); if (items.isEmpty()) finish(); return; }
            String[] labels = new String[fs.size()]; boolean[] on = new boolean[fs.size()];
            java.text.SimpleDateFormat df = new java.text.SimpleDateFormat("d MMM HH:mm", java.util.Locale.getDefault());
            for (int k = 0; k < fs.size(); k++) { File f = fs.get(k); String where = f.getAbsolutePath().contains("WhatsApp") ? "WhatsApp" : f.getAbsolutePath().contains("Download") ? "Downloads" : f.getParentFile() != null ? f.getParentFile().getName() : "";
                labels[k] = f.getName() + "\n   " + where + " · " + df.format(new java.util.Date(f.lastModified())) + " · " + Math.max(1, f.length() / 1024) + " KB"; }
            on[0] = true;
            new android.app.AlertDialog.Builder(this).setTitle((why == null || why.isEmpty() ? "" : "“" + why + "” not found by name — ") + "newest files: tick the right one(s)")
                .setMultiChoiceItems(labels, on, (d, w, c) -> on[w] = c)
                .setPositiveButton("Read these", (d, w) -> { int n = 0; for (int k = 0; k < fs.size(); k++) if (on[k]) { add(Uri.fromFile(fs.get(k))); n++; } if (n == 0 && items.isEmpty()) finish(); })
                .setNegativeButton("Cancel", (d, w) -> { if (items.isEmpty()) finish(); }).setCancelable(false).show();
        }); }).start();
    }
    private void updateJoin() { int pics = 0; for (Item i : items) if (i.st != null && ("image".equals(i.st.typeKey) || "shot".equals(i.st.typeKey))) pics++; joinBtn.setVisibility(pics >= 2 ? View.VISIBLE : View.GONE); }

    private void drawCard(Item it) { it.card = new LinearLayout(this); it.card.setOrientation(LinearLayout.VERTICAL); it.card.setPadding(dp(12), dp(12), dp(12), dp(12));
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable(); bg.setColor(0xFFF6F7F9); bg.setStroke(dp(1), 0xFFD5DBE2); bg.setCornerRadius(dp(12)); it.card.setBackground(bg); list.addView(it.card, lp(10)); }
    private void redraw(Item it) {
        LinearLayout c = it.card; c.removeAllViews();
        c.addView(text(it.name, 16, true, INK));
        if (it.busy || it.st == null) { c.addView(text("Reading it on the phone…", 14, false, MUTED)); return; }
        Reader.Study s = it.st;
        c.addView(text(s.type + (s.pages > 0 ? " · " + s.pages + " page" + (s.pages == 1 ? "" : "s") : "") + " · looks like: " + PanelActivity.KINDS[s.kind] + (s.kindScore > 0 ? " (" + s.kindScore + "%)" : ""), 15, false, BLUE));
        if (!s.kindWhy.isEmpty()) c.addView(text("Why: it says " + String.join(", ", s.kindWhy), 13, false, MUTED));
        if (!s.err.isEmpty()) c.addView(text(s.err, 13, false, 0xFF8A4B00));
        if (s.text.trim().isEmpty() && s.err.isEmpty()) c.addView(text("No text inside (it goes as it is; MY TOOL looks at it again).", 13, false, MUTED));
        for (int i = 0; i < Math.min(3, s.matches.size()); i++) { Reader.Match m = s.matches.get(i); c.addView(text((i == 0 ? "Best fit: " : "Or: ") + m.order + "  (" + Math.min(99, m.score) + "%)", 14, i == 0, INK), lp(4)); c.addView(text("   " + String.join(" · ", m.why), 13, false, MUTED)); }
        if (s.matches.isEmpty()) c.addView(text(Basket.briefText(this).isEmpty() ? "No order list on the phone yet — open MY TOOL once so it can send it." : "No order is clearly written in it — choose below or leave “not sure” (it goes to the Inbox).", 13, false, MUTED), lp(4));
        it.kind = new Spinner(this); it.kind.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, PanelActivity.KINDS)); it.kind.setSelection(s.kind); c.addView(text("What is it", 13, true, INK), lp(8)); c.addView(it.kind);
        ArrayList<String> ol = new ArrayList<>(); ol.add("— not sure (to the Inbox) —"); for (Reader.Match m : s.matches) if (!ol.contains(m.order)) ol.add(m.order); for (String o : Basket.orders(this)) if (!ol.contains(o)) ol.add(o);
        it.order = new Spinner(this); it.order.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, ol)); it.order.setSelection(!s.matches.isEmpty() && s.matches.get(0).score >= 60 ? 1 : 0); c.addView(text("For which order", 13, true, INK), lp(6)); c.addView(it.order);
        it.note = new EditText(this); it.note.setHint("Note (optional)"); it.note.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); it.note.setTextColor(INK); c.addView(it.note);
        LinearLayout tools = new LinearLayout(this); tools.setOrientation(LinearLayout.HORIZONTAL);
        if ("image".equals(s.typeKey) || "shot".equals(s.typeKey)) {
            tools.addView(btn("✏️ Edit (draw, text, stickers…)", v -> edit(it))); tools.addView(btn("✂ Cut / mark", v -> cut(it))); tools.addView(btn("↻ Rotate", v -> rotate(it))); tools.addView(btn("Smaller", v -> smaller(it))); tools.addView(btn("→ PDF", v -> toPdf(it)));
        } else if ("pdf".equals(s.typeKey)) {
            tools.addView(btn("Pages…", v -> pages(it))); tools.addView(btn("↻ Rotate", v -> rotatePdf(it))); tools.addView(btn("Page → picture", v -> pageToPicture(it)));
        }
        if (Ai.on(this) && !s.text.trim().isEmpty()) tools.addView(btn("Ask my AI", v -> ai(it)));
        tools.addView(btn("Remove", v -> { items.remove(it); list.removeView(it.card); updateJoin(); }));
        HorizontalScrollView hs = new HorizontalScrollView(this); hs.addView(tools); c.addView(hs, lp(6));
        c.addView(btn("Send to MY TOOL", v -> { send(it); Basket.sendAny(this); }), lp(4));
    }

    /* ---------- tools ---------- */
    private File newFile(Item it, String suffix, String ext) { File dir = new File(getCacheDir(), "study"); dir.mkdirs(); String base = it.name.replaceAll("\\.[A-Za-z0-9]{2,5}$", ""); return new File(dir, System.currentTimeMillis() + "_" + base + suffix + "." + ext); }
    private static final int EDIT = 42; private Item editing; private File editOut;
    private void edit(Item it) { try { editing = it; editOut = newFile(it, "-edited", "png"); startActivityForResult(new Intent(this, EditorActivity.class).putExtra("in", it.file.getAbsolutePath()).putExtra("out", editOut.getAbsolutePath()), EDIT); } catch (Exception e) { toast("Could not open the editor: " + e.getMessage()); } }
    private void replace(Item it, File f, String name, String mime) { it.file = f; it.name = name; it.mime = mime; study(it); }
    private void rotate(Item it) { new Thread(() -> { try { Bitmap b = Reader.decode(it.file, 3000); Matrix m = new Matrix(); m.postRotate(90); Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true); File f = newFile(it, "", "jpg"); try (OutputStream o = new FileOutputStream(f)) { r.compress(Bitmap.CompressFormat.JPEG, 92, o); } runOnUiThread(() -> replace(it, f, f.getName().replaceFirst("^\\d+_", ""), "image/jpeg")); } catch (Exception e) { toast("Could not rotate: " + e.getMessage()); } }).start(); }
    private void smaller(Item it) { new Thread(() -> { try { Bitmap b = Reader.decode(it.file, 1600); File f = newFile(it, "-small", "jpg"); try (OutputStream o = new FileOutputStream(f)) { b.compress(Bitmap.CompressFormat.JPEG, 80, o); } long before = it.file.length(); runOnUiThread(() -> { replace(it, f, f.getName().replaceFirst("^\\d+_", ""), "image/jpeg"); toast((before / 1024) + " KB → " + (f.length() / 1024) + " KB"); }); } catch (Exception e) { toast("Could not make it smaller: " + e.getMessage()); } }).start(); }
    private void cut(Item it) { try { Intent i = new Intent(this, PanelActivity.class).putExtra("shot", it.file.getAbsolutePath()); startActivity(i); items.remove(it); list.removeView(it.card); } catch (Exception e) { toast("Could not open the cutter: " + e.getMessage()); } }
    /** pictures → PDF: each picture on its own A4 page */
    private File picturesToPdf(ArrayList<File> pics, File out) throws Exception {
        PdfDocument d = new PdfDocument(); int W = 595, H = 842; int n = 1;
        for (File p : pics) { Bitmap b = Reader.decode(p, 2000); if (b == null) continue; PdfDocument.Page pg = d.startPage(new PdfDocument.PageInfo.Builder(W, H, n++).create()); Canvas cv = pg.getCanvas(); cv.drawColor(Color.WHITE);
            float k = Math.min((W - 40f) / b.getWidth(), (H - 40f) / b.getHeight()); int w = (int) (b.getWidth() * k), h = (int) (b.getHeight() * k); cv.drawBitmap(Bitmap.createScaledBitmap(b, Math.max(1, w), Math.max(1, h), true), (W - w) / 2f, (H - h) / 2f, new Paint(Paint.FILTER_BITMAP_FLAG)); d.finishPage(pg); }
        try (OutputStream o = new FileOutputStream(out)) { d.writeTo(o); } d.close(); return out;
    }
    private void toPdf(Item it) { new Thread(() -> { try { ArrayList<File> one = new ArrayList<>(); one.add(it.file); File f = picturesToPdf(one, newFile(it, "", "pdf")); runOnUiThread(() -> replace(it, f, f.getName().replaceFirst("^\\d+_", ""), "application/pdf")); } catch (Exception e) { toast("Could not make a PDF: " + e.getMessage()); } }).start(); }
    private void joinPictures() { new Thread(() -> { try { ArrayList<File> pics = new ArrayList<>(); ArrayList<Item> used = new ArrayList<>(); for (Item i : items) if (i.st != null && ("image".equals(i.st.typeKey) || "shot".equals(i.st.typeKey))) { pics.add(i.file); used.add(i); }
            if (pics.size() < 2) return; Item first = used.get(0); File f = picturesToPdf(pics, newFile(first, "-" + pics.size() + "-pictures", "pdf"));
            runOnUiThread(() -> { for (int k = 1; k < used.size(); k++) { items.remove(used.get(k)); list.removeView(used.get(k).card); } replace(first, f, f.getName().replaceFirst("^\\d+_", ""), "application/pdf"); toast(pics.size() + " pictures → one PDF"); }); } catch (Exception e) { toast("Could not join: " + e.getMessage()); } }).start(); }
    /** keep only the chosen pages (the text stays text) */
    private void pages(Item it) {
        final int n = Math.max(it.st.pages, Reader.pdfPages(it.file)); if (n <= 1) { toast("Only one page"); return; }
        final String[] names = new String[n]; final boolean[] keep = new boolean[n]; for (int i = 0; i < n; i++) { names[i] = "Page " + (i + 1); keep[i] = true; }
        new AlertDialog.Builder(this).setTitle("Keep which pages?").setMultiChoiceItems(names, keep, (d, w, on) -> keep[w] = on)
                .setPositiveButton("Keep these", (d, w) -> new Thread(() -> { try { PDFBoxResourceLoader.init(getApplicationContext()); File f = newFile(it, "-pages", "pdf");
                    try (PDDocument src = PDDocument.load(it.file); PDDocument out = new PDDocument()) { for (int i = 0; i < n && i < src.getNumberOfPages(); i++) if (keep[i]) out.addPage(src.getPage(i)); if (out.getNumberOfPages() == 0) { toast("No page chosen"); return; } out.save(f); }
                    runOnUiThread(() -> replace(it, f, f.getName().replaceFirst("^\\d+_", ""), "application/pdf")); } catch (Exception e) { toast("Could not cut the pages: " + e.getMessage()); } }).start())
                .setNegativeButton("Cancel", null).show();
    }
    private void rotatePdf(Item it) { new Thread(() -> { try { PDFBoxResourceLoader.init(getApplicationContext()); File f = newFile(it, "", "pdf"); try (PDDocument d = PDDocument.load(it.file)) { for (PDPage p : d.getPages()) p.setRotation((p.getRotation() + 90) % 360); d.save(f); } runOnUiThread(() -> replace(it, f, f.getName().replaceFirst("^\\d+_", ""), "application/pdf")); } catch (Exception e) { toast("Could not rotate: " + e.getMessage()); } }).start(); }
    private void pageToPicture(Item it) {
        final int n = Math.max(1, Math.max(it.st.pages, Reader.pdfPages(it.file))); final String[] names = new String[n]; for (int i = 0; i < n; i++) names[i] = "Page " + (i + 1);
        new AlertDialog.Builder(this).setTitle("Which page as a picture?").setItems(names, (d, w) -> new Thread(() -> { Bitmap b = Reader.pdfPage(it.file, w, 2000); if (b == null) { toast("Could not draw that page"); return; }
            try { File f = newFile(it, "-p" + (w + 1), "jpg"); try (OutputStream o = new FileOutputStream(f)) { b.compress(Bitmap.CompressFormat.JPEG, 90, o); } runOnUiThread(() -> { Item x = new Item(); x.file = f; x.name = f.getName().replaceFirst("^\\d+_", ""); x.mime = "image/jpeg"; items.add(x); drawCard(x); study(x); }); } catch (Exception e) { toast("Could not save the picture"); } }).start()).show();
    }
    private void ai(Item it) { String t = it.st.text; ArrayList<String> ol = Basket.orders(this); toast("Asking your AI (only the text is sent, not the file)…");
        Ai.guess(this, t.length() > 2000 ? t.substring(0, 2000) : t, ol, (k, o, err) -> { if (err != null) { toast(err); return; } if (k >= 0) it.kind.setSelection(k); if (o != null) { ArrayAdapter<?> a = (ArrayAdapter<?>) it.order.getAdapter(); for (int i = 0; i < a.getCount(); i++) if (o.equals(a.getItem(i))) { it.order.setSelection(i); break; } } toast("AI: " + (k >= 0 ? PanelActivity.KINDS[k] : "?") + (o != null ? " · " + o : "")); }); }
    private void toast(String s) { runOnUiThread(() -> Toast.makeText(this, s, Toast.LENGTH_LONG).show()); }

    /* ---------- send ---------- */
    private boolean send(Item it) {
        if (it.busy || it.st == null) { toast(it.name + " is still being read"); return false; }
        String ord = it.order.getSelectedItemPosition() == 0 ? "" : String.valueOf(it.order.getSelectedItem()); String num = ord.replaceFirst("^(\\d{1,4}).*$", "$1"); if (num.equals(ord)) num = "";
        String kind = PanelActivity.KINDS[it.kind.getSelectedItemPosition()]; String note = it.note.getText().toString().trim();
        try { File keep = new File(Basket.dir(this), System.currentTimeMillis() + "_" + it.name); java.nio.file.Files.copy(it.file.toPath(), keep.toPath());
            Basket.addFileOf(this, keep, it.name, it.mime == null ? mimeOf(it) : it.mime, num, kind + (note.isEmpty() ? "" : " · " + note)); }
        catch (Exception e) { toast("Could not keep " + it.name + ": " + e.getMessage()); return false; }
        items.remove(it); list.removeView(it.card); updateJoin(); return true;
    }
    private String mimeOf(Item it) { String k = it.st == null ? "" : it.st.typeKey; switch (k) { case "pdf": return "application/pdf"; case "image": case "shot": return "image/jpeg"; case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"; case "csv": return "text/csv"; default: return "application/octet-stream"; } }
    private void sendAll() { int n = 0; for (Item it : new ArrayList<>(items)) if (send(it)) n++; if (n > 0) { Basket.sendAny(this); toast(n + " sent to MY TOOL"); } if (items.isEmpty()) finish(); }
}
