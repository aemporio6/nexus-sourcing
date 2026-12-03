package com.vartleaves.mytool.basket;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (i != null && "clear".equals(i.getAction())) Basket.clear(c, false);
        if (i != null && "send".equals(i.getAction())) { final PendingResult pr = goAsync(); Basket.deliver(c, (s, f, w) -> { try { android.widget.Toast.makeText(c.getApplicationContext(), f == 0 ? s + " sent to MY TOOL ✓" : f + " not sent: " + w, android.widget.Toast.LENGTH_LONG).show(); } catch (Exception ignored) { } pr.finish(); }); }
    }
}
