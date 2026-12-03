package com.vartleaves.mytool.basket;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

/** Optional: the person's OWN Gemini key, typed into this app and kept only in this app on this phone.
 *  It is used for one thing: a better first guess of what a text is and which order it belongs to.
 *  What is sent to Google: the text in the panel and the short names of the open orders. Never pictures, never anything else.
 *  Without a key this class does nothing. */
final class Ai {
    interface Got { void got(int kind, String order, String error); }
    private Ai() {}

    static String key(Context c) { return Basket.prefs(c).getString("aiKey", ""); }
    static String model(Context c) { String m = Basket.prefs(c).getString("aiModel", ""); return m.isEmpty() ? "gemini-2.5-flash-lite" : m; }
    static boolean on(Context c) { return !key(c).isEmpty(); }

    static void guess(Context ctx, final String text, final ArrayList<String> orders, final Got cb) {
        final Context c = ctx.getApplicationContext(); final Handler main = new Handler(Looper.getMainLooper());
        final String key = key(c), model = model(c);
        if (key.isEmpty() || text == null || text.trim().isEmpty()) { cb.got(-1, null, null); return; }
        new Thread(() -> {
            int kind = -1; String order = null, err = null;
            try {
                StringBuilder p = new StringBuilder("You sort a short text that a buyer copied from a chat with a supplier or forwarder.\nKinds (answer with the number):\n");
                for (int i = 0; i < PanelActivity.KINDS.length; i++) p.append(i).append(" = ").append(PanelActivity.KINDS[i]).append('\n');
                p.append("Open orders (answer with the exact line, or an empty string if none clearly fits):\n");
                for (int i = 0; i < orders.size() && i < 60; i++) p.append(orders.get(i)).append('\n');
                p.append("Reply only with JSON: {\"kind\": number, \"order\": string}.\nText:\n").append(text.length() > 2000 ? text.substring(0, 2000) : text);
                JSONObject body = new JSONObject().put("contents", new JSONArray().put(new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", p.toString())))))
                        .put("generationConfig", new JSONObject().put("responseMimeType", "application/json").put("temperature", 0));
                HttpURLConnection h = (HttpURLConnection) new URL("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent").openConnection();
                h.setConnectTimeout(8000); h.setReadTimeout(15000); h.setRequestMethod("POST"); h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json"); h.setRequestProperty("x-goog-api-key", key);
                try (OutputStream o = h.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
                int code = h.getResponseCode(); InputStream in = code >= 400 ? h.getErrorStream() : h.getInputStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n; if (in != null) while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                String res = new String(bo.toByteArray(), StandardCharsets.UTF_8); h.disconnect();
                if (code >= 400) { String m = ""; try { m = new JSONObject(res).optJSONObject("error").optString("message", ""); } catch (Exception ignored) { }
                    err = code == 429 ? "Your AI's free limit is used up for now" : code == 400 || code == 403 ? "The AI key was not accepted" + (m.isEmpty() ? "" : ": " + (m.length() > 120 ? m.substring(0, 120) : m)) : "The AI answered with an error (" + code + ")"; }
                else {
                    String t = new JSONObject(res).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts").getJSONObject(0).getString("text");
                    JSONObject j = new JSONObject(t.replaceAll("(?s)^```(?:json)?|```$", "").trim());
                    int k = j.optInt("kind", -1); if (k >= 0 && k < PanelActivity.KINDS.length) kind = k;
                    String o = j.optString("order", "").trim(); if (!o.isEmpty()) for (String x : orders) if (x.equals(o) || x.startsWith(o + " ") || o.startsWith(x)) { order = x; break; }
                }
            } catch (Exception e) { err = "The AI could not be reached"; }
            final int fk = kind; final String fo = order, fe = err;
            main.post(() -> cb.got(fk, fo, fe));
        }).start();
    }
}
