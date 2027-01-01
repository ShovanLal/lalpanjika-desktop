package com.lalpanjika.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Color;
import android.widget.RemoteViews;

/**
 * Option E2 (4x1): স্লিম গ্লাস রিবন — Donut Ring + Status + Slim Timeline + Next + Conditional Sunset/Sunrise
 */
public class WidgetRibbonProvider extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_ribbon);
        WidgetRenderer.bindOpenApp(ctx, v, R.id.widget_root);

        v.setInt(R.id.widget_root, "setBackgroundResource",
                st.dark ? R.drawable.widget_bg_glass_dark : R.drawable.widget_bg_glass_light);

        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#475569");
        int tithiCol = st.dark ? Color.parseColor("#FBBF24") : Color.parseColor("#B45309");
        int sunCol = st.dark ? Color.parseColor("#FB923C") : Color.parseColor("#EA580C");

        v.setImageViewBitmap(R.id.wr_donut, WidgetRenderer.renderDonutRing(st, 140));
        v.setImageViewBitmap(R.id.wr_timeline, WidgetRenderer.renderSlimTimeline(st, 300, 22));
        v.setTextColor(R.id.wr_clock, fg);

        if (!st.hasData || st.cur == null) {
            v.setTextViewText(R.id.wr_status, "লালপঞ্জিকা");
            v.setTextColor(R.id.wr_status, Color.parseColor("#10B981"));
            v.setTextViewText(R.id.wr_range, "ট্যাপ করুন");
            v.setTextColor(R.id.wr_range, mut);
            v.setTextViewText(R.id.wr_tithi, "");
            v.setTextViewText(R.id.wr_next_lbl, "");
            v.setTextViewText(R.id.wr_next, "");
            v.setTextViewText(R.id.wr_sun, "");
            return v;
        }

        v.setTextViewText(R.id.wr_status, st.cur.shortTitle);
        v.setTextColor(R.id.wr_status, st.accent);

        v.setTextViewText(R.id.wr_range, WidgetRenderer.fmtShort(st.cur.s, st.bn) + "–" + WidgetRenderer.fmtShort(st.cur.e, st.bn));
        v.setTextColor(R.id.wr_range, mut);
        v.setTextViewText(R.id.wr_tithi, st.tithiFull);
        v.setTextColor(R.id.wr_tithi, tithiCol);

        v.setTextViewText(R.id.wr_next_lbl, st.bn ? "পরবর্তী" : "NEXT");
        v.setTextColor(R.id.wr_next_lbl, mut);
        if (st.next != null) {
            v.setTextViewText(R.id.wr_next, st.next.shortTitle + " " + WidgetRenderer.fmtShort(st.next.s, st.bn));
            v.setTextColor(R.id.wr_next, st.next.color);
        } else {
            v.setTextViewText(R.id.wr_next, "--");
            v.setTextColor(R.id.wr_next, mut);
        }
        v.setTextViewText(R.id.wr_sun, (st.isDaytime ? "🌇 " : "🌅 ") + st.sunShortTime);
        v.setTextColor(R.id.wr_sun, sunCol);
        return v;
    }
}
