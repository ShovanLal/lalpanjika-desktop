# লালপঞ্জিকা (Lalpanjika) — Android APK ডাউনলোড, ব্যবহার ও বিল্ড গাইড

## সরাসরি APK ডাউনলোড (স্থায়ী লিংক — মেয়াদোত্তীর্ণ হবে না)

**[👉 `Lalpanjika-Android-v1.1.0.apk` সরাসরি ডাউনলোড করুন](https://github.com/ShovanLal/lalpanjika-desktop/releases/latest/download/Lalpanjika-Android-v1.1.0.apk)**

অথবা সব ভার্সনের জন্য **[GitHub Releases পেজ](https://github.com/ShovanLal/lalpanjika-desktop/releases/latest)** দেখুন (Windows `.exe`-এর পাশেই Android `.apk` রাখা আছে)।

## যা যা এই Android ভার্সনে আছে

- **১০০% অফলাইন (কোনো `INTERNET` পারমিশন নেই):** ২০২৭ পূর্ণবর্ষের সব ডেটা, সূর্যসিদ্ধান্ত হিসাব, তিথি ও ব্রহ্ম মুহূর্ত সরাসরি APK-এর ভেতরেই বান্ডল করা।
- **হালকা ওয়েব বান্ডল:** মাত্র ~1.5 MB uncompressed (`electron/`, `dist/`, raw `data/` JSON বাদ দেওয়া হয়েছে)।
- **ব্যাকগ্রাউন্ড অ্যালার্ম (অ্যাপ বন্ধ থাকলেও বাজবে):** `@capacitor/local-notifications` দিয়ে ১৪ দিনের exact alarm রোলিং কিউ + কাস্টম দৈনিক অ্যালার্ম (`repeats: true`), এবং বান্ডল করা অফলাইন সাউন্ড (`alarm_bell.wav`, `alarm_soft.wav`, `alarm_alert.wav`)।
- **হোম-স্ক্রিন উইজেট (`LalpanjikaWidgetProvider`):** ফোনের হোম স্ক্রিনে লং-প্রেস → Widgets → **লালপঞ্জিকা**। লাইভ ঘড়ি (`TextClock`), বর্তমান যোগ, সময়সীমা, তিথি, ব্রহ্ম মুহূর্ত এবং অ্যাপের সাথে Dark/Paper থিম সিঙ্ক!
- **নেটিভ GPS লোকেশন:** `@capacitor/geolocation` দিয়ে অফলাইনেই ফোনের GPS চিপ থেকে অবস্থান ডিটেক্ট।
- **শেয়ার ও ব্যাকআপ:** JSON ব্যাকআপ, PNG শেয়ার কার্ড ও `.ics` ক্যালেন্ডার ফাইল `@capacitor/filesystem` + `@capacitor/share` দিয়ে সরাসরি ফোনে সেভ/শেয়ার।
- **মোবাইল UI ও Safe-Area:** নচ/স্ট্যাটাস বার/নেভিগেশন বার সিঙ্ক, `@capacitor/status-bar`, ৪-ট্যাব ডায়াল, বটম-শিট মডাল ও টাচ স্ক্রল।
- **PiP:** অ্যান্ড্রয়েড WebView-তে `Floating Mini (Windows)` / `Document PiP` লুকিয়ে শুধু কাজ করা `In-Page Mini Clock` চালু রাখা হয়েছে।

## অ্যালার্ম ঠিকমতো বাজানোর জন্য ফোনে ২টি সেটিংস চেক করুন

1. অ্যাপ খুলে **⏰ অ্যালার্ম → চালু করুন** চাপুন (`Notification` ও `Alarms & reminders` অনুমতি দিন)।
2. Xiaomi / Realme / Vivo / Samsung ফোনে **App Info → Battery → Unrestricted** দিলে সিস্টেম অ্যাপের অ্যালার্ম বন্ধ করবে না।

## ডেভেলপারদের জন্য অটো বিল্ড ও লোকাল কমান্ড

- প্রতিবার `main` ব্রাঞ্চে পুশ করলে (বা `v*` ট্যাগ দিলে) [`.github/workflows/android-apk.yml`](../.github/workflows/android-apk.yml) অটোমেটিক নতুন APK বিল্ড করে স্থায়ী **GitHub Release**-এ আপলোড করে দেয়।
- লোকালে ওয়েব বান্ডল, WAV সাউন্ড ও Capacitor সিঙ্ক করতে:

```powershell
npm.cmd run android:sync
```
