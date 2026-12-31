package com.donat.adonistracker;

import android.Manifest;
import android.content.Intent;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
        name = "SystemTimer",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class SystemTimerPlugin extends Plugin {

    @Override
    public void load() {
        RestTimerService.setStateListener((running, endTimeMs, completed) -> {
            JSObject payload = new JSObject();
            payload.put("running", running);
            payload.put("endTimeMs", endTimeMs);
            payload.put("completed", completed);
            notifyListeners("timerStateChanged", payload, true);
        });
    }

    @PluginMethod
    public void startTimer(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsPermCallback");
            return;
        }
        launchForegroundTimer(call);
    }

    @PermissionCallback
    private void notificationsPermCallback(PluginCall call) {
        // Incluso si el usuario denegó notificaciones, arrancamos el servicio para Audio Ducking y vibración
        launchForegroundTimer(call);
    }

    private void launchForegroundTimer(PluginCall call) {
        Integer secondsObj = call.getInt("seconds", 90);
        int seconds = (secondsObj != null && secondsObj > 0) ? secondsObj : 90;
        String message = call.getString("message", "Descanso Adonis");

        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(getContext(), RestTimerService.class);
            intent.setAction(RestTimerService.ACTION_START);
            intent.putExtra(RestTimerService.EXTRA_SECONDS, seconds);
            intent.putExtra(RestTimerService.EXTRA_MESSAGE, message);
            ContextCompat.startForegroundService(getContext(), intent);

            ret.put("started", true);
            ret.put("mode", "foreground_service");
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

    @PluginMethod
    public void addSeconds(PluginCall call) {
        Integer deltaObj = call.getInt("delta", 15);
        int delta = (deltaObj != null) ? deltaObj : 15;
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(getContext(), RestTimerService.class);
            intent.setAction(RestTimerService.ACTION_ADD_SECONDS);
            intent.putExtra(RestTimerService.EXTRA_DELTA, delta);
            getContext().startService(intent);
            ret.put("ok", true);
        } catch (Exception ex) {
            ret.put("ok", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void stopTimer(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(getContext(), RestTimerService.class);
            intent.setAction(RestTimerService.ACTION_STOP);
            getContext().startService(intent);
            ret.put("ok", true);
        } catch (Exception ex) {
            ret.put("ok", false);
        }
        call.resolve(ret);
    }
}
