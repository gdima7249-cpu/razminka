package fun.razminka.app;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

import com.yandex.mobile.ads.banner.BannerAdEventListener;
import com.yandex.mobile.ads.banner.BannerAdSize;
import com.yandex.mobile.ads.banner.BannerAdView;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.common.YandexAds;

/** Native advertising in a reserved layout slot on the game catalogue. */
final class HomeBanner {
    private final Activity activity;
    private final FrameLayout slot;
    private final View content;
    private final View.OnLayoutChangeListener sizeListener;
    private BannerAdView banner;
    private boolean loaded;
    private boolean onHomePage;
    private boolean resumed;
    private int widthDp;

    HomeBanner(Activity activity, FrameLayout slot, View content) {
        this.activity = activity;
        this.slot = slot;
        this.content = content;
        sizeListener = (view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            if (right - left != oldRight - oldLeft) update();
        };
        content.addOnLayoutChangeListener(sizeListener);
        if (!BuildConfig.YANDEX_BANNER_ID.isEmpty()) {
            YandexAds.setUserConsent(false);
        }
    }

    void setOnHomePage(boolean onHomePage) {
        this.onHomePage = onHomePage;
        if (!onHomePage) clear();
        else update();
    }

    void setResumed(boolean resumed) {
        this.resumed = resumed;
        update();
    }

    private void update() {
        if (!resumed || !onHomePage || BuildConfig.YANDEX_BANNER_ID.isEmpty()) {
            slot.setVisibility(View.GONE);
            return;
        }
        int availableDp = (int) (content.getWidth() / activity.getResources().getDisplayMetrics().density);
        if (availableDp <= 0) return;
        if (banner != null && availableDp == widthDp) {
            slot.setVisibility(loaded ? View.VISIBLE : View.GONE);
            return;
        }

        clear();
        widthDp = availableDp;
        BannerAdView view = new BannerAdView(activity);
        banner = view;
        slot.addView(view, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER));
        view.setAdSize(BannerAdSize.sticky(activity, widthDp));
        view.setBannerAdEventListener(new BannerAdEventListener() {
            @Override
            public void onAdLoaded() {
                if (banner != view || activity.isDestroyed()) return;
                loaded = true;
                if (resumed && onHomePage) slot.setVisibility(View.VISIBLE);
            }

            @Override
            public void onAdFailedToLoad(AdRequestError error) {
                if (banner != view) return;
                loaded = false;
                slot.setVisibility(View.GONE);
            }

            @Override public void onAdClicked() {}
            @Override public void onImpression(ImpressionData impressionData) {}
        });
        view.loadAd(new AdRequest.Builder(BuildConfig.YANDEX_BANNER_ID).build());
    }

    private void clear() {
        BannerAdView previous = banner;
        banner = null;
        loaded = false;
        slot.setVisibility(View.GONE);
        if (previous == null) return;
        previous.setBannerAdEventListener(null);
        slot.removeView(previous);
        previous.destroy();
    }

    void destroy() {
        content.removeOnLayoutChangeListener(sizeListener);
        clear();
    }
}
