package it.registrocassa.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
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
        String spark = prefs.getString("spark", "");
        String patrimonio = prefs.getString("patrimonio", "");
        String patVar = prefs.getString("patVar", "");
        boolean clear = "trasparente".equals(prefs.getString("bg", "petrolio"));
        for (int id : ids) {
            Intent open = new Intent(Intent.ACTION_MAIN);
            open.addCategory(Intent.CATEGORY_LAUNCHER);
            open.setComponent(new ComponentName(context, MainActivity.class));
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            PendingIntent pOpen = PendingIntent.getActivity(
                context, id * 3 + 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_quick_add);
            views.setInt(R.id.widget_root, "setBackgroundResource",
                    clear ? R.drawable.widget_bg_clear : R.drawable.widget_bg);
            Bitmap sparkBmp = sparkBitmap(spark);
            if (sparkBmp != null) {
                views.setImageViewBitmap(R.id.widget_spark, sparkBmp);
                views.setViewVisibility(R.id.widget_spark, android.view.View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_spark, android.view.View.GONE);
            }
            views.setTextViewText(R.id.widget_balance, balance);
            views.setTextViewText(R.id.widget_spend,
                    (monthLabel == null || monthLabel.isEmpty() ? "Spese del mese" : "Spese di " + monthLabel)
                            + "  ·  " + monthSpend);
            if (patrimonio != null && !patrimonio.isEmpty()) {
                views.setTextViewText(R.id.widget_patrimonio,
                        "Patrimonio  " + patrimonio
                                + (patVar == null || patVar.isEmpty() ? "" : "  ·  " + patVar));
                views.setViewVisibility(R.id.widget_patrimonio, android.view.View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_patrimonio, android.view.View.GONE);
            }
            views.setOnClickPendingIntent(R.id.widget_top, pOpen);
            views.setOnClickPendingIntent(R.id.widget_in, addIntent(context, id * 3, "registrocassa://add?t=e"));
            views.setOnClickPendingIntent(R.id.widget_open, pOpen);
            views.setOnClickPendingIntent(R.id.widget_out, addIntent(context, id * 3 + 2, "registrocassa://add?t=u"));
            manager.updateAppWidget(id, views);
        }
    }

    /* Mini-grafico saldo (14 giorni, valori normalizzati 0-100 dall'app).
       Bitmap disegnata qui: RemoteViews non ha grafici nativi affidabili,
       ma un'immagine statica e' robusta su ogni launcher. */
    private static Bitmap sparkBitmap(String spark) {
        if (spark == null || spark.isEmpty()) return null;
        String[] parts = spark.split(",");
        if (parts.length < 2) return null;
        float[] v = new float[parts.length];
        try {
            for (int i = 0; i < parts.length; i++) {
                v[i] = Math.max(0f, Math.min(100f, Float.parseFloat(parts[i].trim())));
            }
        } catch (NumberFormatException e) {
            return null;
        }
        int w = 480, h = 96, pad = 8;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Path line = new Path();
        Path area = new Path();
        for (int i = 0; i < v.length; i++) {
            float x = pad + (w - 2f * pad) * i / (v.length - 1);
            float y = h - pad - (h - 2f * pad) * v[i] / 100f;
            if (i == 0) { line.moveTo(x, y); area.moveTo(x, h); area.lineTo(x, y); }
            else { line.lineTo(x, y); area.lineTo(x, y); }
            if (i == v.length - 1) area.lineTo(x, h);
        }
        area.close();
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(Color.argb(46, 198, 242, 78));
        c.drawPath(area, fill);
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(5f);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        stroke.setColor(Color.rgb(198, 242, 78));
        c.drawPath(line, stroke);
        float lx = w - pad, ly = h - pad - (h - 2f * pad) * v[v.length - 1] / 100f;
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        dot.setColor(Color.rgb(198, 242, 78));
        c.drawCircle(lx, ly, 7f, dot);
        return bmp;
    }
}
