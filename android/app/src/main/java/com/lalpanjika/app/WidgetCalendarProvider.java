package com.lalpanjika.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Color;
import android.widget.RemoteViews;

/**
 * Option G (4x2): বড় ঘড়ি + কমপ্যাক্ট ইংরেজি ক্যালেন্ডার — Hero 12H Watch (time inside) + English Calendar + Sunset/Sunrise
 */
public class WidgetCalendarProvider extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_calendar);
        WidgetRenderer.bindOpenApp(ctx, v, R.id.widget_root);

        v.setInt(R.id.widget_root, "setBackgroundResource",
                st.dark ? R.drawable.widget_bg_dark : R.drawable.widget_bg_light);

        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#475569");
        int tithiCol = st.dark ? Color.parseColor("#FBBF24") : Color.parseColor("#B45309");
        int sunCol = st.dark ? Color.parseColor("#FB923C") : Color.parseColor("#EA580C");

        v.setImageViewBitmap(R.id.wg_dial, WidgetRenderer.renderChronographDial(st, 260, true));
        v.setImageViewBitmap(R.id.wg_cal, WidgetRenderer.renderCalendarBitmap(st, 300, 200));

        if (!st.hasData || st.cur == null) {
            v.setTextViewText(R.id.wg_status, "লালপঞ্জিকা");
            v.setTextColor(R.id.wg_status, Color.parseColor("#10B981"));
            v.setTextViewText(R.id.wg_loc, "BST");
            v.setTextColor(R.id.wg_loc, mut);
            v.setTextViewText(R.id.wg_next, "সিঙ্ক করতে ট্যাপ করুন");
            v.setTextColor(R.id.wg_next, mut);
            v.setTextViewText(R.id.wg_sun, "");
            v.setTextViewText(R.id.wg_tithi, "");
            return v;
        }

        v.setInt(R.id.wg_dot, "setColorFilter", st.accent);
        v.setTextViewText(R.id.wg_status, st.cur.shortTitle + " · " + WidgetRenderer.fmtDur(st.remMs, st.bn));
        v.setTextColor(R.id.wg_status, st.accent);
        v.setTextViewText(R.id.wg_loc, st.loc);
        v.setTextColor(R.id.wg_loc, mut);

        if (st.next != null) {
            v.setTextViewText(R.id.wg_next, (st.bn ? "এরপর: " : "Next: ") + st.next.shortTitle + " " + WidgetRenderer.fmtShort(st.next.s, st.bn));
            v.setTextColor(R.id.wg_next, fg);
        } else {
            v.setTextViewText(R.id.wg_next, "");
        }
        v.setTextViewText(R.id.wg_sun, (st.isDaytime ? "🌇 " : "🌅 ") + st.sunShortTime);
        v.setTextColor(R.id.wg_sun, sunCol);
        v.setTextViewText(R.id.wg_tithi, st.tithiFull);
        v.setTextColor(R.id.wg_tithi, tithiCol);
        v.setTextColor(R.id.wg_clock, mut);
        return v;
    }
}
