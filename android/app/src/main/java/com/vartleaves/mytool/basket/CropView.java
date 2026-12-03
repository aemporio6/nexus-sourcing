package com.vartleaves.mytool.basket;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;

/** The screen picture in the panel: drag the corners or edges to keep only a part of it, or switch to the pen and mark on it. */
public class CropView extends View {
    private Bitmap bmp;
    private final RectF img = new RectF(), crop = new RectF();
    private final Paint pb = new Paint(Paint.FILTER_BITMAP_FLAG), dim = new Paint(), line = new Paint(Paint.ANTI_ALIAS_FLAG), knob = new Paint(Paint.ANTI_ALIAS_FLAG), pen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final ArrayList<Path> strokes = new ArrayList<>();   /* in picture coordinates (0..1 of the picture) */
    private Path cur; private boolean draw; private int grab; private float lx, ly; private final float d;
    boolean changed;

    public CropView(Context c) {
        super(c); d = c.getResources().getDisplayMetrics().density;
        dim.setColor(0x99000000); line.setColor(0xFFFFFFFF); line.setStyle(Paint.Style.STROKE); line.setStrokeWidth(2 * d);
        knob.setColor(0xFF1F4E79); pen.setColor(0xFFE53935); pen.setStyle(Paint.Style.STROKE); pen.setStrokeCap(Paint.Cap.ROUND); pen.setStrokeJoin(Paint.Join.ROUND);
    }

    void setBitmap(Bitmap b) { bmp = b; requestLayout(); invalidate(); }
    void setDrawMode(boolean on) { draw = on; }
    void reset() { strokes.clear(); crop.set(img); changed = false; invalidate(); }

    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        if (bmp == null || w == 0 || h == 0) return;
        float pad = 14 * d, s = Math.min((w - 2 * pad) / bmp.getWidth(), (h - 2 * pad) / bmp.getHeight());
        float iw = bmp.getWidth() * s, ih = bmp.getHeight() * s;
        img.set((w - iw) / 2f, (h - ih) / 2f, (w + iw) / 2f, (h + ih) / 2f); crop.set(img);
    }

    @Override protected void onDraw(Canvas c) {
        if (bmp == null) return;
        c.drawBitmap(bmp, null, img, pb);
        pen.setStrokeWidth(4 * d);
        c.save(); c.translate(img.left, img.top); c.scale(img.width(), img.height()); pen.setStrokeWidth(4 * d / img.width());
        for (Path p : strokes) c.drawPath(p, pen); if (cur != null) c.drawPath(cur, pen); c.restore();
        c.drawRect(img.left, img.top, img.right, crop.top, dim); c.drawRect(img.left, crop.bottom, img.right, img.bottom, dim);
        c.drawRect(img.left, crop.top, crop.left, crop.bottom, dim); c.drawRect(crop.right, crop.top, img.right, crop.bottom, dim);
        c.drawRect(crop, line);
        float r = 9 * d;
        c.drawCircle(crop.left, crop.top, r, knob); c.drawCircle(crop.right, crop.top, r, knob); c.drawCircle(crop.left, crop.bottom, r, knob); c.drawCircle(crop.right, crop.bottom, r, knob);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (bmp == null) return false;
        float x = e.getX(), y = e.getY();
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                getParent().requestDisallowInterceptTouchEvent(true);
                if (draw) { cur = new Path(); cur.moveTo((x - img.left) / img.width(), (y - img.top) / img.height()); changed = true; return true; }
                float t = 30 * d; grab = 0;
                if (Math.abs(x - crop.left) < t) grab |= 1; if (Math.abs(x - crop.right) < t) grab |= 2; if (Math.abs(y - crop.top) < t) grab |= 4; if (Math.abs(y - crop.bottom) < t) grab |= 8;
                if (grab == 0 && crop.contains(x, y)) grab = 16;
                lx = x; ly = y; return true;
            case MotionEvent.ACTION_MOVE:
                if (draw) { if (cur != null) { cur.lineTo((x - img.left) / img.width(), (y - img.top) / img.height()); invalidate(); } return true; }
                float min = 48 * d, dx = x - lx, dy = y - ly; lx = x; ly = y;
                if (grab == 16) { dx = Math.max(img.left - crop.left, Math.min(img.right - crop.right, dx)); dy = Math.max(img.top - crop.top, Math.min(img.bottom - crop.bottom, dy)); crop.offset(dx, dy); }
                else {
                    if ((grab & 1) != 0) crop.left = Math.max(img.left, Math.min(crop.right - min, x));
                    if ((grab & 2) != 0) crop.right = Math.min(img.right, Math.max(crop.left + min, x));
                    if ((grab & 4) != 0) crop.top = Math.max(img.top, Math.min(crop.bottom - min, y));
                    if ((grab & 8) != 0) crop.bottom = Math.min(img.bottom, Math.max(crop.top + min, y));
                }
                if (grab != 0) { changed = true; invalidate(); }
                return true;
            case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL:
                if (draw && cur != null) { strokes.add(cur); cur = null; invalidate(); }
                getParent().requestDisallowInterceptTouchEvent(false); return true;
        }
        return false;
    }

    /** The picture as the person left it: marks drawn in, cut to the frame. */
    Bitmap result() {
        if (bmp == null) return null;
        Bitmap full = bmp.copy(Bitmap.Config.ARGB_8888, true); Canvas c = new Canvas(full);
        Paint p = new Paint(pen); c.save(); c.scale(full.getWidth(), full.getHeight()); p.setStrokeWidth(4 * d / img.width()); for (Path s : strokes) c.drawPath(s, p); c.restore();
        int l = Math.max(0, Math.round((crop.left - img.left) / img.width() * full.getWidth())), t = Math.max(0, Math.round((crop.top - img.top) / img.height() * full.getHeight()));
        int w = Math.min(full.getWidth() - l, Math.round(crop.width() / img.width() * full.getWidth())), h = Math.min(full.getHeight() - t, Math.round(crop.height() / img.height() * full.getHeight()));
        if (w < 8 || h < 8) return full;
        return Bitmap.createBitmap(full, l, t, w, h);
    }
}
