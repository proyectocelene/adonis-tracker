package com.donat.adonistracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class RestTimerService extends Service {

    public static final String ACTION_START = "com.donat.adonistracker.TIMER_START";
    public static final String ACTION_ADD_SECONDS = "com.donat.adonistracker.TIMER_ADD";
    public static final String ACTION_STOP = "com.donat.adonistracker.TIMER_STOP";

    public static final String EXTRA_SECONDS = "seconds";
    public static final String EXTRA_DELTA = "delta";
    public static final String EXTRA_MESSAGE = "message";

    private static final String CHANNEL_ID = "adonis_rest_timer_live";
    private static final int NOTIFICATION_ID = 42100;

    public interface TimerStateListener {
        void onTimerStateChanged(boolean running, long endTimeMs, boolean completed);
    }

    private static volatile TimerStateListener stateListener = null;

    public static void setStateListener(@Nullable TimerStateListener listener) {
        stateListener = listener;
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private long endTimeMs = 0L;
    private String currentMessage = "Descanso Adonis";
    private Runnable completionRunnable = null;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_START.equals(action)) {
            int seconds = Math.max(1, intent.getIntExtra(EXTRA_SECONDS, 90));
            String msg = intent.getStringExtra(EXTRA_MESSAGE);
            currentMessage = (msg != null && !msg.trim().isEmpty()) ? msg.trim() : "Descanso Adonis";
            endTimeMs = System.currentTimeMillis() + (seconds * 1000L);
            startForegroundWithTimer();
            scheduleCompletion();
            emitState(true, endTimeMs, false);
        } else if (ACTION_ADD_SECONDS.equals(action)) {
            int delta = intent.getIntExtra(EXTRA_DELTA, 15);
            if (endTimeMs > 0L) {
                long now = System.currentTimeMillis();
                endTimeMs = Math.max(now + 1000L, endTimeMs + (delta * 1000L));
                updateNotification();
                scheduleCompletion();
                emitState(true, endTimeMs, false);
            }
        } else if (ACTION_STOP.equals(action)) {
            stopTimerAndService(false);
        }

        return START_NOT_STICKY;
    }

    private void scheduleCompletion() {
        if (completionRunnable != null) {
            handler.removeCallbacks(completionRunnable);
        }
        long delayMs = Math.max(0L, endTimeMs - System.currentTimeMillis());
        completionRunnable = () -> {
            playDuckingAlertAndVibrate();
            stopTimerAndService(true);
        };
        handler.postDelayed(completionRunnable, delayMs);
    }

    private void stopTimerAndService(boolean completed) {
        if (completionRunnable != null) {
            handler.removeCallbacks(completionRunnable);
            completionRunnable = null;
        }
        endTimeMs = 0L;
        emitState(false, 0L, completed);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void emitState(boolean running, long targetEndMs, boolean completed) {
        TimerStateListener listener = stateListener;
        if (listener != null) {
            listener.onTimerStateChanged(running, targetEndMs, completed);
        }
    }

    private void startForegroundWithTimer() {
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void updateNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIFICATION_ID, buildNotification());
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentPi = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Intent add15Intent = new Intent(this, RestTimerService.class);
        add15Intent.setAction(ACTION_ADD_SECONDS);
        add15Intent.putExtra(EXTRA_DELTA, 15);
        PendingIntent add15Pi = PendingIntent.getService(this, 1, add15Intent, piFlags);

        Intent stopIntent = new Intent(this, RestTimerService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 2, stopIntent, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(currentMessage)
                .setContentText("Cuenta regresiva activa")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setShowWhen(true)
                .setWhen(endTimeMs)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setContentIntent(contentPi)
                .addAction(0, "+15s", add15Pi)
                .addAction(0, "Detener", stopPi)
                .build();
    }

    /**
     * Reproduce un aviso sonoro limpio usando AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
     * para bajar suavemente Spotify/YouTube Music 1 segundo sin pausarlo nunca,
     * acompañado de vibración háptica.
     */
    private void playDuckingAlertAndVibrate() {
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest focusRequest = null;

        try {
            if (audioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                            .setAudioAttributes(attrs)
                            .setAcceptsDelayedFocusGain(false)
                            .setWillPauseWhenDucked(false)
                            .build();
                    audioManager.requestAudioFocus(focusRequest);
                } else {
                    audioManager.requestAudioFocus(null, AudioManager.STREAM_NOTIFICATION, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
                }
            }

            final ToneGenerator toneGen = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 85);
            toneGen.startTone(ToneGenerator.TONE_PROP_ACK, 260);
            handler.postDelayed(() -> {
                try {
                    toneGen.startTone(ToneGenerator.TONE_PROP_BEEP2, 320);
                } catch (Exception ignored) {}
            }, 300);

            final AudioFocusRequest finalReq = focusRequest;
            handler.postDelayed(() -> {
                try {
                    toneGen.release();
                } catch (Exception ignored) {}
                try {
                    if (audioManager != null) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && finalReq != null) {
                            audioManager.abandonAudioFocusRequest(finalReq);
                        } else {
                            audioManager.abandonAudioFocus(null);
                        }
                    }
                } catch (Exception ignored) {}
            }, 950);
        } catch (Exception ignored) {}

        // Vibración de fin de descanso
        try {
            long[] pattern = new long[]{0, 180, 90, 220};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vm.getDefaultVibrator().vibrate(VibrationEffect.createWaveform(pattern, -1));
                }
            } else {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createWaveform(pattern, -1));
                    } else {
                        v.vibrate(pattern, -1);
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Temporizador de Descanso Adonis",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Muestra la cuenta regresiva en vivo entre series");
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setShowBadge(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        if (completionRunnable != null) {
            handler.removeCallbacks(completionRunnable);
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
