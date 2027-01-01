package com.lalpanjika.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;

/**
 * Option A (4x2): ক্রনোগ্রাফ ক্লাসিক — 12H Watch Dial + Countdown + Next + Conditional Sunset/Sunrise
 */
public class LalpanjikaWidgetProvider extends AppWidgetProvider {

    public static void refreshAll(Context context) {
        WidgetRenderer.refreshAllWidgets(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        WidgetRenderer.refreshAllWidgets(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && WidgetRenderer.ACTION_REFRESH.equals(intent.getAction())) {
            WidgetRenderer.refreshAllWidgets(context);
        }
    }

    @Override
    public void onDisabled(Context context) {
        super.onDisabled(context);
        WidgetRenderer.refreshAllWidgets(context);
    }

    public static RemoteViews buildViews(Context ctx, WidgetRenderer.State st) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_classic);
        WidgetRenderer.bindOpenApp(ctx, v, R.id.widget_root);

        v.setInt(R.id.widget_root, "setBackgroundResource",
                st.dark ? R.drawable.widget_bg_dark : R.drawable.widget_bg_light);

        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#475569");
        int tithiCol = st.dark ? Color.parseColor("#FBBF24") : Color.parseColor("#B45309");
        int sunCol = st.dark ? Color.parseColor("#FB923C") : Color.parseColor("#EA580C");

        v.setImageViewBitmap(R.id.wc_dial, WidgetRenderer.renderChronographDial(st, 260, true));

        v.setTextViewText(R.id.wc_brand, st.bn ? "লালপঞ্জিকা" : "Lalpanjika");
        v.setTextColor(R.id.wc_brand, mut);
        v.setTextViewText(R.id.wc_loc, st.loc);
        v.setTextColor(R.id.wc_loc, mut);

        if (!st.hasData || st.cur == null) {
            v.setTextViewText(R.id.wc_status, "অ্যাপটি একবার খুলুন");
            v.setTextColor(R.id.wc_status, Color.parseColor("#10B981"));
            v.setTextViewText(R.id.wc_cd, "--");
            v.setTextColor(R.id.wc_cd, fg);
            v.setTextViewText(R.id.wc_range, "সিঙ্ক করতে ট্যাপ করুন");
            v.setTextColor(R.id.wc_range, mut);
            v.setTextViewText(R.id.wc_next, "");
            v.setTextViewText(R.id.wc_tithi, "");
            v.setTextViewText(R.id.wc_sun, "");
            return v;
        }

        v.setInt(R.id.wc_dot, "setColorFilter", st.accent);
        v.setTextViewText(R.id.wc_status, st.cur.title);
        v.setTextColor(R.id.wc_status, st.accent);

        v.setTextViewText(R.id.wc_cd_lbl, st.bn ? "শেষ হতে বাকি" : "ENDS IN");
        v.setTextColor(R.id.wc_cd_lbl, mut);
        v.setTextViewText(R.id.wc_cd, WidgetRenderer.fmtDur(st.remMs, st.bn));
        v.setTextColor(R.id.wc_cd, fg);
        v.setTextViewText(R.id.wc_range, WidgetRenderer.fmt12(st.cur.s, st.bn) + " – " + WidgetRenderer.fmt12(st.cur.e, st.bn));
        v.setTextColor(R.id.wc_range, mut);

        if (st.next != null) {
            v.setInt(R.id.wc_next_dot, "setColorFilter", st.next.color);
            v.setTextViewText(R.id.wc_next, (st.bn ? "এরপর: " : "Next: ") + st.next.shortTitle);
            v.setTextColor(R.id.wc_next, fg);
            v.setTextViewText(R.id.wc_next_time, WidgetRenderer.fmtShort(st.next.s, st.bn));
            v.setTextColor(R.id.wc_next_time, mut);
        } else {
            v.setTextViewText(R.id.wc_next, "");
            v.setTextViewText(R.id.wc_next_time, "");
        }

        v.setTextViewText(R.id.wc_tithi, st.tithiFull);
        v.setTextColor(R.id.wc_tithi, tithiCol);
        v.setTextViewText(R.id.wc_sun, (st.isDaytime ? "🌇 " : "🌅 ") + st.sunLabel + " " + st.sunShortTime);
        v.setTextColor(R.id.wc_sun, sunCol);
        return v;
    }
}
