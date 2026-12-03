package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** MY TOOL hands over the short names of the open orders (button in MY TOOL), so the panel can offer them. */
public class SyncActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            Uri u = getIntent() == null ? null : getIntent().getData();
            String d = u == null ? null : u.getQueryParameter("d");
            int n = d == null ? -1 : Basket.setOrders(this, d);
            if (u != null && "link".equals(u.getHost())) {
                String tok = u.getQueryParameter("u"), gid = u.getQueryParameter("g");
                boolean ok = tok != null && gid != null && tok.matches("[A-Za-z0-9_-]{24,80}") && gid.matches("[A-Za-z0-9_-]{20,120}");
                if (ok) Basket.prefs(this).edit().putString("tok", tok).putString("gid", gid).apply();
                Toast.makeText(this, ok ? "Connected to MY TOOL" + (n >= 0 ? " · " + n + " orders received" : "") : "The link from MY TOOL was not complete — press Connect again", Toast.LENGTH_LONG).show();
            } else
            Toast.makeText(this, n >= 0 ? n + " orders received from MY TOOL" : "The list from MY TOOL could not be read", Toast.LENGTH_LONG).show();
        } catch (Exception e) { Toast.makeText(this, "The list from MY TOOL could not be read", Toast.LENGTH_LONG).show(); }
        finish();
    }
}
