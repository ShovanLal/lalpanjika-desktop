package com.lalpanjika.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

public class WidgetRenderer {
    public static final String ACTION_REFRESH = "com.lalpanjika.app.WIDGET_REFRESH";
    private static final int REQ_OPEN_APP = 1001;
    private static final int REQ_REFRESH = 1002;
    private static final char[] BN_DIGITS = {'০','১','২','৩','৪','৫','৬','৭','৮','৯'};
    private static final String[] MONTHS_SHORT = {"JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"};
    private static final String[] DOW_EN = {"SUN","MON","TUE","WED","THU","FRI","SAT"};
    private static final String[] DOW_SINGLE = {"S","M","T","W","T","F","S"};

    public static class Seg {
        public long s, e;
        public String st, title, shortTitle;
        public int color;
        public boolean clash;
    }

    public static class State {
        public boolean hasData = false;
        public boolean dark = true;
        public boolean bn = true;
        public String loc = "ঢাকা";
        public String bdDate = "";
        public long nowMs = 0;
        public long nextRefreshMs = 0;
        public Seg cur = null;
        public Seg next = null;
        public List<Seg> segs = new ArrayList<>();
        public String tithiName = "--";
        public String tithiEndShort = "";
        public String tithiFull = "--";
        public long sunriseMs = 0;
        public long sunsetMs = 0;
        public String sunLabel = "";
        public String sunTime = "";
        public String sunShortTime = "";
        public String sunFull = "";
        public boolean isDaytime = true;
        public long remMs = 0;
        public float prog = 0f;
        public int accent = Color.parseColor("#10B981");
        public Map<String, Integer> calDots = new HashMap<>();
    }

    public static State parseState(Context context) {
        State st = new State();
        long nowMs = System.currentTimeMillis();
        st.nowMs = nowMs;
        st.nextRefreshMs = nowMs + 5L * 60L * 1000L; // default 5 min for fresh watch hands

        SharedPreferences prefs = context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(WidgetBridgePlugin.KEY_PAYLOAD, "");
        if (raw == null || raw.isEmpty()) {
            return st;
        }

        try {
            JSONObject obj = new JSONObject(raw);
            st.hasData = true;
            st.dark = !"light".equals(obj.optString("theme", "dark"));
            st.bn = "bn".equals(obj.optString("lang", "bn"));
            st.loc = obj.optString("loc", st.bn ? "ঢাকা" : "Dhaka");
            st.bdDate = obj.optString("bdDate", "");

            // Parse segments
            JSONArray segsArr = obj.optJSONArray("segs");
            if (segsArr != null) {
                for (int i = 0; i < segsArr.length(); i++) {
                    JSONObject j = segsArr.getJSONObject(i);
                    Seg sg = new Seg();
                    sg.s = j.optLong("s", 0);
                    sg.e = j.optLong("e", 0);
                    sg.st = j.optString("st", "neutral");
                    sg.title = j.optString("t", st.bn ? "সাধারণ সময়" : "Neutral Time");
                    sg.shortTitle = shortSegTitle(sg.title, sg.st, sg.clash = (j.optInt("cl", 0) == 1), st.bn);
                    sg.color = safeColor(j.optString("c", "#64748B"), Color.parseColor("#64748B"));
                    st.segs.add(sg);
                }
            }

            // Locate current & next segment
            int curIdx = -1;
            for (int i = 0; i < st.segs.size(); i++) {
                Seg sg = st.segs.get(i);
                if (nowMs >= sg.s && nowMs < sg.e) {
                    curIdx = i;
                    st.cur = sg;
                    break;
                }
            }
            if (curIdx >= 0) {
                if (curIdx + 1 < st.segs.size()) {
                    st.next = st.segs.get(curIdx + 1);
                }
                st.remMs = Math.max(0, st.cur.e - nowMs);
                long span = Math.max(1L, st.cur.e - st.cur.s);
                st.prog = Math.max(0f, Math.min(1f, (float) (nowMs - st.cur.s) / (float) span));
                st.accent = "neutral".equals(st.cur.st) ? Color.parseColor("#64748B") : st.cur.color;
                if (st.cur.e > nowMs && st.cur.e < st.nextRefreshMs) {
                    st.nextRefreshMs = st.cur.e + 1500L;
                }
            }

            // Parse tithi
            JSONArray tithisArr = obj.optJSONArray("tithis");
            if (tithisArr != null) {
                for (int i = 0; i < tithisArr.length(); i++) {
                    JSONObject t = tithisArr.getJSONObject(i);
                    long s = t.optLong("s", 0);
                    long e = t.optLong("e", 0);
                    if (nowMs >= s && nowMs < e) {
                        String n = t.optString("n", "");
                        String prefix = t.optInt("am", 0) == 1 ? "● " : (t.optInt("pu", 0) == 1 ? "○ " : (t.optInt("ek", 0) == 1 ? "✦ " : ""));
                        st.tithiName = prefix + n;
                        st.tithiEndShort = fmtShort(e, st.bn);
                        st.tithiFull = st.tithiName + " → " + st.tithiEndShort;
                        if (e > nowMs && e < st.nextRefreshMs) {
                            st.nextRefreshMs = e + 1500L;
                        }
                        break;
                    }
                }
            }

            // Conditional Sunrise / Sunset logic:
            //  - Between sunrise & sunset (daytime) -> show today's Sunset!
            //  - Before sunrise OR after sunset -> show next Sunrise!
            JSONArray solarArr = obj.optJSONArray("solar");
            if (solarArr != null && solarArr.length() > 0) {
                String todayKey = dateKeyBST(nowMs);
                JSONObject todaySol = null;
                JSONObject nextSol = null;
                for (int i = 0; i < solarArr.length(); i++) {
                    JSONObject s = solarArr.getJSONObject(i);
                    String k = s.optString("k", "");
                    if (k.equals(todayKey)) {
                        todaySol = s;
                        if (i + 1 < solarArr.length()) nextSol = solarArr.getJSONObject(i + 1);
                        break;
                    }
                }
                if (todaySol == null) todaySol = solarArr.getJSONObject(0);
                long sr = todaySol.optLong("sr", 0);
                long ss = todaySol.optLong("ss", 0);
                st.sunriseMs = sr;
                st.sunsetMs = ss;

                if (nowMs >= sr && nowMs < ss) {
                    st.isDaytime = true;
                    st.sunLabel = st.bn ? "সূর্যাস্ত" : "Sunset";
                    st.sunTime = fmt12(ss, st.bn);
                    st.sunShortTime = fmtShort(ss, st.bn);
                    st.sunFull = "🌇 " + st.sunLabel + " " + st.sunTime;
                } else {
                    st.isDaytime = false;
                    long targetSr = (nowMs < sr) ? sr : (nextSol != null ? nextSol.optLong("sr", sr) : sr);
                    st.sunLabel = st.bn ? "সূর্যোদয়" : "Sunrise";
                    st.sunTime = fmt12(targetSr, st.bn);
                    st.sunShortTime = fmtShort(targetSr, st.bn);
                    st.sunFull = "🌅 " + st.sunLabel + " " + st.sunTime;
                }
            }

            // Calendar dots (optional v2 payload field)
            JSONObject dotsObj = obj.optJSONObject("calDots");
            if (dotsObj != null) {
                JSONArray keys = dotsObj.names();
                if (keys != null) {
                    for (int i = 0; i < keys.length(); i++) {
                        String k = keys.optString(i);
                        int col = safeColor(dotsObj.optString(k, ""), 0);
                        if (col != 0) st.calDots.put(k, col);
                    }
                }
            }
        } catch (Exception ignored) {
            st.hasData = false;
        }
        return st;
    }

