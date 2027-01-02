package io.github.miroslave11.hadashboard;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;
import org.json.JSONObject;

/** Most k webové části: seznam widgetů na ploše, jejich dlaždice a přihlášení do HA (src/mobile/widgets.ts). */
@CapacitorPlugin(name = "HomeWidgets")
public class WidgetPlugin extends Plugin {

    private Context app() {
        return getContext().getApplicationContext();
    }

    @PluginMethod
    public void list(PluginCall call) {
        try {
            JSArray widgets = new JSArray();
            for (int id : WidgetStore.ids(app())) {
                widgets.put(new JSONObject().put("id", id).put("items", WidgetStore.items(app(), id)));
            }
            JSObject out = new JSObject();
            out.put("widgets", widgets);
            out.put("canPin", AppWidgetManager.getInstance(app()).isRequestPinAppWidgetSupported());
            call.resolve(out);
        } catch (JSONException e) {
            call.reject("Widgety nejde načíst: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        Integer id = call.getInt("id");
        JSArray items = call.getArray("items");
        if (id == null || items == null) {
            call.reject("Chybí widget nebo jeho obsah.");
            return;
        }
        WidgetStore.saveItems(app(), id, items);
        WidgetRenderer.render(app(), id);
        WidgetSync.refreshSoon(app());
        call.resolve();
    }

    /** Nabídne umístění widgetu na plochu; `false` = plocha to neumí. */
    @PluginMethod
    public void pin(PluginCall call) {
        boolean asked = AppWidgetManager.getInstance(app())
            .requestPinAppWidget(new ComponentName(app(), DashboardWidget.class), null, null);
        JSObject out = new JSObject();
        out.put("asked", asked);
        call.resolve(out);
    }

    /** Přihlášení z webové části; bez `refreshToken` = odhlášeno. */
    @PluginMethod
    public void setAuth(PluginCall call) {
        try {
            JSONObject auth = null;
            if (call.getString("refreshToken") != null) {
                auth = new JSONObject()
                    .put("url", call.getString("url"))
                    .put("clientId", call.getString("clientId"))
                    .put("refreshToken", call.getString("refreshToken"));
            }
            WidgetStore.setAuth(app(), auth);
            WidgetRenderer.renderAll(app());
            if (auth != null) WidgetSync.refreshSoon(app());
            call.resolve();
        } catch (JSONException e) {
            call.reject("Přihlášení pro widget nejde uložit: " + e.getMessage(), e);
        }
    }

    /** Klepnutí na prázdný widget otevře aplikaci s výběrem obsahu (i když aplikace ještě neběžela). */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        int id = intent.getIntExtra(DashboardWidget.EXTRA_WIDGET, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
        intent.removeExtra(DashboardWidget.EXTRA_WIDGET);
        JSObject data = new JSObject();
        data.put("id", id);
        notifyListeners("open", data, true);
    }

    /** Návrat do aplikace: widget mohl mezitím přibýt nebo zmizet. */
    @Override
    protected void handleOnResume() {
        notifyListeners("changed", new JSObject());
    }
}
