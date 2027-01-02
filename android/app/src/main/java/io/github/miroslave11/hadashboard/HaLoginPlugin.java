package io.github.miroslave11.hadashboard;

import android.net.Uri;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Přihlášení do Home Assistantu (OAuth) uvnitř aplikace. Cizí adresy jinak Capacitor otevírá v prohlížeči, odkud se
 * přihlášení na https://localhost nemá jak vrátit. Povolená je jen přihlašovací stránka s návratem do této aplikace.
 * Záměrně ne přes `allowNavigation`: tím by stránka HA dostala přístup k nativním funkcím aplikace.
 */
@CapacitorPlugin(name = "HaLogin")
public class HaLoginPlugin extends Plugin {

    /** Po návratu z přihlášení zahodit historii, aby tlačítko Zpět nevedlo na použitou přihlašovací stránku. */
    private boolean loginOpened = false;
    private boolean listening = false;

    /** Ne v `load()`: Capacitor po načtení pluginů seznam posluchačů nahradí. */
    @Override
    protected void handleOnStart() {
        if (listening) return;
        listening = true;
        getBridge()
            .addWebViewListener(
                new WebViewListener() {
                    @Override
                    public void onPageLoaded(WebView webView) {
                        String url = webView.getUrl();
                        if (!loginOpened || url == null || !isAppPage(Uri.parse(url))) return;
                        loginOpened = false;
                        webView.clearHistory();
                    }
                }
            );
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!isLoginPage(url)) return null; // o ostatních adresách rozhoduje Capacitor
        loginOpened = true;
        return false; // načíst přímo v aplikaci
    }

    private boolean isLoginPage(Uri url) {
        if (!url.isHierarchical() || !"https".equals(url.getScheme()) || !"/auth/authorize".equals(url.getPath())) return false;
        String back = url.getQueryParameter("redirect_uri");
        return back != null && isAppPage(Uri.parse(back));
    }

    private boolean isAppPage(Uri url) {
        Uri app = Uri.parse(getBridge().getLocalUrl());
        return app.getScheme().equals(url.getScheme()) && app.getAuthority().equals(url.getAuthority());
    }
}
