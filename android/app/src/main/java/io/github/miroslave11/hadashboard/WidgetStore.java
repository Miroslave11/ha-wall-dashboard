package io.github.miroslave11.hadashboard;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Uložená data widgetů: dlaždice každého widgetu (vybírají se v aplikaci, src/mobile/widgets.ts), přihlášení do HA
 * a poslední známé stavy entit. Soukromé úložiště aplikace, `allowBackup` je vypnuté.
 */
final class WidgetStore {

    private WidgetStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    private static SharedPreferences states(Context c) {
        return c.getSharedPreferences("widget-states", Context.MODE_PRIVATE);
    }

    private static JSONObject parse(String json) {
        try {
            return json == null ? null : new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    /* ---------- widgety a jejich dlaždice ---------- */

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, DashboardWidget.class));
    }

    static JSONArray items(Context c, int widgetId) {
        try {
            return new JSONArray(prefs(c).getString("widget_" + widgetId, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static JSONObject item(Context c, int widgetId, String entity) {
        JSONArray items = items(c, widgetId);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && item.optString("id").equals(entity)) return item;
        }
        return null;
    }

    static void saveItems(Context c, int widgetId, JSONArray items) {
        prefs(c).edit().putString("widget_" + widgetId, items.toString()).apply();
    }

    static void remove(Context c, int widgetId) {
        prefs(c).edit().remove("widget_" + widgetId).apply();
    }

    /** Entity ze všech widgetů, každá jednou. */
    static Set<String> entities(Context c) {
        Set<String> out = new LinkedHashSet<>();
        for (int id : ids(c)) {
            JSONArray items = items(c, id);
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item != null) out.add(item.optString("id"));
            }
        }
        return out;
    }

    /* ---------- přihlášení ---------- */

    /** {url, clientId, refreshToken}; null = aplikace není přihlášená. */
    static JSONObject auth(Context c) {
        return parse(prefs(c).getString("auth", null));
    }

    /** Přihlášení z aplikace (null = odhlášeno). Jiný účet nebo adresa zahodí staré stavy i přístup. */
    static void setAuth(Context c, JSONObject auth) {
        String next = auth == null ? null : auth.toString();
        String current = prefs(c).getString("auth", null);
        SharedPreferences.Editor edit = prefs(c).edit().remove("loginNeeded");
        if (next == null ? current != null : !next.equals(current)) {
            edit.putString("auth", next).remove("access").remove("accessUntil").remove("updatedAt").remove("error");
            states(c).edit().clear().apply();
        }
        edit.apply();
    }

    static String accessToken(Context c) {
        SharedPreferences p = prefs(c);
        return System.currentTimeMillis() < p.getLong("accessUntil", 0) ? p.getString("access", null) : null;
    }

    static void setAccessToken(Context c, String token, long until) {
        prefs(c).edit().putString("access", token).putLong("accessUntil", until).apply();
    }

    /** HA přihlášení odmítl: znovu se zkusí, až se aplikace otevře a pošle aktuální. */
    static boolean loginNeeded(Context c) {
        return prefs(c).getBoolean("loginNeeded", false);
    }

    static void setLoginNeeded(Context c) {
        prefs(c).edit().putBoolean("loginNeeded", true).remove("access").apply();
    }

    /* ---------- stavy ---------- */

    /** {state, unit, current_temperature}; null = ještě se nenačetl. */
    static JSONObject state(Context c, String entity) {
        return parse(states(c).getString(entity, null));
    }

    static void saveState(Context c, String entity, JSONObject state) {
        states(c).edit().putString(entity, state.toString()).apply();
    }

    static void saveAll(Context c, Map<String, JSONObject> all) {
        SharedPreferences.Editor edit = states(c).edit().clear();
        for (Map.Entry<String, JSONObject> e : all.entrySet()) edit.putString(e.getKey(), e.getValue().toString());
        edit.apply();
        prefs(c).edit().putLong("updatedAt", System.currentTimeMillis()).remove("error").apply();
    }

    static long updatedAt(Context c) {
        return prefs(c).getLong("updatedAt", 0);
    }

    static String error(Context c) {
        return prefs(c).getString("error", null);
    }

    static void setError(Context c, String error) {
        prefs(c).edit().putString("error", error).apply();
    }
}
