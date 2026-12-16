package com.udaytravels.customer;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.appcompat.app.AppCompatDelegate;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private static final Set<String> EXTERNAL_SCHEMES = new HashSet<>(Arrays.asList(
        "upi", "tez", "phonepe", "paytmmp", "gpay", "bhim", "tel", "mailto", "whatsapp", "smsto"
    ));

    @Override
    public void onCreate(Bundle savedInstanceState) {
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setBackgroundColor(Color.parseColor("#FBF9F3"));
            WebSettings settings = webView.getSettings();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                settings.setForceDark(WebSettings.FORCE_DARK_OFF);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                settings.setAlgorithmicDarkeningAllowed(false);
            }

            webView.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri == null) return super.shouldOverrideUrlLoading(view, request);

                    String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                    String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                    String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";

                    // 1. Block Admin & Driver portals inside Customer Android App
                    if ((host.contains("uday-travels") || host.contains("udaytravels"))
                            && (path.startsWith("/admin") || path.startsWith("/driver"))) {
                        view.loadUrl("https://uday-travels.vercel.app/");
                        return true;
                    }

                    // 2. Native UPI Intent, Calling & WhatsApp App Launching
                    if ("intent".equals(scheme)) {
                        try {
                            Intent intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                            if (intent != null) {
                                startActivity(intent);
                                return true;
                            }
                        } catch (URISyntaxException | ActivityNotFoundException ignored) {}
                        return true;
                    }

                    if (EXTERNAL_SCHEMES.contains(scheme)
                            || "wa.me".equals(host)
                            || "api.whatsapp.com".equals(host)) {
                        try {
                            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                            startActivity(intent);
                        } catch (ActivityNotFoundException ignored) {}
                        return true;
                    }

                    return super.shouldOverrideUrlLoading(view, request);
                }
            });
        }
    }
}
