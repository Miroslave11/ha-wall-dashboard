package io.github.miroslave11.hadashboard;

import android.content.Context;
import android.os.Bundle;
import android.util.Log;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        try {
            UpdateJob.schedule(this);
        } catch (RuntimeException e) {
            // kvůli aktualizacím nesmí spadnout celá aplikace; kontrola při otevření funguje dál
            Log.e("HaDashboard", "Kontrolu aktualizací na pozadí nejde naplánovat", e);
        }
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
    }
}
