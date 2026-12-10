package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.AutoCompleteTextView;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;

/** The small panel over whatever app is open: what was taken (text to edit, or the picture to cut and mark),
 *  for which order, what it is — then Send or Keep. */
public class PanelActivity extends Activity {
    static final int INK = 0xFF16202B, MUTED = 0xFF5B6673, LINE = 0xFFC9D1DA;
    static final String[] KINDS = {"Payment receipt", "Invoice / PI", "Packing list", "Inspection report", "Freight / tracking number", "Product info / photo", "Price or quote from the supplier", "Supplier chat", "Note", "Other — decide in MY TOOL"};
    private EditText body;
    private CropView cropView;
    private String shot;
    private boolean done;

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    private TextView cap(String s) { TextView t = new TextView(this); t.setText(s); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(INK); t.setPadding(0, dp(14), 0, dp(4)); return t; }
    private Button small(String s) { Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14); b.setTextColor(INK); b.setMinHeight(dp(44)); b.setMinimumHeight(dp(44)); return b; }
    /** a list adapter whose words are always dark on white, whatever the phone's theme */
    private ArrayAdapter<String> dark(ArrayList<String> items) {
        return new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, items) {
            private View fix(View v) { if (v instanceof TextView) { TextView t = (TextView) v; t.setTextColor(INK); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); t.setBackgroundColor(0xFFFFFFFF); t.setMinHeight(dp(48)); t.setGravity(Gravity.CENTER_VERTICAL); t.setPadding(dp(12), dp(8), dp(12), dp(8)); } return v; }
            @Override public View getView(int p, View c, ViewGroup g) { return fix(super.getView(p, c, g)); }
            @Override public View getDropDownView(int p, View c, ViewGroup g) { return fix(super.getDropDownView(p, c, g)); }
        };
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String text = getIntent().getStringExtra("text");
        shot = getIntent().getStringExtra("shot");
        if (shot == null && getIntent().getBooleanExtra("lastShot", false)) {
            File f = Basket.lastScreenshot(this, 600);
            if (f == null) { Toast.makeText(this, "No screenshot in the last 10 minutes — take one first (and allow MY TOOL Basket to see pictures)", Toast.LENGTH_LONG).show(); finish(); return; }
            shot = f.getAbsolutePath();
        }
        final boolean fromClip = shot == null && (text == null || text.isEmpty());

        ScrollView sv = new ScrollView(this); sv.setBackgroundColor(0xFFFFFFFF);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(20), dp(4), dp(20), dp(8)); sv.addView(root);

        if (shot != null) {
            Bitmap bm = null; try { bm = BitmapFactory.decodeFile(shot); } catch (Throwable ignored) { }
            if (bm != null) {
                root.addView(cap("The picture — drag the blue corners to keep only a part"));
                cropView = new CropView(this); cropView.setBitmap(bm); cropView.setBackgroundColor(0xFF2A2F36);
                root.addView(cropView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(400)));
                LinearLayout tools = new LinearLayout(this); tools.setOrientation(LinearLayout.HORIZONTAL);
                final Button cut = small("✂ Cut"), pen = small("✎ Mark on it"), reset = small("↺ All of it");
                cut.setTypeface(Typeface.DEFAULT_BOLD);
                cut.setOnClickListener(v -> { cropView.setDrawMode(false); cut.setTypeface(Typeface.DEFAULT_BOLD); pen.setTypeface(Typeface.DEFAULT); });
                pen.setOnClickListener(v -> { cropView.setDrawMode(true); pen.setTypeface(Typeface.DEFAULT_BOLD); cut.setTypeface(Typeface.DEFAULT); Toast.makeText(this, "Draw on the picture with your finger", Toast.LENGTH_SHORT).show(); });
                reset.setOnClickListener(v -> cropView.reset());
                final Button edit = small("✏️ Edit"); edit.setTypeface(Typeface.DEFAULT_BOLD);
                edit.setOnClickListener(v -> { try { startActivityForResult(new Intent(this, EditorActivity.class).putExtra("in", shot).putExtra("out", shot), 43); } catch (Exception e) { Toast.makeText(this, "Could not open the editor", Toast.LENGTH_SHORT).show(); } });
                tools.addView(cut, new LinearLayout.LayoutParams(0, dp(48), 1)); tools.addView(pen, new LinearLayout.LayoutParams(0, dp(48), 1.3f)); tools.addView(reset, new LinearLayout.LayoutParams(0, dp(48), 1.5f)); tools.addView(edit, 0, new LinearLayout.LayoutParams(0, dp(48), 1.2f));
                root.addView(tools);
            }
            root.addView(cap("Write something with it (optional)"));
        } else root.addView(cap(fromClip ? "What you copied (you can change it)" : "What you selected (you can change it)"));
        body = new EditText(this); body.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); body.setMinLines(shot != null ? 1 : 2); body.setMaxLines(6);
        body.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); body.setTextColor(INK); body.setHintTextColor(MUTED);
        if (text != null) body.setText(text);
        body.setHint(shot != null ? "e.g. deposit paid today, tracking 1Z999…" : "Paste or type here");
        root.addView(body);
        if (shot == null) {
            Button paste = small("📋 Paste what I copied"); paste.setOnClickListener(v -> { String c = clip(); if (c == null) Toast.makeText(this, "Nothing is copied", Toast.LENGTH_SHORT).show(); else { int s = Math.max(0, body.getSelectionStart()); body.getText().insert(s, c); } });
            root.addView(paste, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        }

        root.addView(cap("For which order"));
        final ArrayList<String> orders = Basket.orders(this);
        final AutoCompleteTextView order = new AutoCompleteTextView(this); order.setSingleLine(true); order.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); order.setThreshold(0); order.setTextColor(INK); order.setHintTextColor(MUTED);
        order.setHint(orders.isEmpty() ? "Type it, e.g. 074" : "Type 074, or press ▾ Orders"); order.setAdapter(dark(orders)); order.setThreshold(1); { String g = guessOrder(text, orders); order.setText(g != null ? g : Basket.workingOn(this)); }
        LinearLayout orow = new LinearLayout(this); orow.setOrientation(LinearLayout.HORIZONTAL); orow.setGravity(Gravity.CENTER_VERTICAL);
        Button pick = small("▾ Orders"); pick.setOnClickListener(v -> pickOrder(order, orders));
        orow.addView(order, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1)); orow.addView(pick, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
        root.addView(orow);

        root.addView(cap("What is it"));
        final Spinner kind = new Spinner(this, Spinner.MODE_DIALOG); ArrayList<String> ks = new ArrayList<>(); for (String k : KINDS) ks.add(k);
        kind.setAdapter(dark(ks)); kind.setPrompt("What is it"); kind.setSelection(shot != null ? 0 : guessKind(text)); kind.setMinimumHeight(dp(52));
        android.graphics.drawable.GradientDrawable box = new android.graphics.drawable.GradientDrawable(); box.setColor(0xFFFFFFFF); box.setStroke(dp(1), LINE); box.setCornerRadius(dp(8)); kind.setBackground(box);
        root.addView(kind, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        /* the person's own AI (only when they typed a key in the app): a better first guess, never overriding what they chose */
        final boolean[] touched = {false};
        order.addTextChangedListener(new android.text.TextWatcher() { public void beforeTextChanged(CharSequence a, int b1, int c1, int d1) { } public void onTextChanged(CharSequence a, int b1, int c1, int d1) { if (order.hasFocus()) touched[0] = true; } public void afterTextChanged(android.text.Editable e) { } });
        kind.setOnTouchListener((v, e) -> { touched[0] = true; return false; });
        final TextView aiLine = new TextView(this); aiLine.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13); aiLine.setTextColor(MUTED); aiLine.setPadding(0, dp(6), 0, 0);
        if (Ai.on(this) && shot == null) {
            root.addView(aiLine);
            final Runnable ask = () -> { String t = body.getText().toString(); if (t.trim().length() < 4) return; aiLine.setText("Asking your AI…");
                Ai.guess(this, t, orders, (k, o, err) -> { if (isFinishing()) return; if (err != null) { aiLine.setText(err + " — using the plain guess"); return; }
                    if (!touched[0]) { if (k >= 0) kind.setSelection(k); if (o != null) order.setText(o); aiLine.setText("Guessed by your AI — change it if it is wrong"); } else aiLine.setText(""); }); };
            body.postDelayed(ask, fromClip ? 1500 : 300);
        }
        final boolean linked = Basket.linked(this);
        TextView where = new TextView(this); where.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14); where.setPadding(0, dp(12), 0, 0);
        where.setTextColor(linked ? 0xFF1B6E3C : 0xFF8A4B00);
        where.setText(linked ? "✔ Goes straight into MY TOOL's inbox. MY TOOL does not open." : "! This phone is not connected yet — Send keeps it in the basket. Open MY TOOL Basket › “Connect to MY TOOL” (once); then what waits goes by itself.");
        root.addView(where);

        AlertDialog dlg = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle("To MY TOOL").setView(sv)
                .setPositiveButton(linked ? "Send" : "Keep — send after connecting", (d, x) -> { if (keep(order, kind)) Basket.sendAny(this); })
                .setNeutralButton("Keep in basket", (d, x) -> { if (keep(order, kind)) Toast.makeText(this, "Kept in the basket (" + Basket.waiting(this) + ")", Toast.LENGTH_SHORT).show(); })
                .setNegativeButton("Cancel", null)
                .setOnDismissListener(d -> { if (!done && shot != null) try { new File(shot).delete(); } catch (Exception ignored) { } finish(); })
                .create();
        dlg.show();
        try { dlg.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); } catch (Exception ignored) { }
        /* Android lets an app read what was copied only while its own window is in front — which it now is */
        if (fromClip) {
            final Runnable read = () -> { if (body.getText().length() > 0) return; String c = clip(); if (c != null) body.setText(c); };
            try { dlg.getWindow().getDecorView().getViewTreeObserver().addOnWindowFocusChangeListener(has -> { if (has) body.postDelayed(read, 150); }); } catch (Exception ignored) { }
            body.postDelayed(read, 500); body.postDelayed(read, 1200);
        }
    }

    /** Smart start: what the text most likely is, by plain rules (no AI). The person can always change it. */
    static int guessKind(String t) {
        if (t == null) return 8; String s = t.toLowerCase();
        if (s.matches("(?s).*\\b(1z[0-9a-z]{16}|[a-z]{2}\\d{9}[a-z]{2}|yt\\d{10,}|sf\\d{10,}|\\d{12,22})\\b.*") || s.contains("tracking") || s.contains("waybill") || s.contains("awb") || s.contains("运单") || s.contains("快递") || s.contains("物流")) return 4;
        if (s.contains("paid") || s.contains("payment") || s.contains("transfer") || s.contains("receipt") || s.contains("已付") || s.contains("付款") || s.contains("转账") || s.contains("收款")) return 0;
        if (s.contains("invoice") || s.contains("proforma") || s.matches("(?s).*\\b(pi|ci)\\b.*") || s.contains("发票") || s.contains("形式发票")) return 1;
        if (s.contains("packing list") || s.contains("carton") || s.contains("ctns") || s.contains("装箱")) return 2;
        if (s.contains("inspection") || s.contains("aql") || s.contains("验货") || s.contains("质检")) return 3;
        if (s.contains("price") || s.contains("quote") || s.contains("moq") || s.contains("报价") || s.contains("单价")) return 6;
        return 8;
    }
    /** An order the text itself names: "074", "#74", "F42" (folder number) — matched against the list received from MY TOOL. */
    static String guessOrder(String t, ArrayList<String> orders) {
        if (t == null || orders == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?i)(?:order|po|#|no\\.?|for)\\s*#?0*(\\d{2,4})\\b|\\bF\\s?(\\d{1,4})\\b").matcher(t);
        while (m.find()) {
            if (m.group(1) != null) { String n = String.format("%03d", Integer.parseInt(m.group(1))); for (String o : orders) if (o.startsWith(n + " ")) return o; }
            if (m.group(2) != null) { String f = "· F" + m.group(2) + " "; for (String o : orders) if (o.contains(f)) return o; }
        }
        return null;
    }

    /** The whole order list in its own window that stays open until one is tapped (the small drop-down closed by itself on some phones). */
    private void pickOrder(final AutoCompleteTextView order, final ArrayList<String> orders) {
        if (orders.isEmpty()) { Toast.makeText(this, "No order list yet — in MY TOOL: Create › Phone helper app › Connect this phone", Toast.LENGTH_LONG).show(); return; }
        final ArrayList<String> items = new ArrayList<>(orders); items.add(0, "— No order: decide in MY TOOL —");
        android.widget.ListView lv = new android.widget.ListView(this); lv.setAdapter(dark(items)); lv.setBackgroundColor(0xFFFFFFFF);
        final AlertDialog d = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("For which order (" + orders.size() + ")").setView(lv).setNegativeButton("Close", null).create();
        lv.setOnItemClickListener((p, v, pos, id) -> { order.setText(pos == 0 ? "" : items.get(pos)); try { order.dismissDropDown(); } catch (Exception ignored) { } d.dismiss(); });
        d.show();
    }

    private String clip() {
        try { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); ClipData cd = cm == null ? null : cm.getPrimaryClip();
            CharSequence t = cd != null && cd.getItemCount() > 0 ? cd.getItemAt(0).coerceToText(this) : null; return t == null || t.toString().trim().isEmpty() ? null : t.toString().trim();
        } catch (Exception e) { return null; }
    }

    private boolean keep(AutoCompleteTextView order, Spinner kindSp) {
        String kind = String.valueOf(kindSp.getSelectedItem()); if (kind.startsWith("Other")) kind = "";
        String f = order.getText().toString().trim(); String t = body.getText().toString().trim();
        if (shot != null) {
            File file = new File(shot);
            if (!file.exists()) { Toast.makeText(this, "The picture is gone — try again", Toast.LENGTH_SHORT).show(); return false; }
            try { if (cropView != null && cropView.changed) { Bitmap r = cropView.result(); if (r != null) try (FileOutputStream out = new FileOutputStream(file)) { r.compress(Bitmap.CompressFormat.PNG, 100, out); } } } catch (Throwable ignored) { }
            Basket.addOwnFile(this, file, file.getName(), f, kind + (t.isEmpty() ? "" : " — " + (t.length() > 120 ? t.substring(0, 120) : t)));
        } else {
            if (t.isEmpty()) { Toast.makeText(this, "Nothing to send — paste or type something first", Toast.LENGTH_LONG).show(); return false; }
            Basket.addText(this, t, "screen", f, kind);
        }
        done = true; return true;
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        super.onActivityResult(req, res, d);
        if (req == 43 && res == RESULT_OK && cropView != null && shot != null) { try { Bitmap bm = BitmapFactory.decodeFile(shot); if (bm != null) { cropView.setBitmap(bm); cropView.reset(); } } catch (Throwable ignored) { } }
    }
}
