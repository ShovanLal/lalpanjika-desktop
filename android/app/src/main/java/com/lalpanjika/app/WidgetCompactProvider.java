package com.lalpanjika.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Color;
import android.widget.RemoteViews;

/**
 * Option F (2x2): কমপ্যাক্ট ঘড়ি — Compact Home-Screen 12H Watch Companion
 */
public class WidgetCompactProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        WidgetRenderer.refreshAllWidgets(context);
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        WidgetRenderer.refreshAllWidgets(context);
    }

    public static RemoteViews buildViews(Context ctx, WidgetRenderer.State st) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_compact);
        WidgetRenderer.bindOpenApp(ctx, v, R.id.widget_root);

        v.setInt(R.id.widget_root, "setBackgroundResource",
                st.dark ? R.drawable.widget_bg_dark : R.drawable.widget_bg_light);

        v.setImageViewBitmap(R.id.wf_dial, WidgetRenderer.renderChronographDial(st, 240, true));

        if (!st.hasData || st.cur == null) {
            v.setTextViewText(R.id.wf_label, "লালপঞ্জিকা");
            v.setTextColor(R.id.wf_label, Color.parseColor("#10B981"));
            return v;
        }

        v.setInt(R.id.wf_dot, "setColorFilter", st.accent);
        v.setTextViewText(R.id.wf_label, st.cur.shortTitle + " · " + WidgetRenderer.fmtDurCompact(st.remMs, st.bn));
        v.setTextColor(R.id.wf_label, st.accent);
        return v;
    }
}
