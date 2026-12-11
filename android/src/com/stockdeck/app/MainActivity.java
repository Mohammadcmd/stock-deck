package com.stockdeck.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.database.Cursor;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.WindowManager;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/** Stock Deck tablet app: shows the built-in inventory app and talks to the center laptop. */
public class MainActivity extends Activity {
    /** Fallback when the built-in download doesn't work: let the browser fetch the app. */
    void openInBrowser(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
    }

    private static final String HOST = "appassets.androidplatform.net";
    private static final int REQ_CAMERA = 1, REQ_FILE = 2;
    private WebView web;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> pendingFile;
    private final java.util.ArrayList<WebView> printViews = new java.util.ArrayList<WebView>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFF101317);
        getWindow().setNavigationBarColor(0xFF101317);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "StockDeckNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath();
                if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
                Map<String, String> h = new HashMap<String, String>();
                h.put("Cache-Control", "no-cache");
                try {
                    InputStream in = getAssets().open("www" + p);
                    return new WebResourceResponse(mime(p), "utf-8", 200, "OK", h, in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    public void run() {
                        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                            pendingPermission = request;
                            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                        } else {
                            request.grant(request.getResources());
                        }
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                boolean image = false;
                String[] types = params.getAcceptTypes();
                if (types != null) for (String t : types) if (t != null && t.startsWith("image")) image = true;
                i.setType(image ? "image/*" : "*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, image ? "Choose a picture" : "Choose a spreadsheet (CSV)"), REQ_FILE);
                } catch (Exception e) {
                    pendingFile = null;
                    return false;
                }
                return true;
            }
        });

        watchNetwork();
        if (state != null) web.restoreState(state);
        else web.loadUrl("https://" + HOST + "/index.html");
    }

    /** When WiFi comes back, tell the app to sync right away. */
    private void watchNetwork() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            cm.registerNetworkCallback(new NetworkRequest.Builder().build(), new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) { poke(1500); }
            });
        } catch (Exception ignored) { }
    }

    private void poke(long delay) {
        web.postDelayed(new Runnable() {
            public void run() { web.evaluateJavascript("window.sdResume && window.sdResume()", null); }
        }, delay);
    }

    private static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js")) return "application/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".json")) return "application/json";
        if (l.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == REQ_CAMERA && pendingPermission != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
                pendingPermission.grant(pendingPermission.getResources());
            else pendingPermission.deny();
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && pendingFile != null) {
            Uri[] r = null;
            if (result == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{data.getData()};
            pendingFile.onReceiveValue(r);
            pendingFile = null;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        poke(300);
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true); // keep the app (and anything unsent) alive in the background
    }

    /** Things the web app can ask the tablet to do. */
    class Bridge {
        @JavascriptInterface
        public void request(final String id, final String method, final String url, final String body, final int timeoutMs) {
            new Thread(new Runnable() {
                public void run() {
                    int code = 0;
                    String text = "", err = "";
                    HttpURLConnection c = null;
                    try {
                        c = (HttpURLConnection) new URL(url).openConnection();
                        c.setConnectTimeout(timeoutMs);
                        c.setReadTimeout(timeoutMs);
                        c.setRequestMethod(method);
                        c.setUseCaches(false);
                        if (body != null && "POST".equals(method)) {
                            c.setDoOutput(true);
                            c.setRequestProperty("Content-Type", "application/json");
                            OutputStream o = c.getOutputStream();
                            o.write(body.getBytes("UTF-8"));
                            o.close();
                        }
                        code = c.getResponseCode();
                        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                        if (in != null) {
                            ByteArrayOutputStream bo = new ByteArrayOutputStream();
                            byte[] buf = new byte[16384];
                            int n;
                            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                            in.close();
                            text = bo.toString("UTF-8");
                        }
                    } catch (Exception e) {
                        err = String.valueOf(e);
                        code = 0;
                    } finally {
                        if (c != null) c.disconnect();
                    }
                    final String js = "window.__sdNet && window.__sdNet(" + JSONObject.quote(id) + "," + code + ","
                            + JSONObject.quote(text) + "," + JSONObject.quote(err) + ")";
                    web.post(new Runnable() { public void run() { web.evaluateJavascript(js, null); } });
                }
            }).start();
        }

        @JavascriptInterface
        public void share(final String name, final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_SUBJECT, name);
                    i.putExtra(Intent.EXTRA_TEXT, text);
                    try { startActivity(Intent.createChooser(i, "Send " + name)); } catch (Exception ignored) { }
                }
            });
        }

        @JavascriptInterface
        public String version() { return "1.1"; }

        /** This app's build number, compared with the laptop's to offer updates. */
        @JavascriptInterface
        public int build() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
        }

        /** Download the newer app from the laptop and open Android's installer for it. */
        @JavascriptInterface
        public void installUpdate(final String url) {
            new Thread(new Runnable() {
                public void run() {
                    try {
                        final DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                        DownloadManager.Request rq = new DownloadManager.Request(Uri.parse(url));
                        rq.setTitle("Stock Deck update");
                        rq.setMimeType("application/vnd.android.package-archive");
                        rq.setDestinationInExternalFilesDir(MainActivity.this, null, "StockDeck-" + System.currentTimeMillis() + ".apk");
                        rq.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
                        final long id = dm.enqueue(rq);
                        for (int i = 0; i < 600; i++) {
                            Thread.sleep(1000);
                            Cursor c = dm.query(new DownloadManager.Query().setFilterById(id));
                            int st = -1;
                            if (c != null) { if (c.moveToFirst()) st = c.getInt(c.getColumnIndex(DownloadManager.COLUMN_STATUS)); c.close(); }
                            if (st == DownloadManager.STATUS_SUCCESSFUL) {
                                final Uri u = dm.getUriForDownloadedFile(id);
                                runOnUiThread(new Runnable() {
                                    public void run() {
                                        Intent in = new Intent(Intent.ACTION_VIEW);
                                        in.setDataAndType(u, "application/vnd.android.package-archive");
                                        in.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                                        try { startActivity(in); } catch (Exception e) { openInBrowser(url); }
                                    }
                                });
                                return;
                            }
                            if (st == DownloadManager.STATUS_FAILED) break;
                        }
                    } catch (Exception ignored) { }
                    runOnUiThread(new Runnable() { public void run() { openInBrowser(url); } });
                }
            }).start();
        }

        /** Print a page (sticker sheets) with Android's printing, which works with most WiFi printers. */
        @JavascriptInterface
        public void printHtml(final String html, final String name) {
            runOnUiThread(new Runnable() {
                public void run() {
                    final WebView pv = new WebView(MainActivity.this);
                    pv.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                            PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(PrintAttributes.MediaSize.NA_LETTER)
                                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                            pm.print(name, view.createPrintDocumentAdapter(name), attrs);
                        }
                    });
                    pv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
                    printViews.add(pv); // keep it alive until printing is done
                }
            });
        }
    }
}
