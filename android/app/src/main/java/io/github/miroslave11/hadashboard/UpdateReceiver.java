package io.github.miroslave11.hadashboard;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;

/**
 * Výsledek tiché instalace od systému. Když neprojde nebo chce potvrzení, přepne se na instalaci tlačítkem
 * (Updater.openInstaller), aby se neúspěšný pokus neopakoval dokola.
 */
public class UpdateReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_SUCCESS) return;
        SharedPreferences.Editor edit = Updater.prefs(context).edit().putBoolean("needsUser", true);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // čekající relaci zrušit, potvrzení proběhne v systémovém instalátoru
            try {
                int id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1);
                context.getPackageManager().getPackageInstaller().abandonSession(id);
            } catch (RuntimeException ignored) {
                // relace už neexistuje
            }
        } else if (status != PackageInstaller.STATUS_FAILURE_ABORTED) {
            edit.putString("error", "Instalace na pozadí se nepovedla: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
        edit.apply();
    }
}
