package fun.razminka.app;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.rewarded.Reward;
import com.yandex.mobile.ads.rewarded.RewardedAd;
import com.yandex.mobile.ads.rewarded.RewardedAdEventListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoader;
import com.yandex.mobile.ads.rewarded.RewardedAdLoadListener;

final class HintAd implements RewardedAdEventListener {
    static boolean isGame(String path) {
        return java.util.Arrays.asList("/5-bukv/", "/gorod/", "/sudoku/", "/saper/",
                "/slovo/", "/filvord/", "/slova-iz-slova/", "/viktorina-goroda-rossii/",
                "/mobile/puzzle.html", "/mobile/blocks.html", "/mobile/falling.html").contains(path);
    }
    private final Activity activity;
    private final WebView web;
    private final RewardedAdLoader loader;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> finish("unavailable");
    private RewardedAd ad;
    private int request;
    private boolean rewarded;
    private RewardedAdLoadListener loading;

    HintAd(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        loader = new RewardedAdLoader(activity);
    }

    void load(int id) {
        if (request != 0 || id <= 0) return;
        request = id;
        if (ad != null) {
            show();
            return;
        }
        handler.postDelayed(timeout, 6500);
        prepare();
    }

    void prepare() {
        if (loading != null || ad != null) return;
        loading = new RewardedAdLoadListener() {
            @Override public void onAdLoaded(RewardedAd loaded) {
                if (loading != this) return;
                loading = null;
                ad = loaded;
                if (request != 0) show();
            }

            @Override public void onAdFailedToLoad(AdRequestError error) {
                if (loading != this) return;
                loading = null;
                if (request != 0) finish("unavailable");
            }
        };
        loader.loadAd(new AdRequest.Builder(BuildConfig.HINT_AD_ID).build(), loading);
    }

    private void show() {
        handler.removeCallbacks(timeout);
        if (!activity.hasWindowFocus() || activity.isFinishing()) {
            finish("unavailable");
            return;
        }
        ad.setAdEventListener(this);
        ad.show(activity);
    }

    @Override public void onRewarded(Reward reward) {
        rewarded = true;
    }

    @Override public void onAdDismissed() {
        finish(rewarded ? "rewarded" : "closed");
    }

    @Override public void onAdFailedToShow(AdError error) {
        finish("unavailable");
    }

    @Override public void onAdShown() {}
    @Override public void onAdClicked() {}
    @Override public void onAdImpression(ImpressionData data) {}

    private void finish(String result) {
        int id = request;
        cancel();
        if (id != 0 && !activity.isDestroyed()) {
            web.evaluateJavascript("window.rzHintResult && window.rzHintResult("
                    + id + ",'" + result + "')", null);
        }
    }

    void cancel() {
        handler.removeCallbacks(timeout);
        request = 0;
        rewarded = false;
        loading = null;
        loader.cancelLoading();
        if (ad != null) ad.setAdEventListener(null);
        ad = null;
    }
}
