package fun.razminka.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Приложение «Разминка ума»: показывает сайт razminka.fun, но все файлы
 * сайта лежат внутри приложения (папка assets/www), поэтому игры работают
 * без интернета. Адреса https://razminka.fun/... перехватываются и отдаются
 * из этой папки; внешние ссылки открываются в обычном браузере.
 */
public class MainActivity extends Activity {

    static final String HOST = "razminka.fun";
    static final String START_URL = "https://" + HOST + "/";

    private WebView web;
    private HomeBanner homeBanner;
    private HintAd hintAd;

    // Скрипт, который приложение добавляет в начало каждой страницы сайта:
    //  - плашку веб-сайта не показываем (веб-реклама и счётчики заблокированы);
    //  - кнопка «Поделиться» открывает системное окно Android;
    //  - ссылка «Конфиденциальность» ведёт на политику приложения.
    private static final String APP_JS =
            "<script defer src='/mobile/app.js'></script>" +
            "<script>(function(){window.RZ_APP=1;" +
            "try{localStorage.setItem('rz_cookie_ok','true');}catch(e){}" +
            "try{navigator.share=function(d){d=d||{};" +
            "RZAndroid.share(String(d.text||'')+(d.url?(' '+d.url):''));return Promise.resolve();};}catch(e){}" +
            "document.addEventListener('DOMContentLoaded',function(){" +
            "document.documentElement.classList.add('in-app');" +
            "var l=document.querySelectorAll('a[href=\"/privacy/\"]');" +
            "for(var i=0;i<l.length;i++)l[i].setAttribute('href','/privacy/app/');});" +
            "})();</script>";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        FrameLayout bannerSlot = new FrameLayout(this);
        bannerSlot.setVisibility(View.GONE);
        root.addView(bannerSlot, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        homeBanner = new HomeBanner(this, bannerSlot, web);
        hintAd = new HintAd(this, web);
        setContentView(root);

        // Android 15+ рисует приложение «под» статус-баром и клавиатурой —
        // отодвигаем содержимое, чтобы ничего не пряталось.
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((View v, WindowInsets insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportMultipleWindows(false);

        web.addJavascriptInterface(new Bridge(), "RZAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new LocalSiteClient());

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBackOrClose);
        }

        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl(START_URL);
        }
    }

    private void goBackOrClose() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        goBackOrClose();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onPause() {
        homeBanner.setResumed(false);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        homeBanner.setResumed(true);
    }

    @Override
    protected void onDestroy() {
        homeBanner.destroy();
        hintAd.cancel();
        web.destroy();
        super.onDestroy();
    }

    static boolean isOwnHost(Uri u) {
        String h = u.getHost();
        return h != null && (h.equals(HOST) || h.equals("www." + HOST));
    }

    void openExternal(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    final class Bridge {
        @JavascriptInterface
        public void showHintAd(int request) {
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing() || web.getUrl() == null) return;
                Uri page = Uri.parse(web.getUrl());
                if (isOwnHost(page) && HintAd.isGame(page.getPath())) {
                    hintAd.load(request);
                }
            });
        }

        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text);
                try {
                    startActivity(Intent.createChooser(send, "Поделиться"));
                } catch (ActivityNotFoundException ignored) {
                }
            });
        }
    }

    final class LocalSiteClient extends WebViewClient {

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            hintAd.cancel();
            homeBanner.setOnHomePage(false);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (!url.equals(view.getUrl())) return;
            Uri uri = Uri.parse(url);
            String path = uri.getPath();
            if (isOwnHost(uri) && HintAd.isGame(path)) hintAd.prepare();
            homeBanner.setOnHomePage(isOwnHost(uri)
                    && (path == null || path.isEmpty() || path.equals("/")));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (isOwnHost(u)) return false;
            openExternal(u);
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (isOwnHost(u)) return serveAsset(u.getPath());
            // Всё остальное (реклама, счётчики) в приложении не загружаем.
            return empty(204, "No Content");
        }
    }

    WebResourceResponse serveAsset(String path) {
        if (path == null || path.isEmpty()) path = "/";
        if (path.contains("..")) return notFound();
        if (path.equals("/")) path = "/mobile/index.html";
        if (path.endsWith("/")) path += "index.html";
        else if (path.lastIndexOf('.') < path.lastIndexOf('/')) path += "/index.html";
        try {
            InputStream in = getAssets().open("www" + path);
            if (path.endsWith(".html")) in = withAppScript(in);
            return response(mime(path), 200, "OK", in);
        } catch (IOException e) {
            return notFound();
        }
    }

    static InputStream withAppScript(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        int n;
        while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
        in.close();
        String html = buf.toString("UTF-8");
        html = html.replace("</head>", "<link rel='stylesheet' href='/mobile/app.css'></head>");
        int head = html.indexOf("<head>");
        html = head >= 0
                ? html.substring(0, head + 6) + APP_JS + html.substring(head + 6)
                : APP_JS + html;
        return new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));
    }

    WebResourceResponse notFound() {
        try {
            return response("text/html", 404, "Not Found", withAppScript(getAssets().open("www/404.html")));
        } catch (IOException e) {
            return empty(404, "Not Found");
        }
    }

    static WebResourceResponse empty(int code, String reason) {
        return response("text/plain", code, reason, new ByteArrayInputStream(new byte[0]));
    }

    static WebResourceResponse response(String mime, int code, String reason, InputStream in) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-cache");
        boolean text = mime.startsWith("text/") || mime.endsWith("javascript")
                || mime.endsWith("json") || mime.endsWith("xml");
        return new WebResourceResponse(mime, text ? "utf-8" : null, code, reason, headers, in);
    }

    static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".txt")) return "text/plain";
        if (p.endsWith(".xml")) return "application/xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