    private static String shortSegTitle(String full, String st, boolean clash, boolean bn) {
        if (full == null || full.isEmpty()) return bn ? "সাধারণ সময়" : "Neutral";
        int cut = full.indexOf("·");
        String base = cut > 0 ? full.substring(0, cut).trim() : full.trim();
        if (clash) {
            int xIdx = base.indexOf("×");
            if (xIdx > 0) base = base.substring(0, xIdx + 1).trim();
        }
        return base;
    }

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        State st = parseState(context);

        updateProvider(context, mgr, LalpanjikaWidgetProvider.class, st, 0);
        updateProvider(context, mgr, WidgetRibbonProvider.class, st, 1);
        updateProvider(context, mgr, WidgetCalendarProvider.class, st, 2);
        updateProvider(context, mgr, WidgetCompactProvider.class, st, 3);
        updateProvider(context, mgr, WidgetGanttProvider.class, st, 4);

        // Schedule next refresh ONLY if at least one widget is placed on home screen
        boolean anyActive =
                mgr.getAppWidgetIds(new ComponentName(context, LalpanjikaWidgetProvider.class)).length > 0 ||
                mgr.getAppWidgetIds(new ComponentName(context, WidgetRibbonProvider.class)).length > 0 ||
                mgr.getAppWidgetIds(new ComponentName(context, WidgetCalendarProvider.class)).length > 0 ||
                mgr.getAppWidgetIds(new ComponentName(context, WidgetCompactProvider.class)).length > 0 ||
                mgr.getAppWidgetIds(new ComponentName(context, WidgetGanttProvider.class)).length > 0;

