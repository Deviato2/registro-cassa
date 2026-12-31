package it.registrocassa.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

/** Widget Home: saldo totale, spese del mese e tre pulsanti
    (nuova entrata, apri l'app, nuova spesa). Gli importi li scrive
    l'app a ogni salvataggio; se nascosti, qui ci sono solo puntini. */
public class QuickAddWidget extends AppWidgetProvider {
    private static PendingIntent addIntent(Context context, int code, String uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uri));
        intent.setComponent(new ComponentName(context, MainActivity.class));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = context.getSharedPreferences(
                WidgetBridgePlugin.PREFS, Context.MODE_PRIVATE);
        String balance = prefs.getString("balance", "—");
        String monthSpend = prefs.getString("monthSpend", "—");
        String monthLabel = prefs.getString("monthLabel", "");
        for (int id : ids) {
            Intent open = new Intent(Intent.ACTION_MAIN);
            open.addCategory(Intent.CATEGORY_LAUNCHER);
            open.setComponent(new ComponentName(context, MainActivity.class));
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            PendingIntent pOpen = PendingIntent.getActivity(
                context, id * 3 + 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_add);
            views.setTextViewText(R.id.widget_balance, balance);
            views.setTextViewText(R.id.widget_spend,
                    (monthLabel == null || monthLabel.isEmpty() ? "Spese del mese" : "Spese di " + monthLabel)
                            + "  ·  " + monthSpend);
            views.setOnClickPendingIntent(R.id.widget_top, pOpen);
            views.setOnClickPendingIntent(R.id.widget_in, addIntent(context, id * 3, "registrocassa://add?t=e"));
            views.setOnClickPendingIntent(R.id.widget_open, pOpen);
            views.setOnClickPendingIntent(R.id.widget_out, addIntent(context, id * 3 + 2, "registrocassa://add?t=u"));
            manager.updateAppWidget(id, views);
        }
    }
}
