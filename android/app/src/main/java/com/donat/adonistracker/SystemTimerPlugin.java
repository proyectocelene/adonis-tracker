package com.donat.adonistracker;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.provider.AlarmClock;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemTimer")
public class SystemTimerPlugin extends Plugin {

    @PluginMethod
    public void startTimer(PluginCall call) {
        Integer secondsObj = call.getInt("seconds", 90);
        int seconds = (secondsObj != null && secondsObj > 0) ? secondsObj : 90;
        String message = call.getString("message", "Descanso Adonis");
        boolean skipUi = Boolean.TRUE.equals(call.getBoolean("skipUi", true));

        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SET_TIMER);
            intent.putExtra(AlarmClock.EXTRA_LENGTH, seconds);
            intent.putExtra(AlarmClock.EXTRA_MESSAGE, message);
            intent.putExtra(AlarmClock.EXTRA_SKIP_UI, skipUi);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            getContext().startActivity(intent);
            ret.put("started", true);
            call.resolve(ret);
        } catch (ActivityNotFoundException ex) {
            ret.put("started", false);
            ret.put("reason", "no_clock_app");
            call.resolve(ret);
        } catch (SecurityException ex) {
            ret.put("started", false);
            ret.put("reason", "security_exception");
            call.resolve(ret);
        } catch (Exception ex) {
            ret.put("started", false);
            ret.put("reason", ex.getMessage() != null ? ex.getMessage() : "unknown_error");
            call.resolve(ret);
        }
    }
}
