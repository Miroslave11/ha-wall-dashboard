package io.github.miroslave11.hadashboard;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/** Načítání stavů pro widgety a klepnutí na tlačítka. Volat mimo hlavní vlákno (kromě refreshSoon). */
final class WidgetSync {

    private static final AtomicBoolean queued = new AtomicBoolean();

    private WidgetSync() {}

    /** Načte stavy na pozadí; víc požadavků krátce po sobě se spojí do jednoho. */
    static void refreshSoon(Context c) {
        if (WidgetStore.ids(c).length == 0 || !queued.compareAndSet(false, true)) return;
        new Thread(() -> refresh(c, false)).start();
    }

    static synchronized void refresh(Context c, boolean byUser) {
        queued.set(false);
        try {
            Map<String, JSONObject> all = new HashMap<>();
            for (String entity : WidgetStore.entities(c)) all.put(entity, HaApi.fetchState(c, entity));
            if (!all.isEmpty()) WidgetStore.saveAll(c, all);
        } catch (IOException | JSONException | RuntimeException e) {
            fail(c, e, byUser);
        }
        WidgetRenderer.renderAll(c);
    }

    /** Klepnutí na tlačítko: zavolá službu a počká na nový stav. */
    static void tap(Context c, int widgetId, String entity) {
        JSONObject item = WidgetStore.item(c, widgetId, entity);
        // druhé klepnutí, než doběhne první, by světlo hned zase přeplo
        if (item == null || !item.has("service") || !WidgetRenderer.busy.add(entity)) return;
        boolean done = false;
        try {
            WidgetRenderer.renderAll(c);
            JSONObject before = WidgetStore.state(c, entity);
            JSONObject after = HaApi.callService(c, item.optString("service"), entity);
            boolean keepsState = item.has("text");
            // zařízení se někdy ohlásí až chvíli po potvrzení služby
            for (int i = 0; after == null && !keepsState && i < 4; i++) {
                Thread.sleep(400);
                JSONObject now = HaApi.fetchState(c, entity);
                if (before == null || i == 3 || !now.optString("state").equals(before.optString("state"))) after = now;
            }
            if (after != null) WidgetStore.saveState(c, entity, after);
            done = true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | JSONException | RuntimeException e) {
            fail(c, e, true);
        } finally {
            WidgetRenderer.busy.remove(entity);
            WidgetRenderer.renderAll(c);
        }
        // tlačítko mohlo změnit i ostatní dlaždice (scéna, skupina světel)
        if (done) refresh(c, false);
    }

    private static void fail(Context c, Exception e, boolean byUser) {
        Log.w("HaDashboard", "Widget: " + e);
        boolean login = e instanceof HaApi.LoginException;
        WidgetStore.setError(c, c.getString(login ? R.string.widget_login_short : R.string.widget_offline));
        if (!byUser) return;
        int text = login ? R.string.widget_login : R.string.widget_offline_hint;
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, text, Toast.LENGTH_LONG).show());
    }
}
