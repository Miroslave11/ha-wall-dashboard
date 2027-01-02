package io.github.miroslave11.hadashboard;

import android.content.Context;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(HaLoginPlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        handleBack();
        try {
            UpdateJob.schedule(this);
        } catch (RuntimeException e) {
            // kvůli aktualizacím nesmí spadnout celá aplikace; kontrola při otevření funguje dál
            Log.e("HaDashboard", "Kontrolu aktualizací na pozadí nejde naplánovat", e);
        }
    }

    /** Tlačítko a gesto Zpět: krok zpět ve webu (zavře okno, vrátí na Domů), až z první obrazovky aplikaci opustí. */
    private void handleBack() {
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView web = getBridge() == null ? null : getBridge().getWebView();
                        if (web != null && web.canGoBack()) web.goBack();
                        else moveTaskToBack(true);
                    }
                }
            );
    }

    @Override
    public void onStart() {
        super.onStart();
        Updater.foreground = true;
        Context c = getApplicationContext();
        if (Updater.isCheckDue(c)) new Thread(() -> Updater.checkAndDownload(c)).start();
    }

    @Override
    public void onStop() {
        super.onStop();
        Updater.foreground = false;
        // stažená aktualizace se nainstaluje, až uživatel aplikaci opustí
        Context c = getApplicationContext();
        new Thread(() -> Updater.installIfPossible(c)).start();
        WidgetSync.refreshSoon(c); // na ploše hned uvidí, co v aplikaci přepnul
    }
}
