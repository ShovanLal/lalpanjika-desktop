package com.lalpanjika.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

public class LalpanjikaWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "com.lalpanjika.app.WIDGET_REFRESH";
    private static final int REQ_OPEN_APP = 1001;
    private static final int REQ_REFRESH = 1002;
    private static final char[] BN_DIGITS = {'০','১','২','৩','৪','৫','৬','৭','৮','৯'};

    public static void refreshAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, LalpanjikaWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateSingleWidget(context, mgr, id);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) {
            refreshAll(context);
        }
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        cancelNextRefresh(context);
    }

    private static void updateSingleWidget(Context context, AppWidgetManager mgr, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_lalpanjika);

        // Tap anywhere on widget to open app
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent openPi = PendingIntent.getActivity(context, REQ_OPEN_APP, launchIntent, piFlags);
        views.setOnClickPendingIntent(R.id.widget_root, openPi);

        SharedPreferences prefs = context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(WidgetBridgePlugin.KEY_PAYLOAD, "");
        long nowMs = System.currentTimeMillis();
        long nextBoundaryMs = nowMs + 30L * 60L * 1000L;

        if (raw == null || raw.isEmpty()) {
            applyTheme(views, true);
            views.setTextViewText(R.id.w_title, "লালপঞ্জিকা");
            views.setTextViewText(R.id.w_loc, "BST");
            views.setTextViewText(R.id.w_status, "অ্যাপটি একবার খুলুন");
            views.setTextViewText(R.id.w_range, "ডাটা সিঙ্ক করতে ট্যাপ করুন");
            views.setTextViewText(R.id.w_tithi, "সম্পূর্ণ অফলাইন পঞ্জিকা");
            views.setTextViewText(R.id.w_brahma, "");
            mgr.updateAppWidget(widgetId, views);
            return;
        }

        try {
            JSONObject obj = new JSONObject(raw);
            boolean light = "light".equals(obj.optString("theme", "dark"));
            boolean bn = "bn".equals(obj.optString("lang", "bn"));
            String loc = obj.optString("loc", bn ? "ঢাকা" : "Dhaka");

            applyTheme(views, !light);
            views.setTextViewText(R.id.w_title, bn ? "লালপঞ্জিকা" : "Lalpanjika");
            views.setTextViewText(R.id.w_loc, loc);

            // 1. Current segment
            String statusText = bn ? "সাধারণ সময়" : "Neutral Time";
            String rangeText = "--";
            int accentColor = Color.parseColor("#10B981");

            JSONArray segs = obj.optJSONArray("segs");
            if (segs != null) {
                for (int i = 0; i < segs.length(); i++) {
                    JSONObject seg = segs.getJSONObject(i);
                    long s = seg.optLong("s", 0);
                    long e = seg.optLong("e", 0);
                    if (nowMs >= s && nowMs < e) {
                        statusText = seg.optString("t", statusText);
                        rangeText = fmtTime(s, bn) + " – " + fmtTime(e, bn);
                        accentColor = safeColor(seg.optString("c", "#64748B"), accentColor);
                        if (e > nowMs && e < nextBoundaryMs) {
                            nextBoundaryMs = e;
                        }
                        break;
                    }
                }
            }
            views.setTextViewText(R.id.w_status, statusText);
            views.setTextColor(R.id.w_status, accentColor);
            views.setInt(R.id.w_dot, "setColorFilter", accentColor);
            views.setTextViewText(R.id.w_range, rangeText);

            // 2. Current tithi
            String tithiText = "--";
            JSONArray tithis = obj.optJSONArray("tithis");
            if (tithis != null) {
                for (int i = 0; i < tithis.length(); i++) {
                    JSONObject t = tithis.getJSONObject(i);
                    long s = t.optLong("s", 0);
                    long e = t.optLong("e", 0);
                    if (nowMs >= s && nowMs < e) {
                        String name = t.optString("n", "");
                        String pk = t.optString("p", "");
                        String prefix = t.optInt("am", 0) == 1 ? "● " : (t.optInt("pu", 0) == 1 ? "○ " : (t.optInt("ek", 0) == 1 ? "✦ " : ""));
                        tithiText = prefix + name + (pk.isEmpty() ? "" : " (" + pk + ")") + " → " + fmtTime(e, bn);
                        if (e > nowMs && e < nextBoundaryMs) {
                            nextBoundaryMs = e;
                        }
                        break;
                    }
                }
            }
            views.setTextViewText(R.id.w_tithi, tithiText);

            // 3. Today's or upcoming Brahma Muhurta
            String bmText = "";
            JSONArray solar = obj.optJSONArray("solar");
            if (solar != null) {
                for (int i = 0; i < solar.length(); i++) {
                    JSONObject sol = solar.getJSONObject(i);
                    long bms = sol.optLong("bms", 0);
                    long bme = sol.optLong("bme", 0);
                    if (bme > nowMs) {
                        String lbl = bn ? "✦ ব্রহ্ম: " : "✦ Brahma: ";
                        bmText = lbl + fmtTime(bms, bn) + "–" + fmtTime(bme, bn);
                        break;
                    }
                }
            }
            views.setTextViewText(R.id.w_brahma, bmText);

            // Schedule next lightweight boundary refresh (clamped 1 min .. 60 min)
            long waitMs = Math.max(60L * 1000L, Math.min(60L * 60L * 1000L, (nextBoundaryMs - nowMs) + 2000L));
            scheduleNextRefresh(context, nowMs + waitMs);
        } catch (Exception ignored) {
            applyTheme(views, true);
            views.setTextViewText(R.id.w_status, "লালপঞ্জিকা");
            views.setTextViewText(R.id.w_range, "Tap to refresh");
        }

        mgr.updateAppWidget(widgetId, views);
    }

    private static void applyTheme(RemoteViews views, boolean dark) {
        if (dark) {
            views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_dark);
            views.setTextColor(R.id.w_title, Color.parseColor("#F3F4F6"));
            views.setTextColor(R.id.w_clock, Color.parseColor("#F3F4F6"));
            views.setTextColor(R.id.w_loc, Color.parseColor("#9CA3AF"));
            views.setTextColor(R.id.w_range, Color.parseColor("#CBD5E1"));
            views.setTextColor(R.id.w_tithi, Color.parseColor("#FBBF24"));
            views.setTextColor(R.id.w_brahma, Color.parseColor("#C4B5FD"));
        } else {
            views.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg_light);
            views.setTextColor(R.id.w_title, Color.parseColor("#0F172A"));
            views.setTextColor(R.id.w_clock, Color.parseColor("#0F172A"));
            views.setTextColor(R.id.w_loc, Color.parseColor("#475569"));
            views.setTextColor(R.id.w_range, Color.parseColor("#334155"));
            views.setTextColor(R.id.w_tithi, Color.parseColor("#B45309"));
            views.setTextColor(R.id.w_brahma, Color.parseColor("#6D28D9"));
        }
    }

    private static int safeColor(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static String fmtTime(long ms, boolean bn) {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(ms);
        int h24 = cal.get(Calendar.HOUR_OF_DAY);
        int min = cal.get(Calendar.MINUTE);
        String ap = h24 >= 12 ? "PM" : "AM";
        int h12 = h24 % 12;
        if (h12 == 0) h12 = 12;
        String base = String.format(Locale.US, "%02d:%02d", h12, min);
        return (bn ? toBnDigits(base) : base) + " " + ap;
    }

    private static String toBnDigits(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= '0' && c <= '9') {
                sb.append(BN_DIGITS[c - '0']);
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static void scheduleNextRefresh(Context context, long triggerAtMs) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, LalpanjikaWidgetProvider.class);
            intent.setAction(ACTION_REFRESH);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(context, REQ_REFRESH, intent, flags);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC, triggerAtMs, pi);
            }
        } catch (Exception ignored) {}
    }

    private static void cancelNextRefresh(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, LalpanjikaWidgetProvider.class);
            intent.setAction(ACTION_REFRESH);
            int flags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(context, REQ_REFRESH, intent, flags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {}
    }
}
