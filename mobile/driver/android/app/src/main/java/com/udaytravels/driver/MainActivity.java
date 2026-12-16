package com.udaytravels.driver;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private static final Set<String> EXTERNAL_SCHEMES = new HashSet<>(Arrays.asList(
        "tel", "mailto", "whatsapp", "smsto"
    ));

    private static final Set<String> BLOCKED_NON_DRIVER_PREFIXES = new HashSet<>(Arrays.asList(
        "/admin", "/seats", "/passengers", "/booking", "/payment", "/wallet", "/account", "/hire"
    ));

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    if (uri == null) return super.shouldOverrideUrlLoading(view, request);

                    String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                    String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                    String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";

                    // 1. Keep Driver App strictly scoped to Driver Portal & APIs (block Admin & Customer flows)
                    if (host.contains("uday-travels") || host.contains("udaytravels")) {
                        for (String blocked : BLOCKED_NON_DRIVER_PREFIXES) {
                            if (path.startsWith(blocked)) {
                                view.loadUrl("https://uday-travels.vercel.app/driver");
                                return true;
                            }
                        }
                    }

                    // 2. Native passenger phone call & WhatsApp support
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
