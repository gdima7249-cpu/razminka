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

final class HintAd implements RewardedAdLoadListener, RewardedAdEventListener {
    private final Activity activity;
    private final WebView web;
    private final RewardedAdLoader loader;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> finish("unavailable");
    private RewardedAd ad;
    private int request;
    private boolean rewarded;

    HintAd(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        loader = new RewardedAdLoader(activity);
    }

    void load(int id) {
        if (request != 0 || id <= 0) return;
        request = id;
        handler.postDelayed(timeout, 12000);
        loader.loadAd(new AdRequest.Builder(BuildConfig.HINT_AD_ID).build(), this);
    }

    @Override public void onAdLoaded(RewardedAd loaded) {
        if (request == 0) return;
        handler.removeCallbacks(timeout);
        if (!activity.hasWindowFocus() || activity.isFinishing()) {
            finish("unavailable");
            return;
        }
        ad = loaded;
        ad.setAdEventListener(this);
        ad.show(activity);
    }

    @Override public void onRewarded(Reward reward) {
        rewarded = true;
    }

    @Override public void onAdDismissed() {
        finish(rewarded ? "rewarded" : "closed");
    }

    @Override public void onAdFailedToLoad(AdRequestError error) {
        finish("unavailable");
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
        loader.cancelLoading();
        if (ad != null) ad.setAdEventListener(null);
        ad = null;
    }
}
