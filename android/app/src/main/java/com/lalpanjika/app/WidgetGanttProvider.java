package com.lalpanjika.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Color;
import android.widget.RemoteViews;

/**
 * Option 12H-C (4x4): অ্যানালগ + ৬ ঘণ্টার জুম রুলার (Gantt) + ২৪ঘ কনটেক্সট বার
 */
public class WidgetGanttProvider extends AppWidgetProvider {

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
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_gantt);
        WidgetRenderer.bindOpenApp(ctx, v, R.id.widget_root);

        v.setInt(R.id.widget_root, "setBackgroundResource",
                st.dark ? R.drawable.widget_bg_dark : R.drawable.widget_bg_light);

        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#475569");
        int dim = st.dark ? Color.parseColor("#6B7280") : Color.parseColor("#64748B");
        int tithiCol = st.dark ? Color.parseColor("#FBBF24") : Color.parseColor("#B45309");
        int sunCol = st.dark ? Color.parseColor("#FB923C") : Color.parseColor("#EA580C");
        int nextLblCol = st.dark ? Color.parseColor("#38BDF8") : Color.parseColor("#0284C7");

        v.setTextColor(R.id.wgt_clock, fg);
        v.setTextColor(R.id.wgt_loc, mut);
        v.setTextColor(R.id.wgt_cd_lbl, mut);
        v.setTextColor(R.id.wgt_cd, fg);
        v.setTextColor(R.id.wgt_range, mut);
        v.setTextColor(R.id.wgt_next_lbl, nextLblCol);
        v.setTextColor(R.id.wgt_next_time, mut);
        v.setTextColor(R.id.wgt_sun, sunCol);
        v.setTextColor(R.id.wgt_ruler_lbl, mut);
        v.setTextColor(R.id.wgt_ctx_lbl, dim);
        v.setTextColor(R.id.wgt_tithi, tithiCol);

        v.setTextViewText(R.id.wgt_loc, st.loc);
        v.setTextViewText(R.id.wgt_bd_date, st.bdDate);
        v.setTextViewText(R.id.wgt_cd_lbl, st.bn ? "শেষ হতে বাকি" : "TIME LEFT");
        v.setTextViewText(R.id.wgt_next_lbl, st.bn ? "পরবর্তী ধাপ" : "NEXT WINDOW");
        v.setTextViewText(R.id.wgt_ruler_lbl, st.bn
                ? "জুমড টাইম রুলার (−২ঘ ◄ এখন ► +৪ঘ)"
                : "Zoomed Time Ruler (-2h ◄ NOW ► +4h)");
        v.setTextViewText(R.id.wgt_ctx_lbl, st.bn
                ? "২৪ ঘণ্টার পুরো দিনে অবস্থান"
                : "Position inside full 24H day");

        v.setImageViewBitmap(R.id.wgt_dial, WidgetRenderer.renderChronographDial(st, 340, true));
        v.setImageViewBitmap(R.id.wgt_ruler, WidgetRenderer.renderZoomGanttRuler(st, 820, 185));
        v.setImageViewBitmap(R.id.wgt_ctx_bar, WidgetRenderer.render24hContextBar(st, 820, 64));

        if (!st.hasData || st.cur == null) {
            v.setTextViewText(R.id.wgt_status, st.bn ? "লালপঞ্জিকা" : "Lalpanjika");
            v.setTextColor(R.id.wgt_status, Color.parseColor("#10B981"));
            v.setInt(R.id.wgt_dot, "setColorFilter", Color.parseColor("#10B981"));
            v.setTextViewText(R.id.wgt_cd, "--");
            v.setTextViewText(R.id.wgt_range, st.bn ? "ট্যাপ করে চালু করুন" : "Tap to open app");
            v.setTextViewText(R.id.wgt_next, "--");
            v.setTextViewText(R.id.wgt_next_time, "");
            v.setTextViewText(R.id.wgt_sun, "");
            v.setTextViewText(R.id.wgt_tithi, "");
            return v;
        }

        v.setTextViewText(R.id.wgt_status, st.cur.shortTitle);
        v.setTextColor(R.id.wgt_status, st.accent);
        v.setInt(R.id.wgt_dot, "setColorFilter", st.accent);

        v.setTextViewText(R.id.wgt_cd, WidgetRenderer.fmtDur(st.remMs, st.bn));
        v.setTextViewText(R.id.wgt_range,
                WidgetRenderer.fmt12(st.cur.s, st.bn) + " – " + WidgetRenderer.fmtShort(st.cur.e, st.bn));

        if (st.next != null) {
            v.setTextViewText(R.id.wgt_next, st.next.shortTitle);
            v.setTextColor(R.id.wgt_next, st.next.color);
            v.setTextViewText(R.id.wgt_next_time,
                    WidgetRenderer.fmt12(st.next.s, st.bn) + " – " + WidgetRenderer.fmtShort(st.next.e, st.bn)
                            + " (" + WidgetRenderer.fmtDurCompact(st.next.e - st.next.s, st.bn) + ")");
        } else {
            v.setTextViewText(R.id.wgt_next, "--");
            v.setTextColor(R.id.wgt_next, mut);
            v.setTextViewText(R.id.wgt_next_time, "");
        }

        v.setTextViewText(R.id.wgt_sun, st.sunFull);
        v.setTextViewText(R.id.wgt_tithi, st.tithiFull);
        return v;
    }
}
