package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** MY TOOL hands over the connect code and the short names of the open orders (a button in MY TOOL). */
public class SyncActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Toast.makeText(this, Basket.applyLink(this, getIntent() == null ? null : getIntent().getData()), Toast.LENGTH_LONG).show();
        try { startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)); } catch (Exception ignored) { }
        finish();
    }
}
