package it.registrocassa.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Ponte widget: l'app scrive patrimonio e spese del mese (gia' formattati)
   nelle SharedPreferences; il widget li legge e si ridisegna subito.
   Se l'utente ha nascosto gli importi nel widget, qui arrivano solo
   i puntini: i valori veri non vengono nemmeno salvati. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    public static final String PREFS = "rc_widget";

    @PluginMethod
    public void setData(PluginCall call) {
        boolean hide = Boolean.TRUE.equals(call.getBoolean("hide", false));
        SharedPreferences.Editor ed = getContext()
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        ed.putString("balance", hide ? "•••" : call.getString("balance", "—"));
        ed.putString("monthSpend", hide ? "•••" : call.getString("monthSpend", "—"));
        ed.putString("monthLabel", call.getString("monthLabel", ""));
        ed.putString("spark", hide ? "" : call.getString("spark", ""));
        ed.putString("bg", call.getString("bg", "petrolio"));
        String pat = hide ? "" : call.getString("patrimonio", "");
        String patVar = hide ? "" : call.getString("patVar", "");
        ed.putString("patrimonio", pat == null ? "" : pat);
        ed.putString("patVar", patVar == null ? "" : patVar);
        ed.apply();

        Context ctx = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        int[] ids = manager.getAppWidgetIds(new ComponentName(ctx, QuickAddWidget.class));
        if (ids.length > 0) {
            Intent intent = new Intent(ctx, QuickAddWidget.class);
            intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            ctx.sendBroadcast(intent);
        }
        call.resolve();
    }
}