        if (anyActive) {
            long now = System.currentTimeMillis();
            long target = Math.max(now + 60L * 1000L, Math.min(now + 5L * 60L * 1000L, st.nextRefreshMs));
            scheduleNextRefresh(context, target);
        } else {
            cancelNextRefresh(context);
        }
    }

    private static void updateProvider(Context ctx, AppWidgetManager mgr, Class<?> cls, State st, int kind) {
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, cls));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            RemoteViews rv;
            if (kind == 1) rv = WidgetRibbonProvider.buildViews(ctx, st);
            else if (kind == 2) rv = WidgetCalendarProvider.buildViews(ctx, st);
            else if (kind == 3) rv = WidgetCompactProvider.buildViews(ctx, st);
            else if (kind == 4) rv = WidgetGanttProvider.buildViews(ctx, st);
            else rv = LalpanjikaWidgetProvider.buildViews(ctx, st);
            mgr.updateAppWidget(id, rv);
        }
    }

    public static void bindOpenApp(Context context, RemoteViews views, int rootId) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(context, REQ_OPEN_APP, launch, flags);
        views.setOnClickPendingIntent(rootId, pi);
    }

    private static void scheduleNextRefresh(Context context, long triggerAtMs) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, LalpanjikaWidgetProvider.class);
            intent.setAction(ACTION_REFRESH);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(context, REQ_REFRESH, intent, flags);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC, triggerAtMs, pi);
            }
        } catch (Exception ignored) {}
    }

    public static void cancelNextRefresh(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, LalpanjikaWidgetProvider.class);
            intent.setAction(ACTION_REFRESH);
            int flags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(context, REQ_REFRESH, intent, flags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {}
    }

    // ==================== CANVAS DRAWING ====================

    private static BitmapShader makeClashShader(int badColor) {
        int s = 12;
        Bitmap tile = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(tile);
        c.drawColor(badColor);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(Color.parseColor("#10B981"));
        p.setStrokeWidth(3.2f);
        c.drawLine(-2, s + 2, s + 2, -2, p);
        c.drawLine(-s - 2, s + 2, 2, -2, p);
        c.drawLine(-2, 2 * s + 2, 2 * s + 2, -2, p);
        return new BitmapShader(tile, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT);
    }

    /** Crisp 12H Color-Arc Chronograph Watch Bitmap */
    public static Bitmap renderChronographDial(State st, int sizePx, boolean showCenterTime) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float scale = sizePx / 200f;
        float cx = 100f * scale, cy = 100f * scale;
        float R = 82f * scale;
        float strokeW = 14f * scale;

        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#94A3B8") : Color.parseColor("#64748B");
        int face = st.dark ? Color.parseColor("#0D111A") : Color.parseColor("#F8FAFC");
        int track = st.dark ? Color.parseColor("#1D2638") : Color.parseColor("#E2E8F0");
        int rim = st.dark ? Color.parseColor("#2C384E") : Color.parseColor("#CBD5E1");

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        // Dial face & bezel
        p.setStyle(Paint.Style.FILL);
        p.setColor(face);
        c.drawCircle(cx, cy, 95f * scale, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.6f * scale);
        p.setColor(rim);
        c.drawCircle(cx, cy, 95f * scale, p);

        // Base track ring
        p.setStrokeWidth(strokeW);
        p.setColor(track);
        c.drawCircle(cx, cy, R, p);

        // Determine 12H window (AM or PM matching current BST time)
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(st.nowMs);
        int h24 = cal.get(Calendar.HOUR_OF_DAY);
        int min = cal.get(Calendar.MINUTE);
        boolean isPM = h24 >= 12;

        Calendar base = (Calendar) cal.clone();
        base.set(Calendar.HOUR_OF_DAY, isPM ? 12 : 0);
        base.set(Calendar.MINUTE, 0);
        base.set(Calendar.SECOND, 0);
        base.set(Calendar.MILLISECOND, 0);
        long s0 = base.getTimeInMillis();
        long e0 = s0 + 12L * 3600L * 1000L;

        RectF oval = new RectF(cx - R, cy - R, cx + R, cy + R);
        Paint arcP = new Paint(Paint.ANTI_ALIAS_FLAG);
        arcP.setStyle(Paint.Style.STROKE);
        arcP.setStrokeWidth(strokeW);
        arcP.setStrokeCap(Paint.Cap.BUTT);

        int dividerCol = st.dark ? Color.parseColor("#F8FAFC") : Color.parseColor("#0F172A");
        for (Seg sg : st.segs) {
            if ("neutral".equals(sg.st)) continue;
            if (sg.e <= s0 || sg.s >= e0) continue;
            long a = Math.max(s0, sg.s);
            long b = Math.min(e0, sg.e);
            float rawStart = ((float) (a - s0) / (float) (e0 - s0)) * 360f;
            float rawSweep = ((float) (b - a) / (float) (e0 - s0)) * 360f;
            if (rawSweep < 0.9f) continue;
            float gap = Math.min(1.3f, rawSweep * 0.14f);
            float startDeg = rawStart + gap - 90f;
            float sweepDeg = Math.max(0.6f, rawSweep - 2f * gap);
            boolean isPast = (b <= st.nowMs);
            boolean isActive = (st.nowMs >= a && st.nowMs < b);

            arcP.setStrokeWidth(isActive ? strokeW + 2.6f * scale : strokeW);
            if (sg.clash) {
                arcP.setShader(makeClashShader(sg.color));
            } else {
                arcP.setShader(null);
                arcP.setColor(sg.color);
            }
            arcP.setAlpha(isPast ? 78 : (isActive ? 255 : 225));
            c.drawArc(oval, startDeg, sweepDeg, false, arcP);

            // 12H-A crisp radial divider at segment start
            if (a > s0 + 30000L) {
                float[] d1 = polar(cx, cy, R - strokeW / 2f - 1.5f * scale, rawStart);
                float[] d2 = polar(cx, cy, R + strokeW / 2f + 1.8f * scale, rawStart);
                p.setStyle(Paint.Style.STROKE);
                p.setColor(dividerCol);
                p.setStrokeWidth((isActive ? 1.8f : 1.0f) * scale);
                p.setAlpha(isPast ? 80 : 190);
                c.drawLine(d1[0], d1[1], d2[0], d2[1], p);
            }

            // Active outer bracket arc
            if (isActive) {
                float brR = R + strokeW / 2f + 4.2f * scale;
                RectF brOval = new RectF(cx - brR, cy - brR, cx + brR, cy + brR);
                Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
                bp.setStyle(Paint.Style.STROKE);
                bp.setStrokeWidth(2.1f * scale);
                bp.setStrokeCap(Paint.Cap.ROUND);
                bp.setColor(sg.color);
                c.drawArc(brOval, startDeg, sweepDeg, false, bp);
            }
        }
        arcP.setAlpha(255);
        p.setAlpha(255);

        // Sunrise / Sunset marker dots on outer edge
        if (st.sunriseMs >= s0 && st.sunriseMs < e0) {
            float deg = ((float) (st.sunriseMs - s0) / (float) (e0 - s0)) * 360f;
            float[] pt = polar(cx, cy, R + 9.5f * scale, deg);
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.parseColor("#FBBF24"));
            c.drawCircle(pt[0], pt[1], 3.5f * scale, p);
        }
        if (st.sunsetMs >= s0 && st.sunsetMs < e0) {
            float deg = ((float) (st.sunsetMs - s0) / (float) (e0 - s0)) * 360f;
            float[] pt = polar(cx, cy, R + 9.5f * scale, deg);
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.parseColor("#FB923C"));
            c.drawCircle(pt[0], pt[1], 3.5f * scale, p);
        }

        // Ticks
        p.setStyle(Paint.Style.STROKE);
        for (int i = 0; i < 12; i++) {
            boolean major = (i % 3 == 0);
            float deg = i * 30f;
            float[] p1 = polar(cx, cy, R - 10f * scale, deg);
            float[] p2 = polar(cx, cy, R - (major ? 17f : 13f) * scale, deg);
            p.setColor(major ? fg : mut);
            p.setAlpha(major ? 220 : 120);
            p.setStrokeWidth((major ? 2.1f : 1.1f) * scale);
            c.drawLine(p1[0], p1[1], p2[0], p2[1], p);
        }
        p.setAlpha(255);

        // Hour numerals 12, 3, 6, 9
        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        tp.setColor(mut);
        tp.setTextSize(10.5f * scale);
        String[] nums = {"12", "3", "6", "9"};
        float[] numDegs = {0f, 90f, 180f, 270f};
        for (int i = 0; i < 4; i++) {
            float[] pt = polar(cx, cy, R - 26f * scale, numDegs[i]);
            float ty = pt[1] - ((tp.descent() + tp.ascent()) / 2f);
            c.drawText(nums[i], pt[0], ty, tp);
        }

        // Center digital time inside dial
        if (showCenterTime) {
            int h12 = h24 % 12;
            if (h12 == 0) h12 = 12;
            String tTxt = String.format(Locale.US, "%02d:%02d", h12, min);
            if (st.bn) tTxt = toBnDigits(tTxt);
            tp.setColor(fg);
            tp.setTextSize(15.5f * scale);
            c.drawText(tTxt, cx, 130f * scale, tp);
            tp.setColor(st.accent);
            tp.setTextSize(9f * scale);
            c.drawText(isPM ? "PM" : "AM", cx, 142f * scale, tp);
        }

        // Hands
        float nowDeg = ((float) (st.nowMs - s0) / (float) (e0 - s0)) * 360f;
        float mDeg = (min / 60f) * 360f;
        float[] hp = polar(cx, cy, 34f * scale, nowDeg);
        float[] mp = polar(cx, cy, 50f * scale, mDeg);

        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(fg);
        p.setStrokeWidth(4.2f * scale);
        c.drawLine(cx, cy, hp[0], hp[1], p);
        p.setStrokeWidth(2.6f * scale);
        c.drawLine(cx, cy, mp[0], mp[1], p);

        // Active needle on color ring
        float[] n1 = polar(cx, cy, R - 8f * scale, nowDeg);
        float[] n2 = polar(cx, cy, R + 9f * scale, nowDeg);
        p.setColor(st.dark ? Color.WHITE : Color.parseColor("#0F172A"));
        p.setStrokeWidth(2.8f * scale);
        c.drawLine(n1[0], n1[1], n2[0], n2[1], p);

        // Center hub
        p.setStyle(Paint.Style.FILL);
        p.setColor(st.accent);
        c.drawCircle(cx, cy, 4.6f * scale, p);
        p.setColor(face);
        c.drawCircle(cx, cy, 1.9f * scale, p);

        return bmp;
    }

    /** Crisp Circular Countdown Donut (for 4x1 Slim Glass Ribbon) */
    public static Bitmap renderDonutRing(State st, int sizePx) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float scale = sizePx / 92f;
        float cx = 46f * scale, cy = 46f * scale, r = 37f * scale;

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(8.5f * scale);
        p.setColor(st.dark ? Color.parseColor("#202A3D") : Color.parseColor("#E2E8F0"));
        c.drawCircle(cx, cy, r, p);

        p.setColor(st.accent);
        p.setStrokeCap(Paint.Cap.ROUND);
        RectF oval = new RectF(cx - r, cy - r, cx + r, cy + r);
        c.drawArc(oval, -90f, Math.max(4f, 360f * st.prog), false, p);

        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        tp.setColor(st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A"));
        tp.setTextSize(17f * scale);
        String remTxt = fmtDurCompact(st.remMs, st.bn);
        float ty = cy - ((tp.descent() + tp.ascent()) / 2f);
        c.drawText(remTxt, cx, ty, tp);
        return bmp;
    }

    /** Slim Rolling Timeline Bar (-90 min | NOW | +270 min) */
    public static Bitmap renderSlimTimeline(State st, int widthPx, int heightPx) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        long s0 = st.nowMs - 90L * 60L * 1000L;
        long e0 = st.nowMs + 270L * 60L * 1000L;
        float barTop = heightPx * 0.16f;
        float barBot = heightPx * 0.84f;
        float rad = (barBot - barTop) * 0.45f;

        Path clip = new Path();
        clip.addRoundRect(new RectF(0, barTop, widthPx, barBot), rad, rad, Path.Direction.CW);
        c.save();
        c.clipPath(clip);

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(st.dark ? Color.parseColor("#263145") : Color.parseColor("#CBD5E1"));
        c.drawRect(0, barTop, widthPx, barBot, p);

        for (Seg sg : st.segs) {
            if (sg.e <= s0 || sg.s >= e0) continue;
            long a = Math.max(s0, sg.s);
            long b = Math.min(e0, sg.e);
            float x1 = ((float) (a - s0) / (float) (e0 - s0)) * widthPx;
            float x2 = ((float) (b - s0) / (float) (e0 - s0)) * widthPx;
            if (sg.clash) {
                p.setShader(makeClashShader(sg.color));
            } else {
                p.setShader(null);
                p.setColor("neutral".equals(sg.st) ? (st.dark ? Color.parseColor("#263145") : Color.parseColor("#CBD5E1")) : sg.color);
            }
            c.drawRect(x1, barTop, x2, barBot, p);
        }
        p.setShader(null);
        c.restore();

        // Current-time needle
        float nx = ((float) (st.nowMs - s0) / (float) (e0 - s0)) * widthPx;
        p.setColor(st.dark ? Color.WHITE : Color.parseColor("#0F172A"));
        p.setStrokeWidth(Math.max(3f, heightPx * 0.22f));
        p.setStrokeCap(Paint.Cap.ROUND);
        c.drawLine(nx, 1f, nx, heightPx - 1f, p);
        return bmp;
    }

    /** 12H-C (4x4 Widget): Zoomed 6-Hour Gantt Time Ruler (-2h | NOW | +4h) */
    public static Bitmap renderZoomGanttRuler(State st, int widthPx, int heightPx) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float s = widthPx / 820f;

        long winStart = st.nowMs - 2L * 3600L * 1000L;
        long winEnd = st.nowMs + 4L * 3600L * 1000L;
        float span = (float) (winEnd - winStart);

        float padX = 14f * s;
        float w = widthPx - 2f * padX;
        float barTop = heightPx * 0.28f;
        float barBot = heightPx * 0.72f;
        float barH = barBot - barTop;

        int trackCol = st.dark ? Color.parseColor("#1B2435") : Color.parseColor("#E2E8F0");
        int brdCol = st.dark ? Color.parseColor("#2B374D") : Color.parseColor("#CBD5E1");
        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#94A3B8") : Color.parseColor("#475569");
        int dim = st.dark ? Color.parseColor("#64748B") : Color.parseColor("#64748B");

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        // Track background
        RectF trackRect = new RectF(padX, barTop, padX + w, barBot);
        p.setStyle(Paint.Style.FILL);
        p.setColor(trackCol);
        c.drawRoundRect(trackRect, 14f * s, 14f * s, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.8f * s);
        p.setColor(brdCol);
        c.drawRoundRect(trackRect, 14f * s, 14f * s, p);

        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));

        Paint mp = new Paint(Paint.ANTI_ALIAS_FLAG);
        mp.setTextAlign(Paint.Align.CENTER);
        mp.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));

        // Segments inside the 6-hour zoom window
        for (Seg sg : st.segs) {
            if (sg.e <= winStart || sg.s >= winEnd) continue;
            long a = Math.max(winStart, sg.s);
            long b = Math.min(winEnd, sg.e);
            float x1 = padX + ((float) (a - winStart) / span) * w;
            float x2 = padX + ((float) (b - winStart) / span) * w;
            float segW = x2 - x1;
            if (segW < 3f * s) continue;

            boolean isPast = (b <= st.nowMs);
            boolean isNeutral = "neutral".equals(sg.st);
            p.setStyle(Paint.Style.FILL);
            if (sg.clash) {
                p.setShader(makeClashShader(sg.color));
            } else {
                p.setShader(null);
                p.setColor(isNeutral ? (st.dark ? Color.parseColor("#334155") : Color.parseColor("#CBD5E1")) : sg.color);
            }
            p.setAlpha(isPast ? 95 : (isNeutral ? 130 : 242));
            c.drawRoundRect(new RectF(x1 + 2f * s, barTop + 3f * s, Math.max(x1 + 4f * s, x2 - 2f * s), barBot - 3f * s), 9f * s, 9f * s, p);
            p.setShader(null);
            p.setAlpha(255);

            // Label & range inside wide enough blocks
            if (segW > 95f * s) {
                String nm = sg.shortTitle;
                if (nm.length() > 9) nm = nm.substring(0, 9);
                tp.setTextSize(17.5f * s);
                tp.setColor(isNeutral && !st.dark ? Color.parseColor("#0F172A") : Color.WHITE);
                c.drawText(nm, (x1 + x2) / 2f, barTop + barH * 0.44f, tp);

                mp.setTextSize(13.5f * s);
                mp.setColor(isNeutral && !st.dark ? Color.parseColor("#334155") : Color.argb(230, 255, 255, 255));
                c.drawText(fmtShort(sg.s, st.bn) + "–" + fmtShort(sg.e, st.bn), (x1 + x2) / 2f, barTop + barH * 0.77f, mp);
            }

            // Boundary dashed divider + start-time pin label underneath
            if (sg.s > winStart + 5L * 60L * 1000L && sg.s < winEnd - 5L * 60L * 1000L) {
                p.setStyle(Paint.Style.STROKE);
                p.setColor(fg);
                p.setAlpha(155);
                p.setStrokeWidth(1.6f * s);
                c.drawLine(x1, barTop - 8f * s, x1, barBot + 10f * s, p);
                p.setAlpha(255);
                mp.setTextSize(15f * s);
                mp.setColor(mut);
                c.drawText(fmtShort(sg.s, st.bn), Math.max(padX + 26f * s, Math.min(padX + w - 26f * s, x1)), barBot + 31f * s, mp);
            }
        }

        // Hourly ticks along top
        long firstHr = ((winStart / 3600000L) + 1L) * 3600000L;
        for (long t = firstHr; t <= winEnd; t += 3600000L) {
            float tx = padX + ((float) (t - winStart) / span) * w;
            if (tx < padX + 20f * s || tx > padX + w - 20f * s) continue;
            p.setStyle(Paint.Style.STROKE);
            p.setColor(dim);
            p.setStrokeWidth(1.4f * s);
            c.drawLine(tx, barTop - 8f * s, tx, barTop - 1f * s, p);
            Calendar hc = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
            hc.setTimeInMillis(t);
            int h24 = hc.get(Calendar.HOUR_OF_DAY);
            int h12 = h24 % 12 == 0 ? 12 : h24 % 12;
            String lbl = (st.bn ? toBnDigits(String.valueOf(h12)) : String.valueOf(h12)) + (h24 >= 12 ? "P" : "A");
            mp.setTextSize(14.5f * s);
            mp.setColor(dim);
            c.drawText(lbl, tx, barTop - 14f * s, mp);
        }

        // Vertical NOW playhead + pill badge
        float nx = padX + ((float) (st.nowMs - winStart) / span) * w;
        p.setStyle(Paint.Style.STROKE);
        p.setColor(st.dark ? Color.WHITE : Color.parseColor("#0F172A"));
        p.setStrokeWidth(4.5f * s);
        c.drawLine(nx, barTop - 14f * s, nx, barBot + 12f * s, p);

        p.setStyle(Paint.Style.FILL);
        p.setColor(st.accent);
        RectF pill = new RectF(nx - 34f * s, barTop - 38f * s, nx + 34f * s, barTop - 11f * s);
        c.drawRoundRect(pill, 9f * s, 9f * s, p);
        tp.setTextSize(15f * s);
        tp.setColor(Color.WHITE);
        c.drawText(st.bn ? "এখন" : "NOW", nx, barTop - 19f * s, tp);

        return bmp;
    }

    /** 12H-C (4x4 Widget): Full 24H Day Context Mini-Bar with 6H Zoom Frame */
    public static Bitmap render24hContextBar(State st, int widthPx, int heightPx) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float s = widthPx / 820f;
        float padX = 14f * s;
        float w = widthPx - 2f * padX;
        float barTop = 6f * s;
        float barBot = heightPx * 0.56f;

        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(st.nowMs);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long d0 = cal.getTimeInMillis();
        long d1 = d0 + 86400000L;

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(st.dark ? Color.parseColor("#1B2435") : Color.parseColor("#E2E8F0"));
        c.drawRoundRect(new RectF(padX, barTop, padX + w, barBot), 8f * s, 8f * s, p);

        for (Seg sg : st.segs) {
            if (sg.e <= d0 || sg.s >= d1) continue;
            long a = Math.max(d0, sg.s);
            long b = Math.min(d1, sg.e);
            float x1 = padX + ((float) (a - d0) / 86400000f) * w;
            float x2 = padX + ((float) (b - d0) / 86400000f) * w;
            if (sg.clash) p.setShader(makeClashShader(sg.color));
            else {
                p.setShader(null);
                boolean isN = "neutral".equals(sg.st);
                p.setColor(isN ? (st.dark ? Color.parseColor("#334155") : Color.parseColor("#CBD5E1")) : sg.color);
                p.setAlpha(isN ? 110 : 225);
            }
            c.drawRect(x1, barTop + 2f * s, Math.max(x1 + 2f * s, x2), barBot - 2f * s, p);
        }
        p.setShader(null);
        p.setAlpha(255);

        // Zoom bracket [-2h, +4h]
        float zx1 = padX + Math.max(0f, ((float) (st.nowMs - 2L * 3600000L - d0) / 86400000f)) * w;
        float zx2 = padX + Math.min(1f, ((float) (st.nowMs + 4L * 3600000L - d0) / 86400000f)) * w;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(3f * s);
        p.setColor(st.dark ? Color.WHITE : Color.parseColor("#0F172A"));
        c.drawRoundRect(new RectF(zx1, barTop - 2f * s, Math.max(zx1 + 12f * s, zx2), barBot + 2f * s), 6f * s, 6f * s, p);

        // Axis labels
        Paint mp = new Paint(Paint.ANTI_ALIAS_FLAG);
        mp.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        mp.setTextSize(14f * s);
        mp.setColor(st.dark ? Color.parseColor("#64748B") : Color.parseColor("#64748B"));
        String[] lbs = {"12AM", "6AM", "12PM", "6PM", "12AM"};
        for (int i = 0; i < 5; i++) {
            float lx = padX + (i / 4f) * w;
            mp.setTextAlign(i == 0 ? Paint.Align.LEFT : (i == 4 ? Paint.Align.RIGHT : Paint.Align.CENTER));
            c.drawText(lbs[i], lx, heightPx - 4f * s, mp);
        }
        return bmp;
    }

    /** Compact Crisp English Monthly Calendar Bitmap (dynamic for ANY month/year!) */
    public static Bitmap renderCalendarBitmap(State st, int widthPx, int heightPx) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        float s = widthPx / 260f;

        int bg = st.dark ? Color.parseColor("#191F2B") : Color.parseColor("#F1F5F9");
        int brd = st.dark ? Color.parseColor("#283244") : Color.parseColor("#CBD5E1");
        int fg = st.dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#0F172A");
        int mut = st.dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#64748B");
        int wkndCol = st.dark ? Color.parseColor("#FCA5A5") : Color.parseColor("#DC2626");
        int todayBg = Color.parseColor("#D6242C");

        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        RectF card = new RectF(1f, 1f, widthPx - 1f, heightPx - 1f);
        p.setStyle(Paint.Style.FILL);
        p.setColor(bg);
        c.drawRoundRect(card, 18f * s, 18f * s, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.5f * s);
        p.setColor(brd);
        c.drawRoundRect(card, 18f * s, 18f * s, p);

        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(st.nowMs);
        int year = cal.get(Calendar.YEAR);
        int month = cal.get(Calendar.MONTH); // 0-based
        int today = cal.get(Calendar.DAY_OF_MONTH);
        int todayDow = cal.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun

        // Header: "JAN 2027"  |  "FRI · ১৭ পৌষ"
        Paint tp = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        tp.setTextSize(14.5f * s);
        tp.setTextAlign(Paint.Align.LEFT);
        tp.setColor(fg);
        float padX = 13f * s;
        float hdrY = 23f * s;
        c.drawText(MONTHS_SHORT[month] + " " + year, padX, hdrY, tp);

        tp.setTextAlign(Paint.Align.RIGHT);
        tp.setTextSize(11.5f * s);
        tp.setColor(Color.parseColor("#10B981"));
        String rightTag = DOW_EN[todayDow] + (st.bdDate.isEmpty() ? "" : " · " + st.bdDate);
        c.drawText(rightTag, widthPx - padX, hdrY, tp);

        // Day-of-week row
        float gridLeft = padX;
        float gridW = widthPx - 2 * padX;
        float colW = gridW / 7f;
        float dowY = 44f * s;
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        tp.setTextSize(10.5f * s);
        for (int i = 0; i < 7; i++) {
            tp.setColor((i == 0 || i == 6) ? Color.parseColor("#F87171") : mut);
            c.drawText(DOW_SINGLE[i], gridLeft + colW * (i + 0.5f), dowY, tp);
        }

        // Compute leading days & days in month
        Calendar first = (Calendar) cal.clone();
        first.set(Calendar.DAY_OF_MONTH, 1);
        int leadCount = first.get(Calendar.DAY_OF_WEEK) - 1; // 0=Sun..6=Sat
        int daysInMonth = first.getActualMaximum(Calendar.DAY_OF_MONTH);
        int totalCells = leadCount + daysInMonth;
        int rows = (int) Math.ceil(totalCells / 7.0);

        float gridTop = 51f * s;
        float gridH = heightPx - gridTop - 9f * s;
        float rowH = gridH / Math.max(5, rows);

        Calendar prev = (Calendar) first.clone();
        prev.add(Calendar.DAY_OF_MONTH, -leadCount);

        p.setStyle(Paint.Style.FILL);
        tp.setTextSize(12f * s);

        for (int idx = 0; idx < rows * 7; idx++) {
            int r = idx / 7;
            int col = idx % 7;
            float cellCx = gridLeft + colW * (col + 0.5f);
            float cellCy = gridTop + rowH * (r + 0.5f);

            int dayNum;
            boolean inMonth;
            String dateKey = "";
            if (idx < leadCount) {
                dayNum = prev.get(Calendar.DAY_OF_MONTH) + idx;
                inMonth = false;
            } else if (idx >= leadCount + daysInMonth) {
                dayNum = (idx - (leadCount + daysInMonth)) + 1;
                inMonth = false;
            } else {
                dayNum = (idx - leadCount) + 1;
                inMonth = true;
                dateKey = String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, dayNum);
            }

            boolean isToday = inMonth && (dayNum == today);
            if (isToday) {
                float rad = Math.min(colW, rowH) * 0.44f;
                p.setColor(todayBg);
                c.drawRoundRect(new RectF(cellCx - rad, cellCy - rad, cellCx + rad, cellCy + rad), 7f * s, 7f * s, p);
                tp.setColor(Color.WHITE);
                tp.setAlpha(255);
            } else if (!inMonth) {
                tp.setColor(mut);
                tp.setAlpha(75);
            } else {
                tp.setColor((col == 0 || col == 6) ? wkndCol : fg);
                tp.setAlpha(255);
            }

            float ty = cellCy - ((tp.descent() + tp.ascent()) / 2f);
            c.drawText(String.valueOf(dayNum), cellCx, ty, tp);

            // Lunar event dot (Ekadashi / Amavasya / Purnima)
            if (inMonth && !isToday && st.calDots.containsKey(dateKey)) {
                Integer dc = st.calDots.get(dateKey);
                if (dc != null) {
                    p.setColor(dc);
                    c.drawCircle(cellCx, cellCy + rowH * 0.34f, 2.2f * s, p);
                }
            }
        }
        return bmp;
    }

    // ==================== HELPERS ====================

    private static float[] polar(float cx, float cy, float r, float deg) {
        double rad = Math.toRadians(deg - 90.0);
        return new float[]{(float) (cx + r * Math.cos(rad)), (float) (cy + r * Math.sin(rad))};
    }

    public static int safeColor(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    public static String dateKeyBST(long ms) {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(ms);
        return String.format(Locale.US, "%04d-%02d-%02d",
                cal.get(Calendar.YEAR),
                cal.get(Calendar.MONTH) + 1,
                cal.get(Calendar.DAY_OF_MONTH));
    }

    public static String fmt12(long ms, boolean bn) {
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

    public static String fmtShort(long ms, boolean bn) {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("GMT+06:00"));
        cal.setTimeInMillis(ms);
        int h24 = cal.get(Calendar.HOUR_OF_DAY);
        int min = cal.get(Calendar.MINUTE);
        int h12 = h24 % 12;
        if (h12 == 0) h12 = 12;
        String base = String.format(Locale.US, "%02d:%02d", h12, min);
        return bn ? toBnDigits(base) : base;
    }

    public static String fmtDur(long ms, boolean bn) {
        long totalMin = Math.max(0, Math.round(ms / 60000.0));
        long h = totalMin / 60;
        long m = totalMin % 60;
        if (bn) {
            if (h > 0) return m > 0 ? toBnDigits(h + "") + "ঘ " + toBnDigits(m + "") + "মি" : toBnDigits(h + "") + "ঘ";
            return toBnDigits(m + "") + " মি";
        }
        if (h > 0) return m > 0 ? h + "h " + m + "m" : h + "h";
        return m + "m";
    }

    public static String fmtDurCompact(long ms, boolean bn) {
        long totalMin = Math.max(0, Math.round(ms / 60000.0));
        long h = totalMin / 60;
        long m = totalMin % 60;
        if (bn) {
            return h > 0 ? toBnDigits(h + "ঘ" + (m > 0 ? m : "")) : toBnDigits(m + "মি");
        }
        return h > 0 ? h + "h" + (m > 0 ? m : "") : m + "m";
    }

    public static String toBnDigits(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= '0' && c <= '9') sb.append(BN_DIGITS[c - '0']);
            else sb.append(c);
        }
        return sb.toString();
    }
}
