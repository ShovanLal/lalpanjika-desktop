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
            LalpanjikaWidgetProvider.refreshAll(ctx);
        }
        call.resolve();
    }
}
