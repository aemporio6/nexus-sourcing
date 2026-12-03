package com.vartleaves.mytool.basket;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (i != null && "clear".equals(i.getAction())) Basket.clear(c, false);
    }
}
