package io.github.miroslave11.hadashboard;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Výsledek instalace aktualizace od systému. */
public class UpdateReceiver extends BroadcastReceiver {

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_SUCCESS) return;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // systém chce potvrzení: na obrazovce ho ukázat hned, z pozadí to nejde → nabídne ho aplikace po otevření
            Updater.prefs(context).edit().putBoolean("needsUser", true).apply();
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (Updater.foreground && confirm != null) {
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
            return;
        }
        String message = status == PackageInstaller.STATUS_FAILURE_ABORTED
            ? "Instalace byla zrušena."
            : "Instalace se nepovedla: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        Updater.prefs(context).edit().putString("error", message).apply();
    }
}
