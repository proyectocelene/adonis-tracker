package com.donat.adonistracker;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AdonisWidget")
public class AdonisWidgetPlugin extends Plugin {

    @PluginMethod
    public void updateSummary(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(
            AdonisWidgetProvider.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        SharedPreferences.Editor editor = prefs.edit();
        if (call.hasOption("weekLabel")) {
            editor.putString(AdonisWidgetProvider.KEY_WEEK_LABEL, call.getString("weekLabel"));
        }
        if (call.hasOption("dayTitle")) {
            editor.putString(AdonisWidgetProvider.KEY_DAY_TITLE, call.getString("dayTitle"));
        }
        if (call.hasOption("setsLabel")) {
            editor.putString(AdonisWidgetProvider.KEY_SETS_LABEL, call.getString("setsLabel"));
        }
        if (call.hasOption("weightLabel")) {
            editor.putString(AdonisWidgetProvider.KEY_WEIGHT_LABEL, call.getString("weightLabel"));
        }
        editor.apply();

        AdonisWidgetProvider.updateAllWidgets(getContext());

        JSObject res = new JSObject();
        res.put("updated", true);
        call.resolve(res);
    }
}
