package com.vartleaves.mytool.basket;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.database.ContentObserver;
import android.database.Cursor;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/** The edge tab (no Accessibility needed): a thin tab that stays at the right edge over every app.
 *  Tap it → "What I copied" / "Last screenshot". When a new screenshot is taken, the buttons come out by themselves for a few seconds.
 *  It reads nothing by itself: the copied text is read only when the panel is open, a screenshot only when its button is tapped. */
public class EdgeService extends Service {
    static EdgeService inst;
    private final Handler h = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private View tab, pill;
    private ContentObserver obs;
    private long lastShotId = -1;
    private Uri freshShot;
    private final Runnable hide = this::hidePill;

    /* with the screen button (Accessibility) running, that one does the job — never two tabs */
    static boolean wanted(Context c) { return MtAccess.inst == null && Basket.prefs(c).getBoolean("edge", true) && Settings.canDrawOverlays(c); }
    static void startIfWanted(Context c) {
        try { if (wanted(c)) { Intent i = new Intent(c, EdgeService.class); if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } } catch (Exception ignored) { }
    }
    static void stop(Context c) { try { c.stopService(new Intent(c, EdgeService.class)); } catch (Exception ignored) { } }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate(); inst = this; wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel("edge", "Edge tab", NotificationManager.IMPORTANCE_MIN); ch.setShowBadge(false); nm.createNotificationChannel(ch);
            PendingIntent open = PendingIntent.getActivity(this, 11, new Intent(this, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, "edge").setSmallIcon(R.drawable.ic_stat).setContentTitle("MY TOOL tab is on").setContentText("Tap the thin tab at the right edge to send to MY TOOL").setContentIntent(open).setOngoing(true).build();
            if (Build.VERSION.SDK_INT >= 34) startForeground(2, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(2, n);
        } catch (Exception e) { stopSelf(); return; }
        showTab(); watchShots();
    }

    @Override public int onStartCommand(Intent i, int f, int id) { if (!wanted(this)) { stopSelf(); return START_NOT_STICKY; } if (tab == null && pill == null) showTab(); return START_STICKY; }

    @Override public void onDestroy() {
        inst = null; h.removeCallbacksAndMessages(null); hidePillOnly(); hideTab();
        try { if (obs != null) getContentResolver().unregisterContentObserver(obs); } catch (Exception ignored) { }
        super.onDestroy();
    }

