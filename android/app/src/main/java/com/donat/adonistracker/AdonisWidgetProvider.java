package com.donat.adonistracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/**
 * Widget nativo de pantalla de inicio para Adonis Tracker.
 * Muestra la rutina del día, progreso de series y último peso corporal,
 * leyendo desde SharedPreferences sin consumir batería en segundo plano.
 */
public class AdonisWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "adonis_widget_prefs";
    public static final String KEY_DAY_TITLE = "day_title";
    public static final String KEY_WEEK_LABEL = "week_label";
    public static final String KEY_SETS_LABEL = "sets_label";
    public static final String KEY_WEIGHT_LABEL = "weight_label";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, AdonisWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateAppWidget(context, manager, id);
            }
        }
    }

    private static void updateAppWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String weekLabel = prefs.getString(KEY_WEEK_LABEL, "ADONIS TRACKER");
        String dayTitle = prefs.getString(KEY_DAY_TITLE, "Toca para abrir tu rutina");
        String setsLabel = prefs.getString(KEY_SETS_LABEL, "Listo para entrenar");
        String weightLabel = prefs.getString(KEY_WEIGHT_LABEL, "");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_adonis);
        views.setTextViewText(R.id.widget_week_label, weekLabel);
        views.setTextViewText(R.id.widget_day_title, dayTitle);
        views.setTextViewText(R.id.widget_sets_label, setsLabel);
        views.setTextViewText(R.id.widget_weight_label, weightLabel);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        manager.updateAppWidget(appWidgetId, views);
    }
}
