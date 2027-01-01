package com.lalpanjika.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.TimeZone;

/**
 * Single-slot native AlarmManager receiver for Lalpanjika.
 * Guarantees AT MOST ONE notification is shown in the status bar / shade at any time:
 * when a new yoga/moment/custom alarm fires, all previous notifications are automatically
 * cleared and replaced cleanly — even when the app is completely closed or after reboot.
 */
public class LalpanjikaAlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_FIRE = "com.lalpanjika.app.ACTION_ALARM_FIRE";
    public static final String PREFS_NAME = "lalpanjika_alarms";
    public static final String KEY_PAYLOAD = "alarm_payload";

    private static final int SINGLE_NOTIF_ID = 7777;
    private static final int REQ_NEXT_ALARM = 7001;
    private static final int REQ_OPEN_APP = 7002;
    private static final long SAME_WINDOW_MS = 60L * 1000L;

    public static class AlarmItem {
        public long at;
        public String title;
        public String body;
        public String tone;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();

        if (ACTION_FIRE.equals(action)) {
            boolean isTest = intent.getBooleanExtra("isTest", false);
            if (isTest) {
                String title = intent.getStringExtra("title");
                String body = intent.getStringExtra("body");
                String tone = intent.getStringExtra("tone");
                postSingleNotification(context,
                        title != null ? title : "লালপঞ্জিকা অ্যালার্ম টেস্ট",
                        body != null ? body : "অ্যান্ড্রয়েড ব্যাকগ্রাউন্ড অ্যালার্ম সক্রিয়!",
                        tone != null ? tone : "bell");
                return;
            }
            handleScheduledFire(context);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || "android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            scheduleNextFromStore(context, System.currentTimeMillis());
        }
    }

    public static void saveAndSchedule(Context context, String jsonPayload) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_PAYLOAD, jsonPayload != null ? jsonPayload : "").apply();
        scheduleNextFromStore(context, System.currentTimeMillis());
    }

    public static void scheduleTest(Context context, String title, String body, String tone) {
        if (context == null) return;
        postSingleNotification(context, title, body, tone != null ? tone : "bell");
    }

    private static void handleScheduledFire(Context context) {
        long now = System.currentTimeMillis();
        List<AlarmItem> upcoming = loadUpcomingAlarms(context, now - 90L * 1000L);

        // Pick all alarms due right now (within a 90s tolerance) so same-minute alerts merge cleanly
        List<AlarmItem> due = new ArrayList<>();
        for (AlarmItem item : upcoming) {
            if (item.at <= now + 30L * 1000L && item.at >= now - 120L * 1000L) {
                due.add(item);
            }
        }

        if (!due.isEmpty()) {
            AlarmItem primary = due.get(0);
            String title = primary.title;
            String body = primary.body;
            if (due.size() > 1) {
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < due.size(); i++) {
                    if (i > 0) sb.append(" · ");
                    sb.append(due.get(i).title);
                }
                title = primary.title;
                body = sb.toString();
            }
            postSingleNotification(context, title, body, primary.tone);
        }

        // Refresh home-screen widgets too on the exact boundary
        try {
            WidgetRenderer.refreshAllWidgets(context);
        } catch (Exception ignored) {}

        // Queue strictly the next alarm after this window
        scheduleNextFromStore(context, now + SAME_WINDOW_MS);
    }

    public static void scheduleNextFromStore(Context context, long afterMs) {
        List<AlarmItem> upcoming = loadUpcomingAlarms(context, afterMs);
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        Intent fireIntent = new Intent(context, LalpanjikaAlarmReceiver.class);
        fireIntent.setAction(ACTION_FIRE);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(context, REQ_NEXT_ALARM, fireIntent, flags);

        if (upcoming.isEmpty()) {
            am.cancel(pi);
            return;
        }

        long triggerAt = Math.max(System.currentTimeMillis() + 5000L, upcoming.get(0).at);
        try {
            boolean canExact = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                canExact = am.canScheduleExactAlarms();
            }
            if (canExact && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        }
    }

    private static List<AlarmItem> loadUpcomingAlarms(Context context, long afterMs) {
        List<AlarmItem> out = new ArrayList<>();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PAYLOAD, "");
        if (raw == null || raw.isEmpty()) return out;

        try {
            JSONObject obj = new JSONObject(raw);
            String defaultTone = obj.optString("tone", "bell");

            // 1. Moment / Yoga one-shot alarms (precomputed for next 14 days)
            JSONArray moments = obj.optJSONArray("moments");
            if (moments != null) {
                for (int i = 0; i < moments.length(); i++) {
                    JSONObject m = moments.getJSONObject(i);
                    long at = m.optLong("at", 0);
                    if (at >= afterMs) {
                        AlarmItem item = new AlarmItem();
                        item.at = at;
                        item.title = m.optString("title", "লালপঞ্জিকা");
                        item.body = m.optString("body", "");
                        item.tone = m.optString("tone", defaultTone);
                        out.add(item);
                    }
                }
            }

            // 2. Daily repeating custom clock-time alarms (compute next BST occurrence)
            JSONArray customs = obj.optJSONArray("customs");
            if (customs != null) {
                TimeZone bst = TimeZone.getTimeZone("GMT+06:00");
                for (int i = 0; i < customs.length(); i++) {
                    JSONObject c = customs.getJSONObject(i);
                    int hh = c.optInt("hh", -1);
                    int mm = c.optInt("mm", -1);
                    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) continue;
                    Calendar cal = Calendar.getInstance(bst);
                    cal.setTimeInMillis(afterMs);
                    cal.set(Calendar.HOUR_OF_DAY, hh);
                    cal.set(Calendar.MINUTE, mm);
                    cal.set(Calendar.SECOND, 0);
                    cal.set(Calendar.MILLISECOND, 0);
                    if (cal.getTimeInMillis() < afterMs) {
                        cal.add(Calendar.DAY_OF_MONTH, 1);
                    }
                    AlarmItem item = new AlarmItem();
                    item.at = cal.getTimeInMillis();
                    item.title = c.optString("title", "দৈনিক অ্যালার্ম");
                    item.body = c.optString("body", "");
                    item.tone = c.optString("tone", defaultTone);
                    out.add(item);
                }
            }
        } catch (Exception ignored) {}

        Collections.sort(out, new Comparator<AlarmItem>() {
            @Override
            public int compare(AlarmItem a, AlarmItem b) {
                return Long.compare(a.at, b.at);
            }
        });
        return out;
    }

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        createChannel(context, nm, "lalpanjika_bell", "মন্দির ঘণ্টা অ্যালার্ম", "alarm_bell", NotificationManager.IMPORTANCE_HIGH, true);
        createChannel(context, nm, "lalpanjika_soft", "নরম চাইম অ্যালার্ম", "alarm_soft", NotificationManager.IMPORTANCE_HIGH, true);
        createChannel(context, nm, "lalpanjika_alert", "স্পষ্ট অ্যালার্ম", "alarm_alert", NotificationManager.IMPORTANCE_HIGH, true);
        createChannel(context, nm, "lalpanjika_mute", "নীরব নোটিফিকেশন", null, NotificationManager.IMPORTANCE_DEFAULT, false);
    }

    private static void createChannel(Context ctx, NotificationManager nm, String id, String name, String rawName, int importance, boolean vibrate) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel existing = nm.getNotificationChannel(id);
        if (existing != null) return;
        NotificationChannel ch = new NotificationChannel(id, name, importance);
        ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        ch.enableVibration(vibrate);
        if (rawName != null) {
            Uri soundUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/raw/" + rawName);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build();
            ch.setSound(soundUri, attrs);
        } else {
            ch.setSound(null, null);
        }
        nm.createNotificationChannel(ch);
    }

    private static String channelIdForTone(String tone) {
        if ("soft".equals(tone)) return "lalpanjika_soft";
        if ("alert".equals(tone)) return "lalpanjika_alert";
        if ("mute".equals(tone)) return "lalpanjika_mute";
        return "lalpanjika_bell";
    }

    private static void postSingleNotification(Context context, String title, String body, String tone) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        ensureChannels(context);

        // Remove ALL previous Lalpanjika notifications so only ONE ever stays at the top!
        nm.cancelAll();

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentPi = PendingIntent.getActivity(context, REQ_OPEN_APP, openIntent, piFlags);

        String chId = channelIdForTone(tone);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, chId)
                .setSmallIcon(R.drawable.ic_stat_lalpanjika)
                .setColor(Color.parseColor("#10B981"))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority("mute".equals(tone) ? NotificationCompat.PRIORITY_DEFAULT : NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setOnlyAlertOnce(false)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setContentIntent(contentPi);

        // Legacy pre-Oreo sound support
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O && !"mute".equals(tone)) {
            String raw = "soft".equals(tone) ? "alarm_soft" : ("alert".equals(tone) ? "alarm_alert" : "alarm_bell");
            builder.setSound(Uri.parse("android.resource://" + context.getPackageName() + "/raw/" + raw));
        }

        nm.notify(SINGLE_NOTIF_ID, builder.build());
    }
}
