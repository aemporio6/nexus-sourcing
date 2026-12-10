package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.DashPathEffect;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PointF;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;

/** Picture editor for evidence: select / move / resize, pen, highlighter, line, arrow, box, circle, tick, cross, text, numbers,
 *  blur (hide private numbers), crop, rotate, flip, resize, light / contrast, undo / redo, colours, sizes, copy / delete.
 *  Opens with extras "in" (picture file) and "out" (where to write, may be the same); returns RESULT_OK when saved. */
public class EditorActivity extends Activity {
    static final int PEN = 0, HILITE = 1, LINE = 2, ARROW = 3, RECT = 4, OVAL = 5, TICK = 6, CROSS = 7, TEXT = 8, NUMBER = 9, BLUR = 10, SELECT = 11, CROP = 12;
    static final String[] TOOL_NAMES = {"✏️ Pen", "🖍 Highlight", "╱ Line", "➜ Arrow", "▭ Box", "◯ Circle", "✓ Tick", "✗ Cross", "T Text", "① Number", "▦ Blur", "✋ Select", "✂ Crop"};
    static final int[] COLORS = {0xFFE53935, 0xFFFFC107, 0xFF2E7D32, 0xFF1E63D6, 0xFF111111, 0xFFFFFFFF, 0xFFFF6D00, 0xFF8E24AA};

    /** one thing drawn on the picture, in picture pixels */
    static final class Sh {
        int type, color; float w; boolean fill; String text = ""; int n; int style; int font; /* style: 1 bold 2 italic 4 underline 8 shadow 16 stamp box */
        ArrayList<PointF> pts = new ArrayList<>();
        Sh copy() { Sh s = new Sh(); s.type = type; s.color = color; s.w = w; s.fill = fill; s.text = text; s.n = n; s.style = style; s.font = font; for (PointF p : pts) s.pts.add(new PointF(p.x, p.y)); return s; }
        RectF bounds(Paint tp) {
            RectF r = new RectF(Float.MAX_VALUE, Float.MAX_VALUE, -Float.MAX_VALUE, -Float.MAX_VALUE);
            for (PointF p : pts) { r.left = Math.min(r.left, p.x); r.top = Math.min(r.top, p.y); r.right = Math.max(r.right, p.x); r.bottom = Math.max(r.bottom, p.y); }
            if (type == TEXT && !pts.isEmpty()) { styleText(tp, this); String[] ls = text.split("\n"); float mw = 0; for (String l : ls) mw = Math.max(mw, tp.measureText(l)); r.right = r.left + mw; r.bottom = r.top + w * 1.25f * ls.length; }
            if (type == NUMBER && !pts.isEmpty()) { float rad = w * 1.6f; r.set(pts.get(0).x - rad, pts.get(0).y - rad, pts.get(0).x + rad, pts.get(0).y + rad); }
            float pad = Math.max(w, 12); r.inset(-pad / 2, -pad / 2); return r;
        }
    }
    static void styleText(Paint tp, Sh s) {
        Typeface f = s.font == 1 ? Typeface.SERIF : s.font == 2 ? Typeface.MONOSPACE : s.font == 3 ? Typeface.create("casual", Typeface.NORMAL) : s.font == 4 ? Typeface.create("sans-serif-condensed", Typeface.NORMAL) : Typeface.SANS_SERIF;
        int st = ((s.style & 1) != 0 ? Typeface.BOLD : 0) | ((s.style & 2) != 0 ? Typeface.ITALIC : 0);
        tp.setTypeface(Typeface.create(f, st)); tp.setTextSize(s.w); tp.setUnderlineText((s.style & 4) != 0);
        if ((s.style & 8) != 0) tp.setShadowLayer(Math.max(2, s.w / 8), s.w / 14, s.w / 14, 0xAA000000); else tp.clearShadowLayer();
    }
    static final class State { Bitmap base; ArrayList<Sh> shapes; State(Bitmap b, ArrayList<Sh> s) { base = b; shapes = new ArrayList<>(); for (Sh x : s) shapes.add(x.copy()); } }

