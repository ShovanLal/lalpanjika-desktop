package com.lalpanjika.app;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    public static final String PREFS_NAME = "lalpanjika_widget";
    public static final String KEY_PAYLOAD = "payload";

    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        String payload = call.getString("payload", "");
        Context ctx = getContext();
        if (ctx != null && payload != null && !payload.isEmpty()) {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_PAYLOAD, payload).apply();
            WidgetRenderer.refreshAllWidgets(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void syncAlarms(PluginCall call) {
        String payload = call.getString("payload", "");
        Context ctx = getContext();
        if (ctx != null) {
            LalpanjikaAlarmReceiver.saveAndSchedule(ctx, payload);
        }
        call.resolve();
    }

    @PluginMethod
    public void testAlarm(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            String title = call.getString("title", "লালপঞ্জিকা অ্যালার্ম টেস্ট");
            String body = call.getString("body", "অ্যান্ড্রয়েড ব্যাকগ্রাউন্ড অ্যালার্ম সক্রিয়!");
            String tone = call.getString("tone", "bell");
            LalpanjikaAlarmReceiver.scheduleTest(ctx, title, body, tone);
        }
        call.resolve();
    }
}
