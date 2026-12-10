package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/** The basket itself: what waits, how things are taken in (ask / quiet), what is being worked on, and Send. */
public class MainActivity extends Activity {
    private LinearLayout list;
    private TextView head;
    private Button sendBtn;
    private TextView accState, ordState, briefView;
    private Button accBtn, edgeBtn;
    private TextView edgeState;

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    private TextView text(String s, int sp, boolean bold, int color) { TextView t = new TextView(this); t.setText(s); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); if (bold) t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(color); return t; }
    private LinearLayout.LayoutParams lp(int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = dp(top); return p; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setTitle("MY TOOL Basket");
        final int INK = 0xFF16202B, MUTED = 0xFF5B6673;
        ScrollView sv = new ScrollView(this);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(20), dp(20), dp(20), dp(32)); sv.addView(root);

        head = text("", 24, true, INK); root.addView(head);
        Button fileBtn = new Button(this); fileBtn.setText("📄 A file → MY TOOL (PDF, Word, Excel, picture…)"); fileBtn.setAllCaps(false); fileBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        fileBtn.setOnClickListener(v -> startActivity(new Intent(this, StudyActivity.class))); root.addView(fileBtn, lp(10));
        filesBtn = new Button(this); filesBtn.setAllCaps(false); filesBtn.setOnClickListener(v -> FileFind.ask(this, "")); root.addView(filesBtn, lp(4));
        root.addView(text("Share anything to “MY TOOL basket” from WhatsApp, WeChat, Gallery or Files — or select text and choose “MY TOOL basket”. It waits here until you send it. Nothing leaves the phone by itself.", 15, false, MUTED), lp(6));

        edgeState = text("", 16, true, INK); root.addView(edgeState, lp(18));
        root.addView(text("A thin blue tab stays at the right edge over every app (drag it up or down). Copy something in WhatsApp or WeChat, tap the tab, choose the order — it goes to MY TOOL. Take a screenshot and the button comes out by itself. It takes nothing unless you tap.", 14, false, MUTED), lp(4));
        edgeBtn = new Button(this); edgeBtn.setMinHeight(dp(52));
        edgeBtn.setOnClickListener(v -> {
            if (!android.provider.Settings.canDrawOverlays(this)) {
                new AlertDialog.Builder(this).setTitle("Turn on the edge tab").setMessage("In the screen that opens, switch on “Allow permission” for MY TOOL Basket (Appear on top).\n\nIf the switch is grey: Settings › Apps › MY TOOL Basket › ⋮ (top right) › “Allow restricted settings”, then come back.")
                        .setPositiveButton("Open the setting", (d, x) -> { try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + getPackageName()))); } catch (Exception e) { Toast.makeText(this, "Open Settings › Apps › MY TOOL Basket › Appear on top", Toast.LENGTH_LONG).show(); } }).setNegativeButton("Not now", null).show();
                return;
            }
            boolean on = !Basket.prefs(this).getBoolean("edge", true) || EdgeService.inst == null;
            Basket.prefs(this).edit().putBoolean("edge", on).apply();
            if (on) { askPictures(); EdgeService.startIfWanted(this); } else EdgeService.stop(this);
            root.postDelayed(this::refresh, 600);
        });
        root.addView(edgeBtn, lp(8));
        accState = text("", 16, true, INK); root.addView(accState, lp(22));
        root.addView(text("With the button on: press and hold a message or photo, select text or tap Copy in WhatsApp, WeChat or any app and a small “→ MY TOOL” button shows at the right edge for a few seconds. Tap it and choose the order. “This screen” sends a picture of what you see. It takes nothing unless you tap.", 14, false, MUTED), lp(4));
        accBtn = new Button(this); accBtn.setMinHeight(dp(52));
        accBtn.setOnClickListener(v -> new AlertDialog.Builder(this).setTitle("Turn on the screen button")
                .setMessage("1. In the list that opens, tap “Installed apps” (or “Downloaded apps”), then “MY TOOL Basket”, and switch it on.\n\n2. If the switch is grey and says “Restricted setting”: go to Settings › Apps › MY TOOL Basket › ⋮ (top right) › “Allow restricted settings”, then come back and switch it on.\n\nAndroid shows a strong warning for every app that asks this. This app only acts when you tap its button.")
                .setPositiveButton("Open the settings", (d, x) -> { try { startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)); } catch (Exception e) { Toast.makeText(this, "Open Settings › Accessibility yourself", Toast.LENGTH_LONG).show(); } })
                .setNegativeButton("Not now", null).show());
        root.addView(accBtn, lp(8));
        Button test = new Button(this); test.setText("Test: show the button now"); test.setMinHeight(dp(48));
        test.setOnClickListener(v -> { if (MtAccess.inst == null) Toast.makeText(this, "The screen button is not running. Switch it OFF and ON again in Accessibility › Installed apps › MY TOOL Basket.", Toast.LENGTH_LONG).show(); else { MtAccess.inst.showPill(); Toast.makeText(this, "Look at the right edge of the screen", Toast.LENGTH_SHORT).show(); } });
        root.addView(test, lp(4));
        android.widget.CheckBox tabBox = new android.widget.CheckBox(this); tabBox.setText("Keep a thin tab at the right edge all the time (tap it any time)"); tabBox.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15); tabBox.setMinHeight(dp(48));
        tabBox.setChecked(Basket.prefs(this).getBoolean("tab", true));
        tabBox.setOnCheckedChangeListener((b2, on) -> { Basket.prefs(this).edit().putBoolean("tab", on).apply(); if (MtAccess.inst != null) MtAccess.inst.syncTab(); });
        root.addView(tabBox, lp(2));
        ordState = text("", 14, false, MUTED); root.addView(ordState, lp(8));
        root.addView(text("What MY TOOL says now", 13, true, MUTED), lp(18));
        briefView = text("", 15, false, 0xFF16202B); briefView.setTextIsSelectable(true); root.addView(briefView, lp(4));
        Button conn = new Button(this); conn.setText("Connect to MY TOOL"); conn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17); conn.setAllCaps(false); conn.setMinHeight(dp(52));
        conn.setOnClickListener(v -> { try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(Basket.TOOL_URL + "?helper=connect"))); } catch (Exception e) { Toast.makeText(this, "Open mytool.vartleaves.com › Create › Phone helper app", Toast.LENGTH_LONG).show(); } });
        root.addView(conn, lp(4));
        Button pasteCode = new Button(this); pasteCode.setText("…or paste the connect code copied in MY TOOL"); pasteCode.setAllCaps(false); pasteCode.setMinHeight(dp(48));
        pasteCode.setOnClickListener(v -> { try { ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE); ClipData cd = cm == null ? null : cm.getPrimaryClip(); CharSequence t = cd != null && cd.getItemCount() > 0 ? cd.getItemAt(0).coerceToText(this) : null;
            if (t == null || !t.toString().trim().startsWith("mytoolbasket://")) { Toast.makeText(this, "Nothing to paste: in MY TOOL press “Connect this phone”, then “Copy the code”", Toast.LENGTH_LONG).show(); return; }
            Toast.makeText(this, Basket.applyLink(this, android.net.Uri.parse(t.toString().trim())), Toast.LENGTH_LONG).show(); refresh(); } catch (Exception e) { Toast.makeText(this, "The code could not be read", Toast.LENGTH_LONG).show(); } });
        root.addView(pasteCode, lp(2));

        sendBtn = new Button(this); sendBtn.setText("Send to MY TOOL"); sendBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17); sendBtn.setMinHeight(dp(56));
        sendBtn.setOnClickListener(v -> doSend()); root.addView(sendBtn, lp(18));

        LinearLayout row = new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL);
        Button paste = new Button(this); paste.setText("Add what I copied"); paste.setOnClickListener(v -> addCopied());
        Button open = new Button(this); open.setText("Open MY TOOL"); open.setOnClickListener(v -> Basket.openTool(this));
        row.addView(paste, new LinearLayout.LayoutParams(0, dp(52), 1)); row.addView(open, new LinearLayout.LayoutParams(0, dp(52), 1)); root.addView(row, lp(8));

        root.addView(text("Working on", 13, true, MUTED), lp(22));
        final android.widget.AutoCompleteTextView work = new android.widget.AutoCompleteTextView(this); work.setHint("Tap to choose an order, or type 074 — goes with everything you add"); work.setSingleLine(true); work.setThreshold(0); work.setText(Basket.workingOn(this));
        work.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_dropdown_item_1line, Basket.orders(this)));
        work.setThreshold(1);
        Button workPick = new Button(this); workPick.setText("▾ Choose the order from the list"); workPick.setAllCaps(false); workPick.setMinHeight(dp(48));
        workPick.setOnClickListener(v -> { final java.util.ArrayList<String> os = Basket.orders(this); if (os.isEmpty()) { Toast.makeText(this, "No order list yet — connect to MY TOOL first", Toast.LENGTH_LONG).show(); return; }
            final String[] arr = new String[os.size() + 1]; arr[0] = "— None —"; for (int k = 0; k < os.size(); k++) arr[k + 1] = os.get(k);
            new AlertDialog.Builder(this).setTitle("Working on").setItems(arr, (d2, which) -> work.setText(which == 0 ? "" : arr[which])).setNegativeButton("Close", null).show(); });
        work.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int c, int d) { }
            public void onTextChanged(CharSequence s, int a, int c, int d) { }
            public void afterTextChanged(Editable e) { Basket.setWorkingOn(MainActivity.this, e.toString()); }
        });
        root.addView(work, lp(2));
        root.addView(workPick, lp(2));

        root.addView(text("When I share something", 13, true, MUTED), lp(18));
        RadioGroup rg = new RadioGroup(this);
        RadioButton ask = new RadioButton(this); ask.setId(View.generateViewId()); ask.setText("Ask: send now or keep collecting"); ask.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); ask.setMinHeight(dp(48));
        RadioButton quiet = new RadioButton(this); quiet.setId(View.generateViewId()); quiet.setText("Quiet: just keep it, I send later"); quiet.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); quiet.setMinHeight(dp(48));
        rg.addView(ask); rg.addView(quiet); rg.check(Basket.quiet(this) ? quiet.getId() : ask.getId());
        rg.setOnCheckedChangeListener((g, id) -> Basket.setQuiet(this, id == quiet.getId()));
        root.addView(rg, lp(2));

        root.addView(text("The edge tab — your way", 13, true, MUTED), lp(22));
        {
            final android.content.SharedPreferences P = Basket.prefs(this);
            android.widget.Spinner size = new android.widget.Spinner(this); size.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"Size: small", "Size: normal", "Size: big"})); size.setSelection(EdgeService.sizeOf(this));
            size.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() { public void onItemSelected(android.widget.AdapterView<?> a, View v, int pos, long id) { if (pos != EdgeService.sizeOf(MainActivity.this)) { P.edit().putInt("edgeSize", pos).apply(); EdgeService.refresh(MainActivity.this); } } public void onNothingSelected(android.widget.AdapterView<?> a) { } });
            root.addView(size, lp(2));
            android.widget.Spinner side = new android.widget.Spinner(this); side.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"Side: right edge", "Side: left edge"})); side.setSelection(EdgeService.leftSide(this) ? 1 : 0);
            side.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() { public void onItemSelected(android.widget.AdapterView<?> a, View v, int pos, long id) { if ((pos == 1) != EdgeService.leftSide(MainActivity.this)) { P.edit().putBoolean("edgeLeft", pos == 1).apply(); EdgeService.refresh(MainActivity.this); } } public void onNothingSelected(android.widget.AdapterView<?> a) { } });
            root.addView(side, lp(2));
            root.addView(text("How strong the tab is (40–100 %)", 14, false, MUTED), lp(6));
            android.widget.SeekBar al = new android.widget.SeekBar(this); al.setMax(60); al.setProgress(EdgeService.alphaOf(this) - 40);
            al.setOnSeekBarChangeListener(new android.widget.SeekBar.OnSeekBarChangeListener() { public void onProgressChanged(android.widget.SeekBar b, int v, boolean u) { } public void onStartTrackingTouch(android.widget.SeekBar b) { } public void onStopTrackingTouch(android.widget.SeekBar b) { P.edit().putInt("edgeAlpha", 40 + b.getProgress()).apply(); EdgeService.refresh(MainActivity.this); } });
            root.addView(al, lp(2));
            android.widget.Spinner secs = new android.widget.Spinner(this); final int[] S = {4, 7, 10, 15}; secs.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"Menu stays out 4 s", "Menu stays out 7 s", "Menu stays out 10 s", "Menu stays out 15 s"}));
            int cur = EdgeService.secsOf(this); for (int k = 0; k < S.length; k++) if (S[k] == cur) secs.setSelection(k);
            secs.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() { public void onItemSelected(android.widget.AdapterView<?> a, View v, int pos, long id) { P.edit().putInt("edgeSecs", S[pos]).apply(); } public void onNothingSelected(android.widget.AdapterView<?> a) { } });
            root.addView(secs, lp(2));
            String[][] B = {{"file", "Show “📄 A file → MY TOOL”"}, {"copied", "Show “What I copied → MY TOOL”"}, {"shot", "Show “Last screenshot → MY TOOL”"}};
            for (String[] bb : B) { android.widget.CheckBox cb = new android.widget.CheckBox(this); cb.setText(bb[1]); cb.setTextColor(INK); cb.setChecked(EdgeService.btnOn(this, bb[0])); final String k = bb[0]; cb.setOnCheckedChangeListener((x, on) -> P.edit().putBoolean("edgeBtn_" + k, on).apply()); root.addView(cb, lp(2)); }
            android.widget.CheckBox auto = new android.widget.CheckBox(this); auto.setText("When I take a screenshot, show the menu by itself"); auto.setTextColor(INK); auto.setChecked(EdgeService.autoShot(this)); auto.setOnCheckedChangeListener((x, on) -> P.edit().putBoolean("edgeAutoShot", on).apply()); root.addView(auto, lp(2));
            android.widget.CheckBox study = new android.widget.CheckBox(this); study.setText("Files I share to MY TOOL Basket: read them first (what it is, which order)"); study.setTextColor(INK); study.setChecked(P.getBoolean("studyShared", true)); study.setOnCheckedChangeListener((x, on) -> P.edit().putBoolean("studyShared", on).apply()); root.addView(study, lp(2));
        }
        root.addView(text("Your own AI (optional)", 13, true, MUTED), lp(22));
        root.addView(text("Without it the helper guesses by plain rules. With your own Google Gemini key it guesses better what a text is and which order it is for. The key stays only in this app on this phone. What goes to Google: the text in the panel and the short names of your open orders — never pictures. On Google's FREE plan that content may be used by Google to improve its products; on a paid plan it is not.", 14, false, MUTED), lp(4));
        final EditText aiKey = new EditText(this); aiKey.setHint("Gemini API key (empty = off)"); aiKey.setSingleLine(true); aiKey.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD); aiKey.setText(Ai.key(this));
        root.addView(aiKey, lp(2));
        final EditText aiModel = new EditText(this); aiModel.setHint("Model (default gemini-2.5-flash-lite)"); aiModel.setSingleLine(true); aiModel.setText(Basket.prefs(this).getString("aiModel", ""));
        root.addView(aiModel, lp(2));
        Button aiSave = new Button(this); aiSave.setText("Save and test the AI"); aiSave.setAllCaps(false); aiSave.setMinHeight(dp(48));
        aiSave.setOnClickListener(v -> { Basket.prefs(this).edit().putString("aiKey", aiKey.getText().toString().trim()).putString("aiModel", aiModel.getText().toString().trim()).apply();
            if (!Ai.on(this)) { Toast.makeText(this, "AI is off — plain rules are used", Toast.LENGTH_SHORT).show(); return; }
            Toast.makeText(this, "Asking…", Toast.LENGTH_SHORT).show();
            Ai.guess(this, "Tracking number for your goods: 1Z999AA10123456784, shipped today", Basket.orders(this), (k, o, err) -> Toast.makeText(this, err != null ? err : k == 4 ? "The AI works ✓ (it said: Freight / tracking number)" : "The AI answered, but oddly (kind " + k + ") — it will still only be a first guess", Toast.LENGTH_LONG).show()); });
        root.addView(aiSave, lp(2));
        root.addView(text("Widget: press and hold an empty place on the home screen › Widgets › MY TOOL Basket.", 14, false, MUTED), lp(14));
        root.addView(text("In the basket", 13, true, MUTED), lp(22));
        list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list, lp(4));

        Button clear = new Button(this); clear.setText("Empty the basket");
        clear.setOnClickListener(v -> new AlertDialog.Builder(this).setTitle("Empty the basket?").setMessage("Everything in the basket is removed from this phone's basket. What was already sent to MY TOOL stays in MY TOOL.")
                .setPositiveButton("Empty", (d, x) -> { Basket.clear(this, false); refresh(); }).setNegativeButton("No", null).show());
        root.addView(clear, lp(16));

        setContentView(sv);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 7);
        handle(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); handle(i); }
    private Button filesBtn;
    private void handle(Intent i) {
        if (i != null && i.getBooleanExtra("send", false)) { i.removeExtra("send"); doSend(); }
        /* used by the build check: opens the panel with a made-up picture, so the panel is proven to open */
        if (i != null && i.getBooleanExtra("demoPanel", false)) { i.removeExtra("demoPanel"); try {
            android.graphics.Bitmap bm = android.graphics.Bitmap.createBitmap(720, 1560, android.graphics.Bitmap.Config.ARGB_8888); new android.graphics.Canvas(bm).drawColor(0xFF88AACC);
            java.io.File f = new java.io.File(Basket.dir(this), "screen-demo.png"); try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { bm.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); }
            startActivity(new Intent(this, PanelActivity.class).putExtra("shot", f.getAbsolutePath())); } catch (Exception ignored) { } }
        /* used by the build check: reads the made-up files the check put in this app's own folder (invented test order only if the phone has no order list) */
        if (i != null && i.getBooleanExtra("demoStudy", false)) { i.removeExtra("demoStudy"); try {
            if (Basket.prefs(this).getString("brief", "").isEmpty()) Basket.prefs(this).edit().putString("brief", "{\"n\":1,\"orders\":[{\"k\":\"953\",\"t\":\"953 · Test handle · 4 ctn\",\"pi\":\"WAP-TEST-0953\",\"total\":33200,\"cur\":\"RMB\",\"leftN\":23200,\"sup\":\"Testco Hardware\",\"skus\":[\"TST-HANDLE-01\"]}]}").apply();
            java.util.ArrayList<android.net.Uri> us = new java.util.ArrayList<>(); java.io.File[] fs = new java.io.File(getExternalFilesDir(null), "demo").listFiles();
            if (fs != null) { java.util.Arrays.sort(fs); for (java.io.File f : fs) us.add(android.net.Uri.fromFile(f)); }
            android.util.Log.i("MTStudy", "demo dir " + new java.io.File(getExternalFilesDir(null), "demo") + " files " + (fs == null ? "null" : String.valueOf(fs.length)));
            if (us.isEmpty()) { /* could not read the pushed files: make the same kind of files here */
                java.io.File dd = new java.io.File(getCacheDir(), "demo"); dd.mkdirs();
                android.graphics.pdf.PdfDocument pd = new android.graphics.pdf.PdfDocument(); android.graphics.pdf.PdfDocument.Page pg = pd.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, 1).create());
                android.graphics.Paint pt = new android.graphics.Paint(); pt.setTextSize(14); int y = 60;
                for (String t : new String[]{"COMMERCIAL INVOICE", "Invoice No.: WAP-TEST-0953", "Seller: Testco Hardware Co., Ltd", "Item TST-HANDLE-01 window handle 2000 pcs", "Total Amount: RMB 33,200.00", "Balance due: 23,200.00"}) { pg.getCanvas().drawText(t, 40, y, pt); y += 24; }
                pd.finishPage(pg); java.io.File pf = new java.io.File(dd, "a-invoice.pdf"); try (java.io.FileOutputStream o = new java.io.FileOutputStream(pf)) { pd.writeTo(o); } pd.close(); us.add(android.net.Uri.fromFile(pf));
                android.graphics.Bitmap bm = android.graphics.Bitmap.createBitmap(900, 500, android.graphics.Bitmap.Config.ARGB_8888); android.graphics.Canvas cv = new android.graphics.Canvas(bm); cv.drawColor(0xFFFFFFFF); pt.setTextSize(40); pt.setColor(0xFF000000); y = 80;
                for (String t : new String[]{"PAYMENT RECEIPT", "Paid to Testco Hardware", "Amount 23,200.00 RMB", "For order 953"}) { cv.drawText(t, 40, y, pt); y += 80; }
                java.io.File bf = new java.io.File(dd, "b-receipt.png"); try (java.io.FileOutputStream o = new java.io.FileOutputStream(bf)) { bm.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); } us.add(android.net.Uri.fromFile(bf)); }
            startActivity(new Intent(this, StudyActivity.class).putParcelableArrayListExtra("uris", us).putExtra("pick", false)); } catch (Exception ignored) { } }
        if (i != null && i.getStringExtra("askFiles") != null) { String nm = i.getStringExtra("askFiles"); i.removeExtra("askFiles"); FileFind.ask(this, nm); }
        /* used by the build check: the same steps as tapping "📄 <name> → MY TOOL" on the screen button */
        if (i != null && i.getStringExtra("demoFind") != null) { String tx = i.getStringExtra("demoFind"); i.removeExtra("demoFind"); java.util.ArrayList<String> ns = FileFind.namesIn(tx); android.util.Log.i("MTStudy", "names in '" + tx + "' → " + ns); if (!ns.isEmpty()) FileFind.take(this, ns.get(0)); else { java.util.ArrayList<String> hs = FileFind.hintsText(tx.replace(" | ", "\n")); android.util.Log.i("MTStudy", "hints from text " + hs); FileFind.take(this, "", hs); } }
        if (i != null && i.getBooleanExtra("demoEdit", false)) { i.removeExtra("demoEdit"); try {
            android.graphics.Bitmap bm = android.graphics.Bitmap.createBitmap(1080, 1600, android.graphics.Bitmap.Config.ARGB_8888); new android.graphics.Canvas(bm).drawColor(0xFFDDE6EE);
            java.io.File f = new java.io.File(Basket.dir(this), "edit-demo.png"); try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { bm.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); }
            startActivity(new Intent(this, EditorActivity.class).putExtra("in", f.getAbsolutePath()).putExtra("out", f.getAbsolutePath()).putExtra("demo", true)); } catch (Exception ignored) { } }
        if (i != null && i.getBooleanExtra("demoPill", false)) { i.removeExtra("demoPill"); if (MtAccess.inst != null) MtAccess.inst.showPill(); }
        if (i != null && i.getBooleanExtra("demoText", false)) { i.removeExtra("demoText"); startActivity(new Intent(this, PanelActivity.class).putExtra("text", "Tracking 1Z999AA10123456784")); }
    }
    @Override protected void onResume() { super.onResume(); EdgeService.startIfWanted(this); refresh(); Basket.check(this, (ok, t) -> { if (!isFinishing()) refresh(); }); Basket.notifyBasket(this); if (head != null) head.postDelayed(this::refresh, 700); }

    private void askPictures() {
        try { String p = Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE;
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{p}, 8); } catch (Exception ignored) { }
    }

    private void doSend() {
        if (Basket.waiting(this) == 0) { Toast.makeText(this, "The basket is empty", Toast.LENGTH_SHORT).show(); return; }
        if (Basket.linked(this)) { sendBtn.setEnabled(false); sendBtn.setText("Sending…"); Basket.deliver(this, (s, f, w) -> { Toast.makeText(this, f == 0 ? s + " sent to MY TOOL ✓" : (s > 0 ? s + " sent · " : "") + f + " not sent: " + w, Toast.LENGTH_LONG).show(); refresh(); }); return; }
        Toast.makeText(this, "Not connected yet — they stay in the basket. Press “Connect to MY TOOL” first; then they go by themselves.", Toast.LENGTH_LONG).show();
        refresh();
    }

    private void addCopied() {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData cd = cm == null ? null : cm.getPrimaryClip();
            CharSequence t = cd != null && cd.getItemCount() > 0 ? cd.getItemAt(0).coerceToText(this) : null;
            if (t == null || t.toString().trim().isEmpty()) { Toast.makeText(this, "Nothing copied", Toast.LENGTH_SHORT).show(); return; }
            Basket.addText(this, t.toString(), "copied"); refresh();
        } catch (Exception e) { Toast.makeText(this, "Could not read what was copied", Toast.LENGTH_SHORT).show(); }
    }

    private void refresh() {
        if (filesBtn != null) { boolean ok = FileFind.canRead(); filesBtn.setText(ok ? "Picking up files from WhatsApp / Downloads: ON ✓" : "Allow picking up files from WhatsApp / Downloads (once)"); filesBtn.setEnabled(!ok); }
        final int INK = 0xFF16202B, MUTED = 0xFF5B6673;
        boolean on = MtAccess.inst != null;
        try { String en = android.provider.Settings.Secure.getString(getContentResolver(), android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES); if (en != null && en.contains(getPackageName() + "/")) on = true; } catch (Exception ignored) { }
        boolean ov = android.provider.Settings.canDrawOverlays(this), run = EdgeService.inst != null;
        boolean pics = checkSelfPermission(Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
        if (MtAccess.inst != null) { edgeState.setText("Edge tab: not needed — the screen button below is running"); edgeBtn.setEnabled(false); } else { edgeBtn.setEnabled(true);
        edgeState.setText(run ? "Edge tab: ON" + (pics ? "" : " — screenshots not allowed yet (turn it off and on to allow “all photos”)") : ov ? "Edge tab: OFF" : "Edge tab: OFF — needs “Appear on top”");
        edgeBtn.setText(run ? "Turn the edge tab off" : "Turn on the edge tab"); }
        boolean lite = false; try { lite = getPackageManager().getPackageInfo(getPackageName(), 0).versionName.endsWith("-lite"); } catch (Exception ignored) { }
        if (lite) { accState.setText("Screen button: not in this (lite) version"); accBtn.setEnabled(false); }
        else accState.setText(MtAccess.inst != null ? "Screen button: ON and running" : on ? "Screen button: ON in Settings, but NOT running — switch it off and on again there" : "Screen button: OFF");
        accBtn.setText(on ? "Screen button settings" : "Turn on the screen button");
        int no = Basket.orders(this).size();
        boolean lk = Basket.linked(this);
        String link = lk ? (Basket.prefs(this).getBoolean("linkOk", true) ? "Connected to MY TOOL: YES ✓ — things go straight into MY TOOL's inbox, MY TOOL does not open.\n" : "Connected to MY TOOL: the link is OFF — press “Connect to MY TOOL” once more.\n") : "Connected to MY TOOL: NO — press the big button “Connect to MY TOOL” below. It opens MY TOOL: tap “Yes, connect”, then “Open MY TOOL Basket”. Once only.\n";
        { String bt = Basket.briefText(this); briefView.setText(bt.isEmpty() ? "Nothing yet — it comes by itself once MY TOOL is open on the Owner's computer (every 10 minutes) and this app is opened." : bt); }
        ordState.setText(link + (no == 0 ? "Order list: not received yet. In MY TOOL open Create › “Phone helper app” › “Send my open orders to the phone”." : "Order list: " + no + " orders, received " + DateFormat.format("d MMM HH:mm", Basket.ordersAt(this))));
        JSONArray a = Basket.items(this); int n = Basket.waiting(this);
        head.setText(n == 0 ? "Basket is empty" : n + (n == 1 ? " thing waits" : " things wait"));
        try { String vn = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; setTitle("MY TOOL Basket · build " + vn.replaceAll(".*\\.", "")); } catch (Exception ignored) { }
        sendBtn.setEnabled(n > 0); sendBtn.setText(n > 0 ? "Send " + n + " to MY TOOL" : "Send to MY TOOL");
        list.removeAllViews();
        if (a.length() == 0) { list.addView(text("Nothing here yet.", 15, false, MUTED)); return; }
        boolean anySent = false;
        for (int i = a.length() - 1; i >= 0; i--) {
            final int ix = i; JSONObject o = a.optJSONObject(i); boolean sent = o.optBoolean("sent"); anySent |= sent;
            LinearLayout r = new LinearLayout(this); r.setOrientation(LinearLayout.HORIZONTAL); r.setGravity(Gravity.CENTER_VERTICAL); r.setPadding(0, dp(10), 0, dp(10));
            LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL);
            boolean file = "file".equals(o.optString("kind"));
            String main = file ? o.optString("name") : o.optString("text"); if (main.length() > 140) main = main.substring(0, 140) + "…";
            c.addView(text(main, 16, !sent, sent ? MUTED : INK));
            String f = o.optString("for", ""); if (!o.optString("what", "").isEmpty()) f = f.isEmpty() ? o.optString("what") : f + " · " + o.optString("what");
            String sub = (file ? "File" + (o.optLong("size") > 0 ? " · " + Math.max(1, o.optLong("size") / 1024) + " KB" : "") : "Text") + " · " + DateFormat.format("d MMM HH:mm", o.optLong("at")) + (f.isEmpty() ? "" : " · for " + f) + (sent ? " · sent to MY TOOL" : "") + (o.optString("err", "").isEmpty() || sent ? "" : " · NOT SENT: " + o.optString("err"));
            c.addView(text(sub, 13, false, MUTED));
            r.addView(c, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            Button x = new Button(this); x.setText("Remove"); x.setOnClickListener(v -> { Basket.remove(this, ix); refresh(); });
            r.addView(x, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)));
            list.addView(r);
        }
        if (anySent) { Button cs = new Button(this); cs.setText("Remove what was already sent"); cs.setOnClickListener(v -> { Basket.clear(this, true); refresh(); }); list.addView(cs, lp(6)); }
    }
}