    private Ed ed; private String in, out;
    private final ArrayList<Button> toolBtns = new ArrayList<>(); private final ArrayList<View> colorBtns = new ArrayList<>();
    private TextView sizeLbl, hint; private Button fillBtn, undoBtn, redoBtn;

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        in = getIntent().getStringExtra("in"); out = getIntent().getStringExtra("out"); if (out == null) out = in;
        Bitmap bm = null; try { bm = Reader.decode(new File(in), 2600); } catch (Throwable ignored) { }
        if (bm == null) { Toast.makeText(this, "This picture could not be opened", Toast.LENGTH_LONG).show(); finish(); return; }
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(0xFF1E2329);
        // top bar
        LinearLayout top = row(); top.setPadding(dp(6), dp(6), dp(6), dp(2));
        Button cancel = btn("✕ Close", v -> leave()); Button save = btn("✔ Done", v -> saveAndClose()); save.setTypeface(Typeface.DEFAULT_BOLD);
        undoBtn = btn("↶ Undo", v -> ed.undo()); redoBtn = btn("↷ Redo", v -> ed.redo());
        TextView title = new TextView(this); title.setText("Edit"); title.setTextColor(0xFFFFFFFF); title.setTextSize(17); title.setGravity(Gravity.CENTER);
        top.addView(cancel); top.addView(undoBtn); top.addView(redoBtn); top.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1)); top.addView(save);
        root.addView(top);
        hint = new TextView(this); hint.setTextColor(0xFFB8C2CC); hint.setTextSize(12); hint.setPadding(dp(10), 0, dp(10), dp(2)); root.addView(hint);
        ed = new Ed(this, bm); root.addView(ed, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        // tools
        LinearLayout t1 = row(); for (int i = 0; i < TOOL_NAMES.length; i++) { final int k = i; Button x = btn(TOOL_NAMES[i], v -> setTool(k)); toolBtns.add(x); t1.addView(x); }
        root.addView(scroll(t1));
        // colours + size + fill + edit selected
        LinearLayout t2 = row();
        for (int c : COLORS) { View sw = new View(this); GradientDrawable g = new GradientDrawable(); g.setShape(GradientDrawable.OVAL); g.setColor(c); g.setStroke(dp(2), 0xFF555D66); sw.setBackground(g);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(34), dp(34)); lp.setMargins(dp(4), dp(6), dp(4), dp(6)); sw.setOnClickListener(v -> { ed.setColor(c); markColor(sw); }); colorBtns.add(sw); t2.addView(sw, lp); }
        t2.addView(btn("−", v -> ed.size(-1))); sizeLbl = new TextView(this); sizeLbl.setTextColor(0xFFFFFFFF); sizeLbl.setPadding(dp(4), 0, dp(4), 0); t2.addView(sizeLbl); t2.addView(btn("+", v -> ed.size(1)));
        fillBtn = btn("◐ Fill: off", v -> ed.toggleFill()); t2.addView(fillBtn);
        t2.addView(btn("⧉ Copy", v -> ed.dup())); t2.addView(btn("🗑 Delete", v -> ed.del())); t2.addView(btn("✎ Edit text", v -> ed.editText()));
        t2.addView(btn("⤒ Front", v -> ed.front()));
        LinearLayout t4 = row();
        t4.addView(btn("😀 Stickers & emoji", v -> pickFrom("Stickers & emoji", STICKERS, false)));
        t4.addView(btn("£ Currency", v -> pickFrom("Currency signs", CURRENCY, false)));
        t4.addView(btn("★ Signs & numbers", v -> pickFrom("Signs, arrows, numbers", SIGNS, false)));
        t4.addView(btn("🔖 Stamps", v -> pickFrom("Stamps", STAMPS, true)));
        t4.addView(btn("Aa Text style…", v -> textStyle()));
        t4.addView(btn("H Heading", v -> ed.heading()));
        root.addView(scroll(t2));
        root.addView(scroll(t4));
        // picture
        LinearLayout t3 = row();
        t3.addView(btn("⟲ Left", v -> ed.rotate(-90))); t3.addView(btn("⟳ Right", v -> ed.rotate(90))); t3.addView(btn("⇋ Mirror", v -> ed.flip(true))); t3.addView(btn("⇵ Upside", v -> ed.flip(false)));
        t3.addView(btn("✂ Apply crop", v -> ed.applyCrop())); t3.addView(btn("⤡ Resize…", v -> resize())); t3.addView(btn("☀ Light / contrast…", v -> light()));
        t3.addView(btn("⚫ Grey", v -> ed.grey())); t3.addView(btn("🔍 Fit", v -> ed.fit())); t3.addView(btn("↺ Start again", v -> ed.resetAll())); t3.addView(btn("💾 Save a copy", v -> saveCopy()));
        root.addView(scroll(t3));
        setContentView(root);
        setTool(ARROW); markColor(colorBtns.get(0)); refreshBar();
        if (getIntent().getBooleanExtra("demo", false)) demo();
    }
    private LinearLayout row() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.HORIZONTAL); l.setGravity(Gravity.CENTER_VERTICAL); return l; }
    private HorizontalScrollView scroll(View v) { HorizontalScrollView h = new HorizontalScrollView(this); h.setHorizontalScrollBarEnabled(false); h.addView(v); h.setBackgroundColor(0xFF262C33); return h; }
    private Button btn(String s, View.OnClickListener l) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(14); b.setTextColor(0xFFFFFFFF); b.setBackgroundColor(0x00000000); b.setMinWidth(0); b.setMinimumWidth(0); b.setPadding(dp(10), 0, dp(10), 0); b.setOnClickListener(l); return b; }
    private void markColor(View sel) { for (View v : colorBtns) { GradientDrawable g = (GradientDrawable) v.getBackground(); g.setStroke(dp(v == sel ? 4 : 2), v == sel ? 0xFF4FC3F7 : 0xFF555D66); } }
    private void setTool(int k) {
        ed.tool = k; ed.cropRect = k == CROP ? ed.fullRect() : null; ed.invalidate();
        for (int i = 0; i < toolBtns.size(); i++) { toolBtns.get(i).setTextColor(i == k ? 0xFF4FC3F7 : 0xFFFFFFFF); toolBtns.get(i).setTypeface(i == k ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT); }
        String[] h = {"Draw with your finger", "Mark over words like a highlighter", "Drag to draw a line", "Drag from the tail to the point", "Drag to draw a box", "Drag to draw a circle", "Tap where the tick goes (drag to make it bigger)", "Tap where the cross goes", "Tap where the words go", "Tap to put the next number", "Drag over what must be hidden (account no., etc.)", "Tap a mark to choose it · drag to move · drag the corner dot to resize · double-tap text to change it", "Drag the corners, then “Apply crop”"};
        hint.setText(h[k] + "   ·   two fingers: zoom / move"); refreshBar();
    }
    void refreshBar() {
        if (sizeLbl != null) sizeLbl.setText("Size " + Math.round(ed.curW()));
        if (fillBtn != null) fillBtn.setText(ed.fill ? "◐ Fill: on" : "◐ Fill: off");
        if (undoBtn != null) { undoBtn.setEnabled(ed.undo.size() > 1); undoBtn.setAlpha(ed.undo.size() > 1 ? 1f : .4f); }
        if (redoBtn != null) { redoBtn.setEnabled(!ed.redo.isEmpty()); redoBtn.setAlpha(ed.redo.isEmpty() ? .4f : 1f); }
    }
    static final String[] STICKERS = {"✅","❌","⚠️","❗","❓","‼️","⛔","🚫","🆗","🆕","🔴","🟠","🟡","🟢","🔵","⚫","⭐","🔥","💯","👍","👎","👌","👉","👈","👆","👇","🙂","😊","😡","😟","🤔","👀","📌","📍","📎","🔒","🔓","🔑","⏰","⏳","📅","📆","📦","📥","📤","🚚","✈️","🚢","🏭","🏬","🛒","💰","💵","💷","💴","💶","💳","🧾","📄","📃","📑","📊","📈","📉","🖊️","✏️","🔍","🔔","📞","📧","💬","🗨️","🏷️","🎯","🆘","🚨","☎️","🧯","🩹","⚡","💡","🔧","🛠️","♻️","✔️","✖️","➕","➖"};
    static final String[] CURRENCY = {"£","$","€","¥","¥ RMB","₨","Rs","₹","৳","AED","SAR","US$","HK$","¢","₩","₺","₽","¤","£ GBP","$ USD","€ EUR","CNY"};
    static final String[] SIGNS = {"✓","✗","✔","✘","★","☆","●","○","■","□","▲","△","▼","▽","◆","◇","→","←","↑","↓","↔","⇒","⇐","⇔","➜","➤","↗","↘","※","§","¶","©","®","™","±","×","÷","=","≈","≠","≤","≥","%","‰","#","№","@","&","∞","°","①","②","③","④","⑤","⑥","⑦","⑧","⑨","⑩","Ⓐ","Ⓑ","Ⓒ","1st","2nd","3rd","Qty","Ctn","Pcs","Kg","CBM"};
    static final String[] STAMPS = {"PAID","UNPAID","PART PAID","DEPOSIT","BALANCE","URGENT","CHECKED","APPROVED","REJECTED","WRONG","OK","CORRECT","MISSING","DAMAGED","SAMPLE","COPY","ORIGINAL","RECEIVED","SHIPPED","ARRIVED","ON HOLD","CANCELLED","DRAFT","FINAL","CONFIDENTIAL","ASK SUPPLIER"};
    /** grid of signs; the chosen one goes in the middle of the picture, then ✋ Select moves / resizes it */
    private void pickFrom(String title, String[] items, boolean stamp) {
        android.widget.GridLayout g = new android.widget.GridLayout(this); g.setColumnCount(stamp ? 2 : 6); g.setPadding(dp(8), dp(8), dp(8), dp(8));
        final AlertDialog[] dl = new AlertDialog[1];
        for (String it : items) { TextView t = new TextView(this); t.setText(it); t.setTextSize(stamp ? 15 : (it.length() <= 2 ? 26 : 16)); t.setGravity(Gravity.CENTER); t.setPadding(dp(6), dp(8), dp(6), dp(8)); t.setTextColor(0xFF16202B); t.setBackgroundColor(0xFFF3F5F8);
            t.setOnClickListener(v -> { ed.addSign(it, stamp); if (dl[0] != null) dl[0].dismiss(); });
            android.widget.GridLayout.LayoutParams lp = new android.widget.GridLayout.LayoutParams(); lp.width = stamp ? dp(140) : dp(48); lp.setMargins(dp(2), dp(2), dp(2), dp(2)); g.addView(t, lp); }
        android.widget.ScrollView sv = new android.widget.ScrollView(this); g.setBackgroundColor(0xFFFFFFFF); sv.setBackgroundColor(0xFFFFFFFF); sv.addView(g);
        dl[0] = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle(title + " — tap one").setView(sv).setNegativeButton("Close", null).show();
    }
    private void textStyle() {
        Sh s = ed.selected != null && ed.selected.type == TEXT ? ed.selected : null;
        int st = s != null ? s.style : ed.tStyle, fo = s != null ? s.font : ed.tFont;
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(18), dp(6), dp(18), dp(6));
        String[] nm = {"Bold", "Italic", "Underline", "Shadow", "Box around (stamp)"}; int[] bit = {1, 2, 4, 8, 16}; android.widget.CheckBox[] cb = new android.widget.CheckBox[5];
        for (int i = 0; i < 5; i++) { cb[i] = new android.widget.CheckBox(this); cb[i].setText(nm[i]); cb[i].setChecked((st & bit[i]) != 0); l.addView(cb[i]); }
        android.widget.CheckBox bg = new android.widget.CheckBox(this); bg.setText("Background behind the words"); bg.setChecked(s != null ? s.fill : ed.fill); l.addView(bg);
        TextView ft = new TextView(this); ft.setText("Font"); ft.setPadding(0, dp(8), 0, 0); l.addView(ft);
        android.widget.Spinner sp = new android.widget.Spinner(this); sp.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"Normal", "Serif (book)", "Typewriter", "Handwriting", "Narrow"})); sp.setSelection(fo); l.addView(sp);
        TextView hs = new TextView(this); hs.setText("Size"); hs.setPadding(0, dp(8), 0, 0); l.addView(hs);
        android.widget.Spinner sz = new android.widget.Spinner(this); sz.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"(keep)", "Small", "Normal", "Heading", "Big heading", "Huge"})); l.addView(sz);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle(s != null ? "Style of the chosen words" : "Style for new words").setView(l).setPositiveButton("Apply", (d, w) -> {
            int ns = 0; for (int i = 0; i < 5; i++) if (cb[i].isChecked()) ns |= bit[i];
            float[] mult = {0, .6f, 1f, 1.6f, 2.3f, 3.4f}; float base = Math.max(ed.base.getWidth(), ed.base.getHeight()) / 300f * 9;
            if (s != null) { s.style = ns; s.font = sp.getSelectedItemPosition(); s.fill = bg.isChecked(); if (sz.getSelectedItemPosition() > 0) s.w = base * mult[sz.getSelectedItemPosition()]; ed.commit(); }
            else { ed.tStyle = ns; ed.tFont = sp.getSelectedItemPosition(); ed.fill = bg.isChecked(); if (sz.getSelectedItemPosition() > 0) ed.widths[TEXT] = base * mult[sz.getSelectedItemPosition()]; refreshBar(); }
        }).setNegativeButton("Cancel", null).show();
    }
    private void resize() {
        final String[] o = {"Same size", "75 %", "50 %", "33 %", "25 %"}; final float[] f = {1, .75f, .5f, .33f, .25f};
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("Resize — now " + ed.base.getWidth() + " × " + ed.base.getHeight()).setItems(o, (d, w) -> ed.scale(f[w])).show();
    }
    private void light() {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(dp(18), dp(8), dp(18), dp(8));
        TextView a = new TextView(this); a.setText("Light"); SeekBar br = new SeekBar(this); br.setMax(200); br.setProgress(100);
        TextView c = new TextView(this); c.setText("Contrast"); SeekBar ct = new SeekBar(this); ct.setMax(200); ct.setProgress(100);
        l.addView(a); l.addView(br); l.addView(c); l.addView(ct);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("Light / contrast").setView(l).setPositiveButton("Apply", (d, w) -> ed.light((br.getProgress() - 100) * 1.2f, ct.getProgress() / 100f)).setNegativeButton("Cancel", null).show();
    }
    private boolean write(File f) {
        try { Bitmap r = ed.flatten(); try (FileOutputStream o = new FileOutputStream(f)) { r.compress(f.getName().toLowerCase().endsWith(".png") ? Bitmap.CompressFormat.PNG : Bitmap.CompressFormat.JPEG, 92, o); }
            Log.i("MTStudy", "editor saved " + f.getName() + " " + r.getWidth() + "x" + r.getHeight() + " marks " + ed.shapes.size()); return true; }
        catch (Throwable e) { Toast.makeText(this, "Could not save: " + e.getMessage(), Toast.LENGTH_LONG).show(); return false; }
    }
    private void saveAndClose() { if (write(new File(out))) { setResult(RESULT_OK, new Intent().putExtra("out", out)); finish(); } }
    private void saveCopy() {
        File d = new File(Basket.dir(this), "edited"); d.mkdirs(); File f = new File(d, "edited-" + System.currentTimeMillis() + ".png");
        if (write(f)) Toast.makeText(this, "Copy kept in the app: " + f.getName(), Toast.LENGTH_SHORT).show();
    }
    private void leave() {
        if (ed.undo.size() <= 1) { finish(); return; }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setMessage("Keep the changes?").setPositiveButton("Keep", (d, w) -> saveAndClose()).setNegativeButton("Throw away", (d, w) -> finish()).setNeutralButton("Stay", null).show();
    }
    @Override public void onBackPressed() { leave(); }

    /** used by the build check only: draws one of each mark and saves */
    private void demo() {
        ed.post(() -> {
            float W = ed.base.getWidth(), H = ed.base.getHeight();
            int[] ts = {ARROW, RECT, OVAL, TICK, CROSS, LINE, HILITE, BLUR};
            for (int i = 0; i < ts.length; i++) { Sh s = ed.newSh(ts[i]); s.pts.add(new PointF(W * .1f, H * (.05f + i * .1f))); s.pts.add(new PointF(W * .4f, H * (.1f + i * .1f))); ed.shapes.add(s); }
            Sh t = ed.newSh(TEXT); t.text = "Paid 23,200 RMB"; t.pts.add(new PointF(W * .5f, H * .1f)); ed.shapes.add(t);
            ed.addSign("✅", false); ed.addSign("£", false); ed.addSign("PAID", true);
            Sh n = ed.newSh(NUMBER); n.n = 1; n.pts.add(new PointF(W * .8f, H * .5f)); ed.shapes.add(n);
            ed.commit(); ed.selected = ed.shapes.get(0); ed.dup(); ed.undo(); ed.redo(); ed.rotate(90); ed.flip(true); ed.scale(.5f);
            Log.i("MTStudy", "editor demo: marks " + ed.shapes.size() + " undo steps " + ed.undo.size() + " picture " + ed.base.getWidth() + "x" + ed.base.getHeight());
        });
    }

    /* ======================= the drawing surface ======================= */
    final class Ed extends View {
        Bitmap base; final Bitmap original; ArrayList<Sh> shapes = new ArrayList<>();
        final ArrayList<State> undo = new ArrayList<>(), redo = new ArrayList<>();
        int tool = ARROW, color = COLORS[0]; boolean fill = false; float[] widths = new float[13];
        Sh cur, selected; RectF cropRect; int nextNo = 1; int tStyle = 1, tFont = 0;
        final Matrix view = new Matrix(), inv = new Matrix(); float zoom = 1, panX = 0, panY = 0; boolean userZoom = false;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        final ScaleGestureDetector sg;
        Ed(Context c, Bitmap b) {
            super(c); base = b.copy(Bitmap.Config.ARGB_8888, true); original = base;
            float u = Math.max(base.getWidth(), base.getHeight()) / 300f;
            for (int i = 0; i < widths.length; i++) widths[i] = u * (i == HILITE ? 7 : i == TEXT ? 9 : i == NUMBER ? 5 : 1.6f);
            undo.add(new State(base, shapes)); tp.setTypeface(Typeface.DEFAULT_BOLD);
            sg = new ScaleGestureDetector(c, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
                float lx, ly;
                @Override public boolean onScaleBegin(ScaleGestureDetector d) { lx = d.getFocusX(); ly = d.getFocusY(); cur = null; return true; }
                @Override public boolean onScale(ScaleGestureDetector d) { userZoom = true; float f = d.getScaleFactor(); zoom = Math.max(.5f, Math.min(8, zoom * f));
                    panX += d.getFocusX() - lx; panY += d.getFocusY() - ly; lx = d.getFocusX(); ly = d.getFocusY(); invalidate(); return true; }
            });
        }
        float curW() { return widths[Math.min(tool, widths.length - 1)]; }
        Sh newSh(int t) { Sh s = new Sh(); s.type = t; s.color = color; s.w = widths[Math.min(t, widths.length - 1)]; s.fill = fill; if (t == TEXT) { s.style = tStyle; s.font = tFont; } return s; }
        void addSign(String sign, boolean stamp) {
            Sh s = newSh(TEXT); s.text = sign; s.fill = false; float u = Math.max(base.getWidth(), base.getHeight()) / 300f;
            if (stamp) { s.style = 1 | 16; s.w = u * 14; s.font = 4; } else { s.style = 1; s.w = u * (sign.length() <= 2 ? 22 : 13); }
            float[] q = {getWidth() / 2f, getHeight() / 2f}; inv.mapPoints(q); styleText(tp, s); float tw = tp.measureText(sign);
            s.pts.add(new PointF(Math.max(0, q[0] - tw / 2), Math.max(0, q[1] - s.w / 2))); shapes.add(s); selected = s; commit(); setTool(SELECT);
            toast("Drag it where you want · corner dot = bigger / smaller · colour dots change its colour");
        }
        void heading() { if (selected != null && selected.type == TEXT) { selected.w *= 1.6f; selected.style |= 1; commit(); } else { widths[TEXT] *= 1.6f; tStyle |= 1; setTool(TEXT); toast("Tap where the heading goes"); } }
        RectF fullRect() { return new RectF(0, 0, base.getWidth(), base.getHeight()); }
        void fit() { userZoom = false; zoom = 1; panX = panY = 0; invalidate(); }
        private void setupView() {
            float vw = getWidth(), vh = getHeight(); if (vw <= 0 || vh <= 0) return;
            float s = Math.min(vw / base.getWidth(), vh / base.getHeight()) * .96f;
            view.reset(); view.postScale(s * zoom, s * zoom); view.postTranslate((vw - base.getWidth() * s * zoom) / 2 + panX, (vh - base.getHeight() * s * zoom) / 2 + panY); view.invert(inv);
        }
        private float vs() { float[] v = new float[9]; view.getValues(v); return v[0]; }

        /* ---------- history ---------- */
        void commit() { undo.add(new State(base, shapes)); while (undo.size() > 25) undo.remove(1); redo.clear(); refreshBar(); invalidate(); }
        void undo() { if (undo.size() <= 1) return; redo.add(undo.remove(undo.size() - 1)); load(undo.get(undo.size() - 1)); }
        void redo() { if (redo.isEmpty()) return; State s = redo.remove(redo.size() - 1); undo.add(s); load(s); }
        private void load(State s) { base = s.base; shapes = new ArrayList<>(); for (Sh x : s.shapes) shapes.add(x.copy()); selected = null; cropRect = tool == CROP ? fullRect() : null; refreshBar(); invalidate(); }
        void resetAll() { base = original; shapes = new ArrayList<>(); selected = null; nextNo = 1; commit(); }

        /* ---------- edits of the chosen mark ---------- */
        void setColor(int c) { color = c; if (selected != null) { selected.color = c; commit(); } }
        void size(int d) { float f = d > 0 ? 1.25f : .8f; if (selected != null) { selected.w *= f; commit(); } else widths[Math.min(tool, widths.length - 1)] *= f; refreshBar(); }
        void toggleFill() { fill = !fill; if (selected != null) { selected.fill = fill; commit(); } refreshBar(); }
        void dup() { if (selected == null) { toast("Choose a mark first (✋ Select)"); return; } Sh s = selected.copy(); float o = Math.max(20, base.getWidth() / 40f); for (PointF q : s.pts) { q.x += o; q.y += o; } shapes.add(s); selected = s; commit(); }
        void del() { if (selected == null) { toast("Choose a mark first (✋ Select)"); return; } shapes.remove(selected); selected = null; commit(); }
        void front() { if (selected == null) return; shapes.remove(selected); shapes.add(selected); commit(); }
        void editText() { if (selected == null || selected.type != TEXT) { toast("Choose a text first (✋ Select, then tap the words)"); return; } ask(selected.text, t -> { selected.text = t; commit(); }); }

        /* ---------- edits of the picture (marks move with it) ---------- */
        private void mapAll(Matrix m, int nw, int nh, Bitmap nb) { float[] q = new float[2]; for (Sh s : shapes) for (PointF pt : s.pts) { q[0] = pt.x; q[1] = pt.y; m.mapPoints(q); pt.x = q[0]; pt.y = q[1]; } base = nb; }
        void rotate(int deg) { Matrix m = new Matrix(); m.postRotate(deg); Bitmap nb = Bitmap.createBitmap(base, 0, 0, base.getWidth(), base.getHeight(), m, true);
            Matrix pm = new Matrix(); pm.postRotate(deg); if (deg == 90) pm.postTranslate(base.getHeight(), 0); else pm.postTranslate(0, base.getWidth()); mapAll(pm, nb.getWidth(), nb.getHeight(), nb); for (Sh s : shapes) if (s.type == TEXT || s.type == NUMBER) { /* keep words upright */ } commit(); }
        void flip(boolean h) { Matrix m = new Matrix(); m.postScale(h ? -1 : 1, h ? 1 : -1); Bitmap nb = Bitmap.createBitmap(base, 0, 0, base.getWidth(), base.getHeight(), m, true);
            Matrix pm = new Matrix(); pm.postScale(h ? -1 : 1, h ? 1 : -1); pm.postTranslate(h ? base.getWidth() : 0, h ? 0 : base.getHeight()); mapAll(pm, nb.getWidth(), nb.getHeight(), nb); commit(); }
        void scale(float f) { if (f >= .999f) return; int nw = Math.max(50, Math.round(base.getWidth() * f)), nh = Math.max(50, Math.round(base.getHeight() * f)); Bitmap nb = Bitmap.createScaledBitmap(base, nw, nh, true);
            Matrix pm = new Matrix(); pm.postScale(f, f); mapAll(pm, nw, nh, nb); for (Sh s : shapes) s.w *= f; for (int i = 0; i < widths.length; i++) widths[i] *= f; commit(); }
        void applyCrop() {
            if (tool != CROP || cropRect == null) { setTool(CROP); toast("Drag the corners, then press “Apply crop” again"); return; }
            Rect r = new Rect(Math.round(cropRect.left), Math.round(cropRect.top), Math.round(cropRect.right), Math.round(cropRect.bottom));
            r.intersect(0, 0, base.getWidth(), base.getHeight()); if (r.width() < 10 || r.height() < 10) return;
            Bitmap nb = Bitmap.createBitmap(base, r.left, r.top, r.width(), r.height()); Matrix pm = new Matrix(); pm.postTranslate(-r.left, -r.top); mapAll(pm, r.width(), r.height(), nb);
            cropRect = fullRect(); fit(); commit();
        }
        void light(float bright, float contrast) { ColorMatrix cm = new ColorMatrix(new float[]{contrast, 0, 0, 0, bright + 128 * (1 - contrast), 0, contrast, 0, 0, bright + 128 * (1 - contrast), 0, 0, contrast, 0, bright + 128 * (1 - contrast), 0, 0, 0, 1, 0}); filter(cm); }
        void grey() { ColorMatrix cm = new ColorMatrix(); cm.setSaturation(0); filter(cm); }
        private void filter(ColorMatrix cm) { Bitmap nb = Bitmap.createBitmap(base.getWidth(), base.getHeight(), Bitmap.Config.ARGB_8888); Paint q = new Paint(); q.setColorFilter(new ColorMatrixColorFilter(cm)); new Canvas(nb).drawBitmap(base, 0, 0, q); base = nb; commit(); }

        /* ---------- drawing ---------- */
        @Override protected void onDraw(Canvas c) {
            setupView(); c.save(); c.concat(view);
            c.drawBitmap(base, 0, 0, null);
            for (Sh s : shapes) drawSh(c, s, base); if (cur != null) drawSh(c, cur, base);
            float k = 1 / vs();
            if (selected != null) { RectF r = selected.bounds(tp); p.reset(); p.setAntiAlias(true); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2 * k); p.setColor(0xFF4FC3F7); p.setPathEffect(new DashPathEffect(new float[]{8 * k, 6 * k}, 0)); c.drawRect(r, p);
                p.setPathEffect(null); p.setStyle(Paint.Style.FILL); c.drawCircle(r.right, r.bottom, 11 * k, p); }
            if (cropRect != null) { p.reset(); p.setColor(0x88000000); RectF f = fullRect();
                c.drawRect(f.left, f.top, f.right, cropRect.top, p); c.drawRect(f.left, cropRect.bottom, f.right, f.bottom, p); c.drawRect(f.left, cropRect.top, cropRect.left, cropRect.bottom, p); c.drawRect(cropRect.right, cropRect.top, f.right, cropRect.bottom, p);
                p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3 * k); p.setColor(0xFF4FC3F7); c.drawRect(cropRect, p); p.setStyle(Paint.Style.FILL);
                for (PointF q : new PointF[]{new PointF(cropRect.left, cropRect.top), new PointF(cropRect.right, cropRect.top), new PointF(cropRect.left, cropRect.bottom), new PointF(cropRect.right, cropRect.bottom)}) c.drawCircle(q.x, q.y, 14 * k, p); }
            c.restore();
        }
        void drawSh(Canvas c, Sh s, Bitmap src) {
            p.reset(); p.setAntiAlias(true); p.setColor(s.color); p.setStrokeWidth(s.w); p.setStyle(Paint.Style.STROKE); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND);
            if (s.pts.isEmpty()) return; PointF a = s.pts.get(0), z = s.pts.get(s.pts.size() - 1);
            switch (s.type) {
                case PEN: case HILITE: { if (s.type == HILITE) { p.setAlpha(110); p.setStrokeCap(Paint.Cap.SQUARE); } Path path = new Path(); path.moveTo(a.x, a.y); for (PointF q : s.pts) path.lineTo(q.x, q.y); if (s.pts.size() == 1) path.lineTo(a.x + .1f, a.y); c.drawPath(path, p); break; }
                case LINE: c.drawLine(a.x, a.y, z.x, z.y, p); break;
                case ARROW: { c.drawLine(a.x, a.y, z.x, z.y, p); double ang = Math.atan2(z.y - a.y, z.x - a.x); float L = Math.max(s.w * 4.5f, 18);
                    Path h = new Path(); h.moveTo(z.x, z.y); h.lineTo((float) (z.x - L * Math.cos(ang - .45)), (float) (z.y - L * Math.sin(ang - .45))); h.lineTo((float) (z.x - L * Math.cos(ang + .45)), (float) (z.y - L * Math.sin(ang + .45))); h.close();
                    p.setStyle(Paint.Style.FILL_AND_STROKE); c.drawPath(h, p); break; }
                case RECT: case OVAL: { RectF r = new RectF(Math.min(a.x, z.x), Math.min(a.y, z.y), Math.max(a.x, z.x), Math.max(a.y, z.y));
                    if (s.fill) { Paint f = new Paint(p); f.setStyle(Paint.Style.FILL); f.setAlpha(70); if (s.type == RECT) c.drawRect(r, f); else c.drawOval(r, f); }
                    if (s.type == RECT) c.drawRect(r, p); else c.drawOval(r, p); break; }
                case TICK: case CROSS: { float sz = Math.max(Math.abs(z.x - a.x), Math.abs(z.y - a.y)); if (sz < s.w * 6) sz = s.w * 12; p.setStrokeWidth(s.w * 1.6f);
                    if (s.type == TICK) { Path t = new Path(); t.moveTo(a.x - sz * .45f, a.y); t.lineTo(a.x - sz * .1f, a.y + sz * .38f); t.lineTo(a.x + sz * .5f, a.y - sz * .4f); c.drawPath(t, p); }
                    else { c.drawLine(a.x - sz * .4f, a.y - sz * .4f, a.x + sz * .4f, a.y + sz * .4f, p); c.drawLine(a.x + sz * .4f, a.y - sz * .4f, a.x - sz * .4f, a.y + sz * .4f, p); }
                    break; }
                case TEXT: { styleText(tp, s); String[] ls = s.text.split("\n"); float y = a.y + s.w;
                    if (s.fill || (s.style & 16) != 0) { RectF r = s.bounds(tp); styleText(tp, s);
                        if (s.fill) { Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG); bg.setColor(s.color == 0xFFFFFFFF ? 0xCC000000 : 0xDDFFFFFF); c.drawRoundRect(r, s.w / 5, s.w / 5, bg); }
                        if ((s.style & 16) != 0) { Paint bx = new Paint(Paint.ANTI_ALIAS_FLAG); bx.setStyle(Paint.Style.STROKE); bx.setColor(s.color); bx.setStrokeWidth(Math.max(3, s.w / 9)); c.drawRoundRect(r, s.w / 5, s.w / 5, bx); } }
                    tp.setColor(s.color); for (String l : ls) { c.drawText(l, a.x, y, tp); y += s.w * 1.25f; } tp.setUnderlineText(false); tp.clearShadowLayer(); break; }
                case NUMBER: { float rad = s.w * 1.6f; p.setStyle(Paint.Style.FILL); c.drawCircle(a.x, a.y, rad, p); tp.setColor(s.color == 0xFFFFFFFF || s.color == 0xFFFFC107 ? 0xFF111111 : 0xFFFFFFFF); tp.setTextSize(rad * 1.2f);
                    String t = String.valueOf(s.n); c.drawText(t, a.x - tp.measureText(t) / 2, a.y + rad * .42f, tp); break; }
                case BLUR: { Rect r = new Rect(Math.round(Math.min(a.x, z.x)), Math.round(Math.min(a.y, z.y)), Math.round(Math.max(a.x, z.x)), Math.round(Math.max(a.y, z.y)));
                    r.intersect(0, 0, src.getWidth(), src.getHeight()); if (r.width() < 2 || r.height() < 2) break;
                    int cell = Math.max(6, Math.round(Math.max(r.width(), r.height()) / 14f)); Bitmap part = Bitmap.createBitmap(src, r.left, r.top, r.width(), r.height());
                    Bitmap small = Bitmap.createScaledBitmap(part, Math.max(1, r.width() / cell), Math.max(1, r.height() / cell), false);
                    Paint q = new Paint(); q.setFilterBitmap(false); c.drawBitmap(small, null, new RectF(r), q); break; }
            }
        }
        Bitmap flatten() { Bitmap r = base.copy(Bitmap.Config.ARGB_8888, true); Canvas c = new Canvas(r); for (Sh s : shapes) if (s.type == BLUR) drawSh(c, s, base); for (Sh s : shapes) if (s.type != BLUR) drawSh(c, s, base); return r; }

        /* ---------- touch ---------- */
        private PointF img(MotionEvent e) { float[] q = {e.getX(), e.getY()}; inv.mapPoints(q); return new PointF(q[0], q[1]); }
        private PointF down, last; private int dragMode; private long lastTap; private int cropCorner = -1;
        @Override public boolean onTouchEvent(MotionEvent e) {
            sg.onTouchEvent(e); if (e.getPointerCount() > 1 || sg.isInProgress()) { cur = null; invalidate(); return true; }
            PointF q = img(e); float tol = 28 / vs();
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    down = q; last = q;
                    if (tool == CROP && cropRect != null) { cropCorner = -1; PointF[] cs = {new PointF(cropRect.left, cropRect.top), new PointF(cropRect.right, cropRect.top), new PointF(cropRect.left, cropRect.bottom), new PointF(cropRect.right, cropRect.bottom)};
                        for (int i = 0; i < 4; i++) if (Math.hypot(cs[i].x - q.x, cs[i].y - q.y) < tol * 1.6) cropCorner = i; if (cropCorner < 0 && cropRect.contains(q.x, q.y)) cropCorner = 4; return true; }
                    if (tool == SELECT) { dragMode = 0;
                        if (selected != null) { RectF r = selected.bounds(tp); if (Math.hypot(r.right - q.x, r.bottom - q.y) < tol * 1.5) { dragMode = 2; return true; } }
                        Sh hit = null; for (int i = shapes.size() - 1; i >= 0; i--) if (shapes.get(i).bounds(tp).contains(q.x, q.y)) { hit = shapes.get(i); break; }
                        long now = System.currentTimeMillis(); if (hit != null && hit == selected && hit.type == TEXT && now - lastTap < 350) { editText(); } lastTap = now;
                        selected = hit; dragMode = hit == null ? 0 : 1; if (hit != null) { color = hit.color; fill = hit.fill; } refreshBar(); invalidate(); return true; }
                    if (tool == TEXT) return true;
                    if (tool == NUMBER) { Sh s = newSh(NUMBER); s.n = nextNo++; s.pts.add(q); shapes.add(s); commit(); return true; }
                    cur = newSh(tool); cur.pts.add(q); if (tool != PEN && tool != HILITE) cur.pts.add(new PointF(q.x, q.y)); invalidate(); return true;
                case MotionEvent.ACTION_MOVE:
                    if (tool == CROP && cropRect != null && cropCorner >= 0) { RectF f = fullRect(); float dx = q.x - last.x, dy = q.y - last.y;
                        if (cropCorner == 4) { cropRect.offset(dx, dy); } else { if (cropCorner == 0 || cropCorner == 2) cropRect.left = q.x; else cropRect.right = q.x; if (cropCorner < 2) cropRect.top = q.y; else cropRect.bottom = q.y; cropRect.sort(); }
                        cropRect.intersect(f); last = q; invalidate(); return true; }
                    if (tool == SELECT && selected != null && dragMode == 1) { float dx = q.x - last.x, dy = q.y - last.y; for (PointF pt : selected.pts) { pt.x += dx; pt.y += dy; } last = q; invalidate(); return true; }
                    if (tool == SELECT && selected != null && dragMode == 2) { RectF r = selected.bounds(tp); float ox = r.left, oy = r.top; float sx = Math.max(.1f, (q.x - ox) / Math.max(1, r.width())), sy = Math.max(.1f, (q.y - oy) / Math.max(1, r.height()));
                        if (selected.type == TEXT || selected.type == NUMBER || selected.type == TICK || selected.type == CROSS) { float s1 = Math.max(sx, sy); selected.w *= s1; if (selected.type == TICK || selected.type == CROSS) for (PointF pt : selected.pts) { pt.x = ox + (pt.x - ox) * s1; pt.y = oy + (pt.y - oy) * s1; } }
                        else for (PointF pt : selected.pts) { pt.x = ox + (pt.x - ox) * sx; pt.y = oy + (pt.y - oy) * sy; }
                        invalidate(); return true; }
                    if (cur != null) { if (cur.type == PEN || cur.type == HILITE) cur.pts.add(q); else cur.pts.set(1, q); invalidate(); }
                    return true;
                case MotionEvent.ACTION_UP:
                    if (tool == CROP) { cropCorner = -1; return true; }
                    if (tool == SELECT) { if (selected != null && dragMode > 0 && Math.hypot(q.x - down.x, q.y - down.y) > 2) commit(); dragMode = 0; return true; }
                    if (tool == TEXT) { final PointF at = q; ask("", t -> { if (t.trim().isEmpty()) return; Sh s = newSh(TEXT); s.text = t; s.pts.add(at); shapes.add(s); selected = s; commit(); }); return true; }
                    if (cur != null) { boolean tiny = cur.pts.size() >= 2 && Math.hypot(cur.pts.get(cur.pts.size() - 1).x - cur.pts.get(0).x, cur.pts.get(cur.pts.size() - 1).y - cur.pts.get(0).y) < 3 / vs();
                        if (!tiny || cur.type == TICK || cur.type == CROSS || cur.type == PEN) { shapes.add(cur); commit(); } cur = null; invalidate(); }
                    return true;
            }
            return true;
        }
    }

    interface Got { void got(String t); }
    private void ask(String start, Got g) {
        EditText e = new EditText(this); e.setText(start); e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); e.setMinLines(2);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("Words on the picture").setView(e).setPositiveButton("OK", (d, w) -> g.got(e.getText().toString())).setNegativeButton("Cancel", null).show();
    }
    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_SHORT).show(); }
}
