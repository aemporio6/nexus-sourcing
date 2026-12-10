package com.vartleaves.mytool.basket;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.util.List;

/** Shows a small "MY TOOL" button at the edge of the screen when text is selected or Copy is tapped in any app.
 *  It takes nothing by itself: only a tap on the button opens the panel. */
public class MtAccess extends AccessibilityService {
    static MtAccess inst;
    private final Handler h = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private View pill;
    private String sel = "";
    private final Runnable hide = this::hidePill;

    @Override protected void onServiceConnected() { android.util.Log.i("MTStudy", "screen button service connected"); inst = this; wm = (WindowManager) getSystemService(WINDOW_SERVICE); EdgeService.stop(this); syncTab(); }
    @Override public boolean onUnbind(Intent i) { inst = null; hidePill(); hideTab(); return super.onUnbind(i); }
    @Override public void onDestroy() { inst = null; hidePill(); hideTab(); super.onDestroy(); }
    @Override public void onInterrupt() { }
    /** file names on the screen right now (the pressed / selected item first) */
    java.util.ArrayList<String> names = new java.util.ArrayList<>(), hintWords = new java.util.ArrayList<>(); boolean fileLike;
    /** show the button AT ONCE, then read the screen in the background and add the file's name when found */
    void quick(AccessibilityEvent e) {
        names = new java.util.ArrayList<>(); hintWords = new java.util.ArrayList<>(); fileLike = false;
        AccessibilityNodeInfo src = null; try { src = e == null ? null : e.getSource(); } catch (Exception ignored) { }
        showPill();
        final AccessibilityNodeInfo s0 = src; final String sl = sel;
        new Thread(() -> {
            java.util.ArrayList<String> ns = new java.util.ArrayList<>(), hw = new java.util.ArrayList<>(); boolean fl = false;
            try { ns.addAll(FileFind.namesIn(sl)); } catch (Exception ignored) { }
            try { fl = FileFind.looksLikeFile(s0); if (fl) hw = FileFind.hints(s0); } catch (Exception ignored) { }
            try { for (String n : FileFind.namesOnScreen(s0, getRootInActiveWindow())) if (!ns.contains(n) && ns.size() < 2) ns.add(n); } catch (Exception ignored) { }
            final java.util.ArrayList<String> fns = ns, fhw = hw; final boolean ffl = fl;
            if (!fns.isEmpty() || ffl) h.post(() -> { if (pill == null) return; names = fns; hintWords = fhw; fileLike = ffl; showPill(); });
        }).start();
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        try {
            if (e == null || e.getPackageName() == null || getPackageName().contentEquals(e.getPackageName())) return;
            if (!Basket.prefs(this).getBoolean("pill", true)) return;
            int t = e.getEventType();
            if (t == AccessibilityEvent.TYPE_VIEW_TEXT_SELECTION_CHANGED) {
                if (e.isPassword()) return;
                int a = e.getFromIndex(), b = e.getToIndex();
                if (a > b) { int x = a; a = b; b = x; }
                CharSequence full = null;
                List<CharSequence> tx = e.getText();
                if (tx != null && !tx.isEmpty()) full = tx.get(0);
                if (full == null) { AccessibilityNodeInfo n = e.getSource(); if (n != null) full = n.getText(); }
                if (full != null && a >= 0 && b > a && b <= full.length()) {
                    String s = full.subSequence(a, b).toString();
                    if (s.trim().length() >= 2) { sel = s; quick(e); }
                }
            } else if (t == AccessibilityEvent.TYPE_VIEW_LONG_CLICKED) {
                /* a long press is how a message, a photo or a word gets picked in WhatsApp, WeChat, Gallery… */
                sel = ""; quick(e);
            } else if (t == AccessibilityEvent.TYPE_VIEW_CLICKED) {
                StringBuilder sb = new StringBuilder();
                if (e.getContentDescription() != null) sb.append(e.getContentDescription()).append(' ');
                try { AccessibilityNodeInfo n = e.getSource(); if (n != null) { if (n.getContentDescription() != null) sb.append(n.getContentDescription()).append(' '); if (n.getText() != null && n.getText().length() <= 24) sb.append(n.getText()).append(' '); } } catch (Exception ignored) { }
                List<CharSequence> tx = e.getText();
                if (tx != null) for (CharSequence c : tx) if (c != null) sb.append(c).append(' ');
                String l = sb.toString().trim().toLowerCase();
                if (l.length() > 0 && l.length() <= 60 && (l.contains("copy") || l.contains("复制") || l.contains("拷贝"))) { sel = ""; quick(e); }
            }
        } catch (Exception ignored) { }
    }

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    private TextView part(String s, boolean main) {
        TextView t = new TextView(this); t.setText(s); t.setTextColor(0xFFFFFFFF); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, main ? 15 : 14);
        t.setTypeface(Typeface.DEFAULT_BOLD); t.setGravity(Gravity.CENTER); t.setPadding(dp(16), 0, dp(16), 0); t.setMinHeight(dp(48)); t.setMinimumHeight(dp(48));
        return t;
    }

    private View tab;
    /** A thin tab that stays at the edge (a setting in the app): one tap opens the two buttons. */
    void syncTab() {
        boolean want = Basket.prefs(this).getBoolean("tab", true) && Basket.prefs(this).getBoolean("pill", true);
        if (!want || pill != null) { hideTab(); return; }
        if (tab != null || wm == null) return;
        try {
            View v = new View(this); GradientDrawable bg = new GradientDrawable(); bg.setColor(0xCC1F4E79); float r = dp(8); bg.setCornerRadii(new float[]{r, r, 0, 0, 0, 0, r, r}); v.setBackground(bg);
            v.setContentDescription("MY TOOL button"); v.setOnClickListener(x -> { sel = ""; quick(null); });
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(dp(14), dp(72), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.END | Gravity.CENTER_VERTICAL; wm.addView(v, lp); tab = v;
        } catch (Exception ignored) { tab = null; }
    }
    private void hideTab() { try { if (tab != null && wm != null) wm.removeView(tab); } catch (Exception ignored) { } tab = null; }

    void showPill() {
        h.removeCallbacks(hide); hideTab();
        if (pill != null) { try { wm.removeView(pill); } catch (Exception ignored) { } pill = null; }
        try {
            {
                LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL);
                GradientDrawable bg = new GradientDrawable(); bg.setColor(0xF01F4E79); float r = dp(16); bg.setCornerRadii(new float[]{r, r, 0, 0, 0, 0, r, r}); box.setBackground(bg);
                TextView a = part("📝 Text I copied → MY TOOL", false); a.setContentDescription("Send what is selected or copied to MY TOOL");
                a.setOnClickListener(v -> { String s = sel; hidePill(); openPanel(s, null); });
                View line = new View(this); line.setBackgroundColor(0x55FFFFFF);
                TextView b = part("This screen", false); b.setContentDescription("Send a picture of this screen to MY TOOL");
                b.setOnClickListener(v -> { hidePill(); h.postDelayed(this::shoot, 350); });
                for (String nm : names) {
                    String shown = nm.length() > 26 ? nm.substring(0, 12) + "…" + nm.substring(nm.length() - 12) : nm;
                    TextView fn = part("📄 " + shown + " → MY TOOL", true); fn.setContentDescription("Pick up the file " + nm + " and read it");
                    fn.setOnClickListener(v -> { hidePill(); FileFind.take(this, nm); });
                    box.addView(fn); View ln = new View(this); ln.setBackgroundColor(0x55FFFFFF); box.addView(ln, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1));
                }
                if (names.isEmpty() && fileLike) {
                    TextView tf = part("📄 This file → MY TOOL", true); tf.setContentDescription("Pick up the pressed file and read it");
                    final java.util.ArrayList<String> hw = hintWords; tf.setOnClickListener(v -> { hidePill(); FileFind.take(this, "", hw); });
                    box.addView(tf); View lt = new View(this); lt.setBackgroundColor(0x55FFFFFF); box.addView(lt, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1));
                }
                TextView rf = part("🕘 Newest files → MY TOOL", false); rf.setContentDescription("Choose from the newest files of WhatsApp and Downloads");
                rf.setOnClickListener(v -> { hidePill(); FileFind.take(this, "", null); });
                box.addView(rf); View lr = new View(this); lr.setBackgroundColor(0x55FFFFFF); box.addView(lr, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1));
                TextView fl = part("📂 Choose from all files", false); fl.setContentDescription("Choose a file (PDF, Word, Excel, picture) for MY TOOL");
                fl.setOnClickListener(v -> { hidePill(); try { startActivity(new Intent(this, StudyActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { } });
                View line2 = new View(this); line2.setBackgroundColor(0x55FFFFFF);
                if (EdgeService.btnOn(this, "file")) { box.addView(fl); box.addView(line2, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1)); }
                box.addView(a); box.addView(line, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1)); box.addView(b);
                WindowManager.LayoutParams lp = new WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
                lp.gravity = Gravity.END | Gravity.CENTER_VERTICAL;
                wm.addView(box, lp); pill = box;
                android.util.Log.i("MTStudy", "screen button shown: " + box.getChildCount() / 2 + " choices, names " + names + ", file-like " + fileLike);
            }
        } catch (Exception ex) { pill = null; android.util.Log.w("MTStudy", "screen button failed", ex); }
        h.postDelayed(hide, 6000);
    }

    private void hidePill() {
        h.removeCallbacks(hide);
        try { if (pill != null && wm != null) wm.removeView(pill); } catch (Exception ignored) { }
        pill = null; syncTab();
    }

    private void openPanel(String text, String shot) {
        try {
            Intent i = new Intent(this, PanelActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            if (text != null && !text.isEmpty()) i.putExtra("text", text);
            if (shot != null) i.putExtra("shot", shot);
            startActivity(i);
        } catch (Exception e) { Toast.makeText(this, "MY TOOL Basket could not open its panel", Toast.LENGTH_SHORT).show(); }
    }

    /** From the quick-settings tile: close the shade, then take the picture of what was underneath. */
    void shootSoon() {
        try { if (Build.VERSION.SDK_INT >= 31) performGlobalAction(GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE); else performGlobalAction(GLOBAL_ACTION_BACK); } catch (Exception ignored) { }
        h.postDelayed(this::shoot, 700);
    }

    void shoot() {
        if (Build.VERSION.SDK_INT < 30) { Toast.makeText(this, "A picture of the screen needs Android 11 or newer", Toast.LENGTH_LONG).show(); return; }
        try {
            takeScreenshot(Display.DEFAULT_DISPLAY, getMainExecutor(), new TakeScreenshotCallback() {
                @Override public void onSuccess(ScreenshotResult r) {
                    try {
                        Bitmap hb = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace());
                        Bitmap sw = hb == null ? null : hb.copy(Bitmap.Config.ARGB_8888, false);
                        try { r.getHardwareBuffer().close(); } catch (Exception ignored) { }
                        if (sw == null) { Toast.makeText(MtAccess.this, "The screen could not be pictured", Toast.LENGTH_SHORT).show(); return; }
                        File f = new File(Basket.dir(MtAccess.this), "screen-" + System.currentTimeMillis() + ".png");
                        try (FileOutputStream out = new FileOutputStream(f)) { sw.compress(Bitmap.CompressFormat.PNG, 100, out); }
                        openPanel(null, f.getAbsolutePath());
                    } catch (Exception e) { Toast.makeText(MtAccess.this, "The screen could not be pictured", Toast.LENGTH_SHORT).show(); }
                }
                @Override public void onFailure(int code) { Toast.makeText(MtAccess.this, code == 3 ? "Wait a second and try again" : "This screen does not allow a picture", Toast.LENGTH_SHORT).show(); }
            });
        } catch (Exception e) { Toast.makeText(this, "The screen could not be pictured", Toast.LENGTH_SHORT).show(); }
    }
}
