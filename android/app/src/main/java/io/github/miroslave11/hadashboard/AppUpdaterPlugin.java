package io.github.miroslave11.hadashboard;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Most k webové části: stav aktualizací, ruční kontrola, instalace a povolení (src/mobile/appUpdate.ts). */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void check(PluginCall call) {
        new Thread(() -> {
            Updater.checkAndDownload(getContext().getApplicationContext());
            call.resolve(status());
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            if (Updater.isReady(getContext())) Updater.openInstaller(getActivity());
            call.resolve(status());
        } catch (RuntimeException e) {
            call.reject("Instalátor nejde otevřít: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void openPermission(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app));
        call.resolve();
    }

    private JSObject status() {
        Context c = getContext();
        SharedPreferences p = Updater.prefs(c);
        JSObject o = new JSObject();
        try {
            o.put("version", Updater.installed(c).versionName);
        } catch (PackageManager.NameNotFoundException e) {
            o.put("version", "");
        }
        o.put("allowed", c.getPackageManager().canRequestPackageInstalls());
        o.put("latest", p.getString("latest", null));
        o.put("checkedAt", p.getLong("checkedAt", 0));
        o.put("ready", Updater.isReady(c));
        o.put("needsUser", p.getBoolean("needsUser", false));
        o.put("error", p.getString("error", null));
        return o;
    }
}
