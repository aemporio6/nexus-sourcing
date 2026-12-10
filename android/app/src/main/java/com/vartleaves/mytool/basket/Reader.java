package com.vartleaves.mytool.basket;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.text.PDFTextStripper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Reads a file on the phone itself (nothing leaves the phone here): what type it is, the text inside it,
 *  what kind of business paper it is, and which open order it most likely belongs to — each guess with its evidence. */
final class Reader {
    private Reader() {}

    static final class Study {
        String type = "File", typeKey = "other"; String text = ""; int kind = 9; int kindScore = 0; ArrayList<String> kindWhy = new ArrayList<>();
        ArrayList<Match> matches = new ArrayList<>(); int pages = 0; String err = "";
    }
    static final class Match { String order; int score; ArrayList<String> why = new ArrayList<>(); }

    /** PDF, picture, sheet, Word, text … from the first bytes, then the name, then the type Android gives. */
    static String typeOf(File f, String name, String mime) {
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT); byte[] h = new byte[8];
        try (InputStream in = new FileInputStream(f)) { int r = in.read(h); if (r < 4) h = new byte[8]; } catch (Exception ignored) { }
        if (h[0] == '%' && h[1] == 'P' && h[2] == 'D' && h[3] == 'F') return "pdf";
        if ((h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8) return n.contains("screenshot") ? "shot" : "image";
        if ((h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') return n.contains("screenshot") || n.startsWith("screen") ? "shot" : "image";
        if (h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F') return "image";
        if (h[0] == 'P' && h[1] == 'K') { if (n.endsWith(".docx")) return "docx"; if (n.endsWith(".xlsx") || n.endsWith(".xlsm")) return "xlsx"; String z = zipKind(f); if (z != null) return z; return "zip"; }
        if ((h[0] & 0xFF) == 0xD0 && (h[1] & 0xFF) == 0xCF) return n.endsWith(".doc") ? "doc" : "xls";
        if (n.endsWith(".csv") || "text/csv".equals(mime) || "text/comma-separated-values".equals(mime)) return "csv";
        if (n.endsWith(".txt") || (mime != null && mime.startsWith("text/"))) return "text";
        if (mime != null && mime.startsWith("image/")) return "image";
        return "other";
    }
    static String label(String t) {
        switch (t) { case "pdf": return "PDF"; case "image": return "Picture"; case "shot": return "Screenshot"; case "xlsx": return "Excel sheet"; case "xls": return "Old Excel sheet";
            case "docx": return "Word document"; case "doc": return "Old Word document"; case "csv": return "CSV sheet"; case "text": return "Text"; case "zip": return "ZIP archive"; default: return "File"; }
    }
    private static String zipKind(File f) {
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(f))) { ZipEntry e; while ((e = z.getNextEntry()) != null) { String nm = e.getName(); if (nm.startsWith("word/")) return "docx"; if (nm.startsWith("xl/")) return "xlsx"; } } catch (Exception ignored) { }
        return null;
    }

    /** All the work for one file. Runs off the main thread (it may take a few seconds for a picture). */
    static Study study(Context c, File f, String name, String mime) {
        Study s = new Study();
        try {
            s.typeKey = typeOf(f, name, mime); s.type = label(s.typeKey);
            switch (s.typeKey) {
                case "pdf": s.text = pdfText(c, f, s); if (s.text.trim().length() < 30) { Bitmap b = pdfPage(f, 0, 1600); if (b != null) s.text = (s.text + "\n" + ocr(b)).trim(); } break;
                case "image": case "shot": { Bitmap b = decode(f, 2200); if (b != null) { s.text = ocr(b); if (s.text.isEmpty() && !lastOcrErr.isEmpty()) s.err = lastOcrErr; } break; }
                case "xlsx": s.text = xlsxText(f); break;
                case "docx": s.text = zipText(f, "word/document.xml", "w:t"); break;
                case "csv": case "text": s.text = readText(f, 400000); break;
                default: s.text = "";
            }
        } catch (Throwable e) { s.err = "Could not read inside it: " + e.getMessage(); }
        classify(s, name);
        match(c, s);
        return s;
    }

    /* ---------- reading ---------- */
    private static String pdfText(Context c, File f, Study s) throws Exception {
        PDFBoxResourceLoader.init(c.getApplicationContext());
        try (PDDocument d = PDDocument.load(f)) { s.pages = d.getNumberOfPages(); PDFTextStripper t = new PDFTextStripper(); t.setStartPage(1); t.setEndPage(Math.min(6, s.pages)); return t.getText(d); }
    }
    static int pdfPages(File f) { try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY); PdfRenderer r = new PdfRenderer(fd)) { return r.getPageCount(); } catch (Exception e) { return 0; } }
    /** One page of a PDF as a picture (white background), the long side about maxPx. */
    static Bitmap pdfPage(File f, int ix, int maxPx) {
        try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY); PdfRenderer r = new PdfRenderer(fd)) {
            if (ix < 0 || ix >= r.getPageCount()) return null;
            try (PdfRenderer.Page p = r.openPage(ix)) {
                float k = (float) maxPx / Math.max(p.getWidth(), p.getHeight()); int w = Math.max(1, (int) (p.getWidth() * k)), h = Math.max(1, (int) (p.getHeight() * k));
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); b.eraseColor(Color.WHITE); p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY); return b;
            }
        } catch (Exception e) { return null; }
    }
    static Bitmap decode(File f, int maxPx) {
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true; BitmapFactory.decodeFile(f.getAbsolutePath(), o);
        int s = 1; while (Math.max(o.outWidth, o.outHeight) / s > maxPx) s *= 2; o = new BitmapFactory.Options(); o.inSampleSize = s; return BitmapFactory.decodeFile(f.getAbsolutePath(), o);
    }
    /** Text in a picture — on the phone (Google ML Kit through Google Play services): Latin letters and Chinese.
     *  The first time, the phone may still be fetching the reading part: wait and try again (about a minute at most). */
    static String lastOcrErr = "";
    static String ocr(Bitmap b) {
        StringBuilder out = new StringBuilder(); lastOcrErr = "";
        for (int round = 0; round < 7; round++) {
            try { Text t = Tasks.await(TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(InputImage.fromBitmap(b, 0)), 40, java.util.concurrent.TimeUnit.SECONDS); out.append(t.getText()); lastOcrErr = ""; break; }
            catch (Exception e) { lastOcrErr = String.valueOf(e.getMessage()); android.util.Log.w("MTStudy", "picture reading, try " + (round + 1) + ": " + lastOcrErr);
                if (!lastOcrErr.toLowerCase(Locale.ROOT).contains("download")) break; try { Thread.sleep(8000); } catch (InterruptedException ie) { break; } }
        }
        try { Text t = Tasks.await(TextRecognition.getClient(new ChineseTextRecognizerOptions.Builder().build()).process(InputImage.fromBitmap(b, 0)), 40, java.util.concurrent.TimeUnit.SECONDS); String z = t.getText(); if (z != null && z.length() > out.length() / 2) out.append("\n").append(z); }
        catch (Exception e) { android.util.Log.w("MTStudy", "Chinese picture reading: " + e.getMessage()); }
        if (out.length() == 0 && !lastOcrErr.isEmpty()) lastOcrErr = lastOcrErr.toLowerCase(Locale.ROOT).contains("download") ? "the phone is still getting its picture reader from Google Play services — try again in a minute" : "picture reading did not work: " + lastOcrErr;
        return out.toString();
    }
    private static String readText(File f, int max) throws Exception {
        try (InputStream in = new FileInputStream(f)) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0 && b.size() < max) b.write(buf, 0, n); return new String(b.toByteArray(), StandardCharsets.UTF_8); }
    }
    private static String zipText(File f, String entry, String tag) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(f))) { ZipEntry e; while ((e = z.getNextEntry()) != null) { if (!e.getName().equals(entry)) continue; String x = slurp(z, 4000000);
            Matcher m = Pattern.compile("<" + tag + "(?:\\s[^>]*)?>([^<]*)</" + tag + ">|</w:p>").matcher(x); while (m.find()) { if (m.group(1) == null) sb.append('\n'); else sb.append(unxml(m.group(1))).append(' '); } } }
        return sb.toString();
    }
    private static String xlsxText(File f) throws Exception {
        ArrayList<String> shared = new ArrayList<>(); StringBuilder sb = new StringBuilder(); String sheet = null;
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(f))) { ZipEntry e; while ((e = z.getNextEntry()) != null) { String nm = e.getName();
            if (nm.equals("xl/sharedStrings.xml")) { Matcher m = Pattern.compile("<si>(.*?)</si>", Pattern.DOTALL).matcher(slurp(z, 6000000)); while (m.find()) { StringBuilder t = new StringBuilder(); Matcher k = Pattern.compile("<t[^>]*>([^<]*)</t>").matcher(m.group(1)); while (k.find()) t.append(unxml(k.group(1))); shared.add(t.toString()); } }
            else if (nm.equals("xl/worksheets/sheet1.xml")) sheet = slurp(z, 8000000); } }
        if (sheet == null) return String.join("\n", shared);
        Matcher r = Pattern.compile("<row[^>]*>(.*?)</row>", Pattern.DOTALL).matcher(sheet); int rows = 0;
        while (r.find() && rows++ < 400) { Matcher c = Pattern.compile("<c([^>]*)>(?:<f>[^<]*</f>)?(?:<v>([^<]*)</v>|<is><t[^>]*>([^<]*)</t></is>)?</c>").matcher(r.group(1));
            while (c.find()) { String attrs = c.group(1), v = c.group(2), inl = c.group(3); String val = inl != null ? unxml(inl) : v == null ? "" : attrs.contains("t=\"s\"") ? (Integer.parseInt(v) < shared.size() ? shared.get(Integer.parseInt(v)) : "") : v; if (!val.isEmpty()) sb.append(val).append(" | "); }
            sb.append('\n'); }
        return sb.toString();
    }
    private static String slurp(InputStream in, int max) throws Exception { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0 && b.size() < max) b.write(buf, 0, n); return new String(b.toByteArray(), StandardCharsets.UTF_8); }
    private static String unxml(String s) { return s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&"); }

    /* ---------- what kind of paper ---------- */
    private static final String[][] KIND_WORDS = {
            {"receipt", "paid", "payment", "transfer", "transaction", "付款", "转账", "汇款", "remittance", "worldfirst", "wise", "swift", "beneficiary", "amount sent", "支付"},
            {"invoice", "proforma", "commercial invoice", "pi no", "invoice no", "发票", "形式发票", "total amount", "unit price", "balance due"},
            {"packing list", "装箱单", "gross weight", "net weight", "cbm", "carton no", "ctns", "measurement"},
            {"inspection", "aql", "验货", "qc report", "defect", "inspector", "pass", "fail", "sampling"},
            {"tracking", "awb", "b/l", "bill of lading", "container", "eta", "etd", "vessel", "shipment", "dhl", "fedex", "ups", "提单", "运单"},
            {"product", "specification", "size", "material", "colour", "color", "asin", "barcode", "ean", "规格", "材质"},
            {"quotation", "quote", "报价", "price list", "moq", "lead time", "fob", "exw"},
            {"wechat", "whatsapp", "said", "please", "ok", "好的"}, {}, {}};
    static void classify(Study s, String name) {
        String t = (name + "\n" + s.text).toLowerCase(Locale.ROOT); int best = -1, bestScore = 0; ArrayList<String> bestWhy = new ArrayList<>();
        for (int k = 0; k < KIND_WORDS.length; k++) { int sc = 0; ArrayList<String> why = new ArrayList<>(); for (String w : KIND_WORDS[k]) { int i = t.indexOf(w); if (i >= 0) { sc += w.length() > 6 ? 3 : 2; if (why.size() < 4) why.add("“" + w + "”"); } }
            if (sc > bestScore) { bestScore = sc; best = k; bestWhy = why; } }
        if (best < 0) { s.kind = "shot".equals(s.typeKey) ? 7 : 9; s.kindScore = 0; return; }
        s.kind = best; s.kindScore = Math.min(99, 30 + bestScore * 8); s.kindWhy = bestWhy;
    }

    /* ---------- which order ---------- */
    private static final Pattern PI = Pattern.compile("\\b[A-Z]{2,5}-[A-Z]{2}-[A-Z]{2}\\d{8,14}\\b");
    private static final Pattern NUM = Pattern.compile("(?<![\\w.])(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+\\.\\d{2})(?![\\w.])");
    static void match(Context c, Study s) {
        JSONArray orders; try { orders = new JSONObject(Basket.prefs(c).getString("brief", "{}")).optJSONArray("orders"); } catch (Exception e) { orders = null; }
        if (orders == null) return;
        String up = s.text.toUpperCase(Locale.ROOT), low = s.text.toLowerCase(Locale.ROOT);
        LinkedHashSet<String> pis = new LinkedHashSet<>(); Matcher m = PI.matcher(up); while (m.find()) pis.add(m.group());
        ArrayList<Double> nums = new ArrayList<>(); Matcher n = NUM.matcher(s.text); while (n.find() && nums.size() < 300) { try { nums.add(Double.parseDouble(n.group(1).replace(",", ""))); } catch (Exception ignored) { } }
        for (int i = 0; i < orders.length(); i++) {
            JSONObject o = orders.optJSONObject(i); if (o == null) continue; Match x = new Match(); x.order = o.optString("t");
            String pi = o.optString("pi").toUpperCase(Locale.ROOT); if (pi.length() >= 5 && (pis.contains(pi) || up.contains(pi))) { x.score += 70; x.why.add("PI / invoice number " + pi + " is written in it"); }
            String fo = o.optString("folder"); if (!fo.isEmpty() && Pattern.compile("(?i)(folder|#|no\\.?)\\s*" + Pattern.quote(fo) + "\\b").matcher(s.text).find()) { x.score += 25; x.why.add("folder no. " + fo); }
            double tot = o.optDouble("total", 0), left = o.optDouble("leftN", 0);
            for (double v : nums) { if (tot > 0 && Math.abs(v - tot) < 0.6) { x.score += 30; x.why.add("total " + o.optString("cur") + " " + v + " matches the order"); break; } }
            for (double v : nums) { if (left > 0 && Math.abs(v - left) < 0.6) { x.score += 25; x.why.add("amount " + v + " = what is still to pay"); break; } }
            String sup = o.optString("sup").toLowerCase(Locale.ROOT); if (sup.length() >= 4) { String first = sup.split("[\\s·]+")[0]; if (first.length() >= 4 && low.contains(first)) { x.score += 10; x.why.add("supplier " + o.optString("sup")); } }
            JSONArray sk = o.optJSONArray("skus"); if (sk != null) { int hits = 0; for (int j = 0; j < sk.length(); j++) { String code = sk.optString(j); if (code.length() >= 4 && up.contains(code.toUpperCase(Locale.ROOT))) { hits++; if (x.why.size() < 6) x.why.add("product " + code); } } x.score += Math.min(30, hits * 10); }
            String k = o.optString("k"); if (!k.isEmpty() && Pattern.compile("(?i)\\b(for|order|po)\\s*#?\\s*0*" + Pattern.quote(k.replaceFirst("^0+", "")) + "\\b").matcher(s.text).find()) { x.score += 20; x.why.add("“" + k + "” is written in it"); }
            if (x.score > 0) s.matches.add(x);
        }
        s.matches.sort((a, b) -> b.score - a.score);
        while (s.matches.size() > 5) s.matches.remove(s.matches.size() - 1);
    }
}
