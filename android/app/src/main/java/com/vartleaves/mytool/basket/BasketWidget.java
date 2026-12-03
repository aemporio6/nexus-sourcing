package com.vartleaves.mytool.basket;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Home-screen widget: how many things wait (tap = the basket), "Copied →" (panel with what was copied),
 *  "Screenshot →" (panel with the newest screenshot of the last 10 minutes). */
public class BasketWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refresh(c); }

    static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, BasketWidget.class));
            if (ids == null || ids.length == 0) return;
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE; int n = Basket.waiting(c);
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setTextViewText(R.id.w_count, n > 0 ? "Basket · " + n : "MY TOOL");
            v.setOnClickPendingIntent(R.id.w_count, PendingIntent.getActivity(c, 21, new Intent(c, MainActivity.class), fl));
            v.setOnClickPendingIntent(R.id.w_copy, PendingIntent.getActivity(c, 22, new Intent(c, PanelActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), fl));
            v.setOnClickPendingIntent(R.id.w_shot, PendingIntent.getActivity(c, 23, new Intent(c, PanelActivity.class).putExtra("lastShot", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), fl));
            m.updateAppWidget(ids, v);
        } catch (Exception ignored) { }
    }
}