    /* the person's own settings for the tab (11 Dec 2026): size, side, how strong, how long it stays out, which buttons */
    static int sizeOf(Context c) { return Basket.prefs(c).getInt("edgeSize", 1); }          /* 0 small · 1 normal · 2 big */
    static boolean leftSide(Context c) { return Basket.prefs(c).getBoolean("edgeLeft", false); }
    static int alphaOf(Context c) { return Basket.prefs(c).getInt("edgeAlpha", 85); }       /* 40–100 % */
    static int secsOf(Context c) { return Basket.prefs(c).getInt("edgeSecs", 7); }
    static boolean btnOn(Context c, String k) { return Basket.prefs(c).getBoolean("edgeBtn_" + k, true); }
    static boolean autoShot(Context c) { return Basket.prefs(c).getBoolean("edgeAutoShot", true); }
    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    private WindowManager.LayoutParams lp(int w, int hgt) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, hgt, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
        p.gravity = (leftSide(this) ? Gravity.START : Gravity.END) | Gravity.TOP; p.y = Basket.prefs(this).getInt("edgeY", getResources().getDisplayMetrics().heightPixels / 2 - dp(36)); return p;
    }

    private void showTab() {
        if (tab != null || wm == null || !Settings.canDrawOverlays(this)) return;
        try {
            final View v = new View(this); GradientDrawable bg = new GradientDrawable(); bg.setColor(((alphaOf(this) * 255 / 100) << 24) | 0x1F4E79); float r = dp(9); bg.setCornerRadii(leftSide(this) ? new float[]{0, 0, r, r, r, r, 0, 0} : new float[]{r, r, 0, 0, 0, 0, r, r}); v.setBackground(bg);
            v.setContentDescription("MY TOOL tab");
            final int sz = sizeOf(this); final WindowManager.LayoutParams p = lp(dp(sz == 0 ? 11 : sz == 2 ? 22 : 16), dp(sz == 0 ? 54 : sz == 2 ? 104 : 76));
            v.setOnTouchListener(new View.OnTouchListener() {
                float y0; int py0; boolean moved;
                @Override public boolean onTouch(View x, MotionEvent e) {
                    switch (e.getActionMasked()) {
                        case MotionEvent.ACTION_DOWN: y0 = e.getRawY(); py0 = p.y; moved = false; return true;
                        case MotionEvent.ACTION_MOVE: if (Math.abs(e.getRawY() - y0) > dp(8)) { moved = true; p.y = Math.max(dp(40), py0 + (int) (e.getRawY() - y0)); try { wm.updateViewLayout(v, p); } catch (Exception ignored) { } } return true;
                        case MotionEvent.ACTION_UP: if (moved) Basket.prefs(EdgeService.this).edit().putInt("edgeY", p.y).apply(); else { freshShot = null; showPill(); } return true;
                    }
                    return false;
                }
            });
            wm.addView(v, p); tab = v;
        } catch (Exception ignored) { tab = null; }
    }
    private void hideTab() { try { if (tab != null) wm.removeView(tab); } catch (Exception ignored) { } tab = null; }

    private TextView part(String s) {
        TextView t = new TextView(this); t.setText(s); t.setTextColor(0xFFFFFFFF); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15); t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER); t.setPadding(dp(16), 0, dp(16), 0); t.setMinHeight(dp(50)); t.setMinimumHeight(dp(50)); return t;
    }

    void showPill() {
        h.removeCallbacks(hide); hidePillOnly(); hideTab();
        try {
            LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable bg = new GradientDrawable(); bg.setColor(0xF21F4E79); float r = dp(16); bg.setCornerRadii(new float[]{r, r, 0, 0, 0, 0, r, r}); box.setBackground(bg);
            if (freshShot != null) {
                final Uri u = freshShot; TextView s = part("This screenshot → MY TOOL"); s.setOnClickListener(v -> { hidePill(); openShot(u); }); box.addView(s);
            } else {
                if (btnOn(this, "file")) { TextView fl = part("📄 A file → MY TOOL"); fl.setOnClickListener(v -> { hidePill(); openStudy(); }); box.addView(fl); View l0 = new View(this); l0.setBackgroundColor(0x55FFFFFF); box.addView(l0, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1)); }
                if (btnOn(this, "copied")) { TextView a = part("What I copied → MY TOOL"); a.setOnClickListener(v -> { hidePill(); openPanel(null); }); box.addView(a);
                View line = new View(this); line.setBackgroundColor(0x55FFFFFF); box.addView(line, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1)); }
                if (btnOn(this, "shot")) { TextView b = part("Last screenshot → MY TOOL"); b.setOnClickListener(v -> { hidePill(); Uri u = latestShot(600); if (u == null) Toast.makeText(this, canSeePictures() ? "No screenshot in the last 10 minutes — take one first" : "Allow MY TOOL Basket to see pictures (open the app)", Toast.LENGTH_LONG).show(); else openShot(u); }); box.addView(b); }
                View line2 = new View(this); line2.setBackgroundColor(0x55FFFFFF); box.addView(line2, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1));
                TextView c = part("✕"); c.setContentDescription("Close"); c.setOnClickListener(v -> hidePill()); box.addView(c);
            }
            wm.addView(box, lp(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT)); pill = box;
        } catch (Exception ignored) { pill = null; }
        h.postDelayed(hide, secsOf(this) * 1000L);
    }
    private void openStudy() {
        try { startActivity(new Intent(this, StudyActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Exception e) { Toast.makeText(this, "MY TOOL Basket could not open the file chooser", Toast.LENGTH_SHORT).show(); }
    }
    /** settings changed in the app: draw the tab again */
    static void refresh(Context c) { if (inst != null) { inst.hideTab(); inst.showTab(); } }
    private void hidePillOnly() { try { if (pill != null) wm.removeView(pill); } catch (Exception ignored) { } pill = null; }
    private void hidePill() { h.removeCallbacks(hide); hidePillOnly(); if (inst != null) showTab(); }

    private void openPanel(String shot) {
        try { Intent i = new Intent(this, PanelActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); if (shot != null) i.putExtra("shot", shot); startActivity(i); }
        catch (Exception e) { Toast.makeText(this, "MY TOOL Basket could not open its panel", Toast.LENGTH_SHORT).show(); }
    }

    private void openShot(Uri u) {
        try {
            File f = new File(Basket.dir(this), "screen-" + System.currentTimeMillis() + ".png");
            try (InputStream in = getContentResolver().openInputStream(u); FileOutputStream out = new FileOutputStream(f)) { byte[] b = new byte[65536]; int n; while (in != null && (n = in.read(b)) > 0) out.write(b, 0, n); }
            if (f.length() == 0) { f.delete(); Toast.makeText(this, "The screenshot could not be read", Toast.LENGTH_SHORT).show(); return; }
            openPanel(f.getAbsolutePath());
        } catch (Exception e) { Toast.makeText(this, "The screenshot could not be read", Toast.LENGTH_SHORT).show(); }
    }

    boolean canSeePictures() { return checkSelfPermission(Build.VERSION.SDK_INT >= 33 ? android.Manifest.permission.READ_MEDIA_IMAGES : android.Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED; }

    /** The newest picture whose name or folder says "screenshot", not older than maxAgeSec. */
    private Uri latestShot(int maxAgeSec) {
        if (!canSeePictures()) return null;
        try (Cursor c = getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_ADDED, Build.VERSION.SDK_INT >= 29 ? MediaStore.Images.Media.RELATIVE_PATH : MediaStore.Images.Media.DISPLAY_NAME}, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC")) {
            int n = 0; long now = System.currentTimeMillis() / 1000;
            while (c != null && c.moveToNext() && n++ < 8) {
                String name = String.valueOf(c.getString(1)).toLowerCase(), path = String.valueOf(c.getString(3)).toLowerCase(); long at = c.getLong(2);
                if (now - at > maxAgeSec) break;
                if (name.contains("screenshot") || path.contains("screenshot")) { lastSeenId = c.getLong(0); return ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, lastSeenId); }
            }
        } catch (Exception ignored) { }
        return null;
    }
    private long lastSeenId = -1;

    private void watchShots() {
        try {
            obs = new ContentObserver(h) {
                @Override public void onChange(boolean self, Uri uri) {
                    h.removeCallbacks(check); h.postDelayed(check, 900);
                }
            };
            getContentResolver().registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, obs);
        } catch (Exception ignored) { }
    }
    private final Runnable check = () -> {
        try { if (!autoShot(this)) return; Uri u = latestShot(12); if (u != null && lastSeenId != lastShotId) { lastShotId = lastSeenId; freshShot = u; showPill(); } } catch (Exception ignored) { }
    };
}
