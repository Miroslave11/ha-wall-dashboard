package io.github.miroslave11.hadashboard;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;

/** Widget na ploše: dlaždice s tlačítky a čidly z Home Assistantu. Co ukazuje, se vybírá v aplikaci. */
public class DashboardWidget extends AppWidgetProvider {

    static final String ACTION_TAP = "io.github.miroslave11.hadashboard.WIDGET_TAP";
    static final String ACTION_REFRESH = "io.github.miroslave11.hadashboard.WIDGET_REFRESH";
    static final String EXTRA_WIDGET = "widgetId";
    static final String EXTRA_ENTITY = "entity";

    /** Systém dává příjemci 10 s, pak by aplikaci ohlásil jako neodpovídající. */
    private static final long LIMIT_MS = 9000;

    @Override
    public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        String action = intent.getAction();
        if (ACTION_TAP.equals(action)) {
            int widgetId = intent.getIntExtra(EXTRA_WIDGET, AppWidgetManager.INVALID_APPWIDGET_ID);
            String entity = intent.getStringExtra(EXTRA_ENTITY);
            if (entity != null) inBackground(() -> WidgetSync.tap(c, widgetId, entity));
        } else if (ACTION_REFRESH.equals(action)) {
            inBackground(() -> WidgetSync.refresh(c, true));
        } else {
            super.onReceive(context, intent);
        }
    }

    /** Nový widget, restart telefonu nebo aktualizace aplikace. */
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        Context c = context.getApplicationContext();
        for (int id : ids) WidgetRenderer.render(c, id);
        try {
            WidgetJob.schedule(c);
        } catch (RuntimeException e) {
            Log.e("HaDashboard", "Obnovování widgetu nejde naplánovat", e);
        }
        inBackground(() -> WidgetSync.refresh(c, false));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        WidgetRenderer.render(context.getApplicationContext(), id);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        for (int id : ids) WidgetStore.remove(context, id);
    }

    @Override
    public void onDisabled(Context context) {
        WidgetJob.cancel(context);
    }

    private void inBackground(Runnable work) {
        PendingResult result = goAsync();
        Thread worker = new Thread(work);
        new Thread(() -> {
            worker.start();
            try {
                worker.join(LIMIT_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                result.finish();
            }
        }).start();
    }
}
