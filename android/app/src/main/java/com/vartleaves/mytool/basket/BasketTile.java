package com.vartleaves.mytool.basket;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Quick-settings tile: one pull-down and a tap opens the basket. It shows how many things wait. */
public class BasketTile extends TileService {
    @Override public void onStartListening() {
        Tile t = getQsTile(); if (t == null) return;
        int n = Basket.waiting(this);
        t.setState(n > 0 ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel(n > 0 ? "Basket · " + n : "MY TOOL basket");
        t.updateTile();
    }

    @Override public void onClick() {
        /* with the screen button switched on, the tile takes a picture of the screen underneath and opens the panel */
        if (MtAccess.inst != null && Basket.waiting(this) == 0) { MtAccess.inst.shootSoon(); return; }
        /* empty basket: the tile opens the panel with what was copied; something waiting: the basket */
        Intent i = new Intent(this, Basket.waiting(this) == 0 ? PanelActivity.class : MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 9, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            else startActivityAndCollapse(i);
        } catch (Exception e) { try { startActivity(i); } catch (Exception ignored) { } }
    }
}
