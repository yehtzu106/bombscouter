package com.nhom1.bombscouter;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

public class MainActivity extends Activity {

    private static final String PREFS_NAME = "bombscouter_prefs_v1";
    private WebView webView;
    private Vibrator vibrator;
    private SharedPreferences prefs;
    private int safeTopDp = 0;
    private int safeBottomDp = 0;
    private int safeLeftDp = 0;
    private int safeRightDp = 0;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        vibrator = resolveVibrator();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#16222E"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setHapticFeedbackEnabled(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        webView.addJavascriptInterface(new GameBridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pushSafeInsetsToJs();
            }
        });

        setContentView(webView);
        configureWindow();
        observeWindowInsets(webView);
        registerBackHandler();

        webView.loadUrl("file:///android_asset/www/index.html");
    }

    private void configureWindow() {
        Window window = getWindow();
        if (window == null) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.setStatusBarColor(Color.parseColor("#16222E"));
        window.setNavigationBarColor(Color.parseColor("#16222E"));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        // Ensure DecorView is initialized before touching InsetsController (Android 11-13 fix)
        View decor = window.getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = decor != null ? decor.getWindowInsetsController() : null;
            if (controller != null) {
                controller.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
            }
        } else if (decor != null) {
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    private void observeWindowInsets(View target) {
        target.setOnApplyWindowInsetsListener((v, insets) -> {
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) density = 1f;

            int topPx = 0;
            int bottomPx = 0;
            int leftPx = 0;
            int rightPx = 0;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets sys = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                );
                topPx = sys.top;
                bottomPx = sys.bottom;
                leftPx = sys.left;
                rightPx = sys.right;
            } else {
                topPx = insets.getSystemWindowInsetTop();
                bottomPx = insets.getSystemWindowInsetBottom();
                leftPx = insets.getSystemWindowInsetLeft();
                rightPx = insets.getSystemWindowInsetRight();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    DisplayCutout cutout = insets.getDisplayCutout();
                    if (cutout != null) {
                        topPx = Math.max(topPx, cutout.getSafeInsetTop());
                        bottomPx = Math.max(bottomPx, cutout.getSafeInsetBottom());
                        leftPx = Math.max(leftPx, cutout.getSafeInsetLeft());
                        rightPx = Math.max(rightPx, cutout.getSafeInsetRight());
                    }
                }
            }

            safeTopDp = Math.round(topPx / density);
            safeBottomDp = Math.round(bottomPx / density);
            safeLeftDp = Math.round(leftPx / density);
            safeRightDp = Math.round(rightPx / density);

            pushSafeInsetsToJs();
            return insets;
        });
        target.requestApplyInsets();
    }

    private void pushSafeInsetsToJs() {
        if (webView == null) return;
        final String js = "if (window.applySafeInsets) { window.applySafeInsets("
                + safeTopDp + "," + safeBottomDp + "," + safeLeftDp + "," + safeRightDp + "); }";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private void registerBackHandler() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    this::dispatchBackToJs
            );
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        dispatchBackToJs();
    }

    private void dispatchBackToJs() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if (window.onAndroidBack) { window.onAndroidBack(); }",
                    null
            );
        } else {
            finish();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) {
            webView.evaluateJavascript("if (window.onAppPause) { window.onAppPause(); }", null);
            webView.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("if (window.onAppResume) { window.onAppResume(); }", null);
            pushSafeInsetsToJs();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private Vibrator resolveVibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
    }

    private void triggerVibration(String type) {
        if (vibrator == null || !vibrator.hasVibrator()) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect effect;
                switch (type) {
                    case "tap":
                        effect = VibrationEffect.createOneShot(14, 90);
                        break;
                    case "pickup":
                        effect = VibrationEffect.createOneShot(18, 120);
                        break;
                    case "place":
                        effect = VibrationEffect.createOneShot(26, 175);
                        break;
                    case "invalid":
                        effect = VibrationEffect.createWaveform(
                                new long[]{0, 18, 28, 18},
                                new int[]{0, 120, 0, 120},
                                -1
                        );
                        break;
                    case "explode":
                        effect = VibrationEffect.createWaveform(
                                new long[]{0, 65, 35, 115, 35, 75},
                                new int[]{0, 225, 0, 255, 0, 185},
                                -1
                        );
                        break;
                    case "victory":
                        effect = VibrationEffect.createWaveform(
                                new long[]{0, 38, 45, 38, 45, 95},
                                new int[]{0, 160, 0, 190, 0, 230},
                                -1
                        );
                        break;
                    case "alarm":
                        effect = VibrationEffect.createWaveform(
                                new long[]{0, 90, 60, 90, 60, 130},
                                new int[]{0, 210, 0, 210, 0, 255},
                                -1
                        );
                        break;
                    default:
                        effect = VibrationEffect.createOneShot(20, VibrationEffect.DEFAULT_AMPLITUDE);
                        break;
                }
                vibrator.vibrate(effect);
            } else {
                long ms = "explode".equals(type) ? 180 : ("alarm".equals(type) ? 200 : 25);
                vibrator.vibrate(ms);
            }
        } catch (Exception ignored) {
        }
    }

    public class GameBridge {
        @JavascriptInterface
        public void vibrate(String type) {
            runOnUiThread(() -> triggerVibration(type == null ? "tap" : type));
        }

        @JavascriptInterface
        public void saveState(String key, String value) {
            if (key == null) return;
            prefs.edit().putString(key, value).apply();
        }

        @JavascriptInterface
        public String loadState(String key) {
            if (key == null) return null;
            return prefs.getString(key, null);
        }

        @JavascriptInterface
        public void removeState(String key) {
            if (key == null) return;
            prefs.edit().remove(key).apply();
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> {
                try {
                    finishAndRemoveTask();
                } catch (Exception ignored) {
                }
                finishAffinity();
            });
        }

        @JavascriptInterface
        public void setThemeColor(String hex) {
            runOnUiThread(() -> {
                try {
                    int color = Color.parseColor(hex);
                    Window w = getWindow();
                    w.setStatusBarColor(color);
                    w.setNavigationBarColor(color);
                    if (webView != null) {
                        webView.setBackgroundColor(color);
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public String getSafeInsetsJson() {
            return "{\"top\":" + safeTopDp
                    + ",\"bottom\":" + safeBottomDp
                    + ",\"left\":" + safeLeftDp
                    + ",\"right\":" + safeRightDp + "}";
        }
    }
}
