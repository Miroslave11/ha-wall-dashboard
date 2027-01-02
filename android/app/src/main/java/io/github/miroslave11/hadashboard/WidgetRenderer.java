package io.github.miroslave11.hadashboard;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import java.time.ZoneId;
import java.util.Collections;
import java.util.Date;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Vykreslí widgety z uložených dat (WidgetStore). Síť nepoužívá. */
final class WidgetRenderer {

    private static final int ACCENT = 0xFF5EE0FF;
    private static final int LIGHT = 0xFFFFD58A;
    private static final int TEXT = 0xFFF2F5FF;
    private static final int MUTED = 0xFF8D97B0;
    /** Od této výšky se vejde i spodní řádek s časem a obnovením. */
    private static final int FOOTER_MIN_DP = 100;
    private static final int FOOTER_DP = 32;

    /** Entity, na které se právě kleplo a čeká se na HA. */
    static final Set<String> busy = Collections.newSetFromMap(new ConcurrentHashMap<>());

    private WidgetRenderer() {}

    static void renderAll(Context c) {
        for (int id : WidgetStore.ids(c)) render(c, id);
    }

    static void render(Context c, int widgetId) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        Bundle size = manager.getAppWidgetOptions(widgetId);
        // na výšku platí nejmenší šířka a největší výška
        int width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int height = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        manager.updateAppWidget(widgetId, build(c, widgetId, width > 0 ? width : 250, height > 0 ? height : 110));
    }

    private static RemoteViews build(Context c, int widgetId, int width, int height) {
        RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONArray items = WidgetStore.items(c, widgetId);
        boolean loggedOut = WidgetStore.auth(c) == null || WidgetStore.loginNeeded(c);

        if (loggedOut || items.length() == 0) {
            view.setViewVisibility(R.id.widget_rows, View.GONE);
            view.setViewVisibility(R.id.widget_footer, View.GONE);
            view.setViewVisibility(R.id.widget_message, View.VISIBLE);
            view.setTextViewText(R.id.widget_message, c.getString(loggedOut ? R.string.widget_login : R.string.widget_empty));
            view.setOnClickPendingIntent(R.id.widget_message, openApp(c, widgetId, !loggedOut));
            return view;
        }

        boolean footer = height >= FOOTER_MIN_DP;
        view.setViewVisibility(R.id.widget_message, View.GONE);
        view.setViewVisibility(R.id.widget_rows, View.VISIBLE);
        view.setViewVisibility(R.id.widget_footer, footer ? View.VISIBLE : View.GONE);
        String error = WidgetStore.error(c);

        int[] grid = WidgetFormat.grid(items.length(), width - 12, height - 12 - (footer ? FOOTER_DP : 0));
        view.removeAllViews(R.id.widget_rows);
        for (int r = 0; r < grid[1]; r++) {
            RemoteViews row = new RemoteViews(c.getPackageName(), R.layout.widget_row);
            for (int i = r * grid[0]; i < Math.min(items.length(), (r + 1) * grid[0]); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item != null) row.addView(R.id.widget_row, tile(c, widgetId, item, error != null));
            }
            view.addView(R.id.widget_rows, row);
        }

        if (footer) {
            long at = WidgetStore.updatedAt(c);
            String time = at == 0 ? "" : DateFormat.getTimeFormat(c).format(new Date(at));
            String text = error == null ? time : time.isEmpty() ? error : error + " · " + time;
            view.setTextViewText(R.id.widget_status, text.isEmpty() ? c.getString(R.string.app_name) : text);
            view.setOnClickPendingIntent(R.id.widget_status, openApp(c, widgetId, false));
            view.setOnClickPendingIntent(R.id.widget_refresh, action(c, DashboardWidget.ACTION_REFRESH, widgetId, ""));
        }
        return view;
    }

    private static RemoteViews tile(Context c, int widgetId, JSONObject item, boolean stale) {
        String entity = item.optString("id");
        boolean button = item.has("service");
        JSONObject data = WidgetStore.state(c, entity);
        String state = data == null ? "" : data.optString("state");
        boolean known = !state.isEmpty() && !state.equals("unavailable") && !state.equals("missing");
        boolean active = known && contains(item.optJSONArray("active"), state);

        RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.widget_tile);
        view.setTextViewText(R.id.widget_name, item.optString("name", entity));
        view.setTextViewText(R.id.widget_value, busy.contains(entity) ? "…" : value(item, data, state));
        view.setTextColor(R.id.widget_value, !known || stale ? MUTED : active ? LIGHT : TEXT);
        view.setImageViewResource(R.id.widget_icon, icon(item.optString("icon")));
        view.setInt(R.id.widget_icon, "setColorFilter", !known || stale ? MUTED : active ? LIGHT : button ? TEXT : ACCENT);
        view.setInt(R.id.widget_tile, "setBackgroundResource", active ? R.drawable.widget_tile_on : button ? R.drawable.widget_tile : R.drawable.widget_tile_sensor);
        // tlačítko spustí službu, čidlo načte nové hodnoty
        view.setOnClickPendingIntent(
            R.id.widget_tile,
            action(c, button ? DashboardWidget.ACTION_TAP : DashboardWidget.ACTION_REFRESH, widgetId, entity)
        );
        return view;
    }

    private static String value(JSONObject item, JSONObject data, String state) {
        if (state.isEmpty()) return "–";
        if (state.equals("missing")) return "Není v HA";
        if (state.equals("unavailable")) return "Nedostupné";
        if (item.has("text")) return item.optString("text"); // scéna, skript, tlačítko: stav je jen čas spuštění
        if (item.has("attr")) {
            String attr = data.optString(item.optString("attr"));
            return attr.isEmpty() ? "–" : WidgetFormat.withUnit(attr, item.optString("unit"));
        }
        if (state.equals("unknown")) return "–";
        JSONObject labels = item.optJSONObject("labels");
        if (labels != null && labels.has(state)) return labels.optString(state);
        if (item.optBoolean("time")) return WidgetFormat.time(state, ZoneId.systemDefault());
        return WidgetFormat.withUnit(state, data.optString("unit"));
    }

    private static boolean contains(JSONArray list, String value) {
        for (int i = 0; list != null && i < list.length(); i++) if (value.equals(list.optString(i))) return true;
        return false;
    }

    /** Názvy ikon odpovídají typu WidgetIcon v src/mobile/widgets.ts. */
    private static int icon(String name) {
        switch (name) {
            case "bulb":
                return R.drawable.widget_bulb;
            case "power":
                return R.drawable.widget_power;
            case "play":
                return R.drawable.widget_play;
            case "blinds":
                return R.drawable.widget_blinds;
            case "thermo":
                return R.drawable.widget_thermo;
            case "drop":
                return R.drawable.widget_drop;
            case "window":
                return R.drawable.widget_window;
            case "battery":
                return R.drawable.widget_battery;
            case "flame":
                return R.drawable.widget_flame;
            default:
                return R.drawable.widget_sensor;
        }
    }

    private static PendingIntent action(Context c, String action, int widgetId, String entity) {
        // adresa odlišuje záměry různých dlaždic, jinak by Android použil ten první pro všechny
        Intent intent = new Intent(c, DashboardWidget.class)
            .setAction(action)
            .setData(Uri.parse("widget://" + widgetId + "/" + entity))
            .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
            .putExtra(DashboardWidget.EXTRA_WIDGET, widgetId)
            .putExtra(DashboardWidget.EXTRA_ENTITY, entity);
        return PendingIntent.getBroadcast(c, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context c, int widgetId, boolean edit) {
        Intent intent = new Intent(c, MainActivity.class)
            .setData(Uri.parse("widget://" + widgetId + (edit ? "/edit" : "/open")))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (edit) intent.putExtra(DashboardWidget.EXTRA_WIDGET, widgetId);
        return PendingIntent.getActivity(c, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
