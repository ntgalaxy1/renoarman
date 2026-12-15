package com.renoarman.store;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int BRAND_DARK_COLOR = Color.parseColor("#0D0D0D");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBarsAndSafeInsets();
    }

    @Override
    public void onStart() {
        super.onStart();
        configureWebViewFraming();
    }

    @Override
    public void onResume() {
        super.onResume();
        configureWebViewFraming();
    }

    @SuppressWarnings("deprecation")
    private void configureSystemBarsAndSafeInsets() {
        Window window = getWindow();
        if (window == null) {
            return;
        }

        // Keep WebView strictly inside the safe visible viewport on Android 8..15
        // (prevents Android 15 edge-to-edge status bar & notch overlap with header)
        window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);

        if (Build.VERSION.SDK_INT < 35) {
            window.setStatusBarColor(BRAND_DARK_COLOR);
            window.setNavigationBarColor(BRAND_DARK_COLOR);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }

        View decorView = window.getDecorView();
        decorView.setBackgroundColor(BRAND_DARK_COLOR);

        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(window, decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(BRAND_DARK_COLOR);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets safeBars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomInset = Math.max(safeBars.bottom, imeInsets.bottom);

                view.setPadding(safeBars.left, safeBars.top, safeBars.right, bottomInset);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    private void configureWebViewFraming() {
        if (this.bridge == null) {
            return;
        }
        WebView webView = this.bridge.getWebView();
        if (webView == null) {
            return;
        }

        webView.setBackgroundColor(BRAND_DARK_COLOR);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        if (settings != null) {
            // Lock 100% text zoom so device font-size settings never blow layouts out of frame
            settings.setTextZoom(100);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
        }
    }
}
