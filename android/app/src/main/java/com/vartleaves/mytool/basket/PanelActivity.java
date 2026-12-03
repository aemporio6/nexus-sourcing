package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.AutoCompleteTextView;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.ArrayList;

/** The small panel over whatever app is open: what was taken, for which order, what it is — then Send or Keep. */
public class PanelActivity extends Activity {
    private EditText body;
    private String shot;
    private boolean done;

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    private TextView cap(String s) { TextView t = new TextView(this); t.setText(s); t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13); t.setTypeface(Typeface.DEFAULT_BOLD); t.setTextColor(0xFF5B6673); t.setPadding(0, dp(14), 0, dp(2)); return t; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String text = getIntent().getStringExtra("text");
        shot = getIntent().getStringExtra("shot");
        final boolean fromClip = shot == null && (text == null || text.isEmpty());

        ScrollView sv = new ScrollView(this);
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(dp(22), dp(6), dp(22), dp(4)); sv.addView(root);

        if (shot != null) {
            ImageView iv = new ImageView(this); iv.setAdjustViewBounds(true);
            try { BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 4; iv.setImageBitmap(BitmapFactory.decodeFile(shot, o)); } catch (Exception ignored) { }
            iv.setContentDescription("Picture of the screen");
            root.addView(iv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(170)));
            root.addView(cap("Note (optional)"));
        } else root.addView(cap(fromClip ? "What you copied" : "What you selected"));
        body = new EditText(this); body.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE); body.setMaxLines(5); body.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        if (text != null) body.setText(text);
        if (shot != null) body.setHint("e.g. deposit paid today");
        root.addView(body);

        root.addView(cap("For which order"));
        final AutoCompleteTextView order = new AutoCompleteTextView(this); order.setSingleLine(true); order.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); order.setThreshold(0);
        final ArrayList<String> orders = Basket.orders(this);
        order.setHint(orders.isEmpty() ? "e.g. 074 (send the order list from MY TOOL to choose here)" : "Tap to choose, or type 074");
        order.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_dropdown_item_1line, orders));
        order.setText(Basket.workingOn(this));
        order.setOnClickListener(v -> { try { order.showDropDown(); } catch (Exception ignored) { } });
        order.setOnFocusChangeListener((v, has) -> { if (has) try { order.showDropDown(); } catch (Exception ignored) { } });
        root.addView(order);

        root.addView(cap("What is it"));
        final String[] kinds = {"Payment receipt", "Invoice", "Tracking / shipping", "Note"};
        final RadioGroup rg = new RadioGroup(this);
        final int[] ids = new int[kinds.length];
        for (int i = 0; i < kinds.length; i++) { RadioButton r = new RadioButton(this); ids[i] = View.generateViewId(); r.setId(ids[i]); r.setText(kinds[i]); r.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16); r.setMinHeight(dp(44)); rg.addView(r); }
        rg.check(ids[shot != null ? 0 : 3]);
        root.addView(rg);

        AlertDialog dlg = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle("To MY TOOL").setView(sv)
                .setPositiveButton("Send to MY TOOL", (d, x) -> { if (keep(order, rg, ids, kinds)) Basket.sendAny(this); })
                .setNeutralButton("Keep in basket", (d, x) -> { if (keep(order, rg, ids, kinds)) Toast.makeText(this, "Kept in the basket (" + Basket.waiting(this) + ")", Toast.LENGTH_SHORT).show(); })
                .setNegativeButton("Cancel", null)
                .setOnDismissListener(d -> { if (!done && shot != null) try { new File(shot).delete(); } catch (Exception ignored) { } finish(); })
                .create();
        dlg.show();
        /* Android lets an app read what was copied only while its own window is in front — which it now is */
        if (fromClip) {
            final Runnable read = () -> { if (body.getText().length() > 0) return; try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                ClipData cd = cm == null ? null : cm.getPrimaryClip();
                CharSequence t = cd != null && cd.getItemCount() > 0 ? cd.getItemAt(0).coerceToText(this) : null;
                if (t != null && t.toString().trim().length() > 0) body.setText(t.toString().trim());
            } catch (Exception ignored) { } };
            try { dlg.getWindow().getDecorView().getViewTreeObserver().addOnWindowFocusChangeListener(has -> { if (has) body.postDelayed(read, 120); }); } catch (Exception ignored) { }
            body.postDelayed(read, 500);
        }
    }

    private boolean keep(AutoCompleteTextView order, RadioGroup rg, int[] ids, String[] kinds) {
        String kind = ""; for (int i = 0; i < ids.length; i++) if (rg.getCheckedRadioButtonId() == ids[i]) kind = kinds[i];
        String f = order.getText().toString().trim(); String t = body.getText().toString().trim();
        if (shot != null) {
            File file = new File(shot);
            if (!file.exists()) { Toast.makeText(this, "The picture is gone — try again", Toast.LENGTH_SHORT).show(); return false; }
            Basket.addOwnFile(this, file, file.getName(), f, kind);
            if (!t.isEmpty()) Basket.addText(this, t, "screen", f, "");
        } else {
            if (t.isEmpty()) { Toast.makeText(this, "Nothing to send — select or copy something first", Toast.LENGTH_LONG).show(); return false; }
            Basket.addText(this, t, "screen", f, kind);
        }
        done = true; return true;
    }
}
