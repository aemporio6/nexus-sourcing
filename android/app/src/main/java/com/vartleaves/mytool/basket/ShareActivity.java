package com.vartleaves.mytool.basket;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import java.util.ArrayList;

/** Receives "Share → MY TOOL" from any app, and "MY TOOL" in the menu that appears when text is selected. */
public class ShareActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent in = getIntent();
        String action = in == null ? null : in.getAction();
        String from = "";
        try { Uri r = getReferrer(); if (r != null && r.getHost() != null) from = r.getHost(); } catch (Exception ignored) { }
        int kept = 0; StringBuilder problems = new StringBuilder();
        try {
            if (Intent.ACTION_PROCESS_TEXT.equals(action)) {
                CharSequence t = in.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
                if (t != null && t.toString().trim().length() > 0) { Basket.addText(this, t.toString(), from); kept++; }
            } else if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                ArrayList<Uri> uris = new ArrayList<>();
                if (Intent.ACTION_SEND_MULTIPLE.equals(action)) { ArrayList<Uri> l = in.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (l != null) uris.addAll(l); }
                else { Uri u = in.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) uris.add(u); }
                /* files: read them first (what it is, which order) — the owner's choice, on by default */
                if (!uris.isEmpty() && Basket.prefs(this).getBoolean("studyShared", true)) { Intent st = new Intent(this, StudyActivity.class).putParcelableArrayListExtra("uris", uris).putExtra("pick", false).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); startActivity(st); finish(); return; }
                for (Uri u : uris) { if (u == null) continue; String why = Basket.addFile(this, u, from); if (why == null) kept++; else problems.append(problems.length() > 0 ? "\n" : "").append(why); }
                CharSequence t = in.getCharSequenceExtra(Intent.EXTRA_TEXT);
                CharSequence s = in.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
                String text = (s != null && t != null && !t.toString().contains(s) ? s + "\n" : "") + (t == null ? "" : t.toString());
                if (text.trim().length() > 0) { Basket.addText(this, text, from); kept++; }
            }
        } catch (Exception e) { problems.append(problems.length() > 0 ? "\n" : "").append("Could not be read: ").append(e.getMessage()); }

        if (problems.length() > 0) Toast.makeText(this, problems.toString(), Toast.LENGTH_LONG).show();
        if (kept == 0) { if (problems.length() == 0) Toast.makeText(this, "Nothing to keep", Toast.LENGTH_SHORT).show(); finish(); return; }

        final int n = Basket.waiting(this);
        if (Basket.quiet(this)) {
             Toast.makeText(this, "Kept in the basket (" + n + ")", Toast.LENGTH_SHORT).show(); finish(); return; }
        String w = Basket.workingOn(this);
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle(n + (n == 1 ? " thing" : " things") + " in the basket")
                .setMessage((w.isEmpty() ? "" : "Working on " + w + ".\n") + "Send to MY TOOL now, or keep collecting and send everything together later?")
                .setPositiveButton("Send to MY TOOL", (d, x) -> { Basket.sendAny(this); finish(); })
                .setNegativeButton("Keep collecting", (d, x) -> finish())
                .setOnCancelListener(d -> finish())
                .show();
    }
}
