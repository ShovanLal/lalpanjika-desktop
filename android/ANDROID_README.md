# লালপঞ্জিকা (Lalpanjika) — Android APK বিল্ড ও ব্যবহার গাইড

পিসিতে কোনো Android Studio বা Java ইনস্টল না করেই **GitHub Actions** দিয়ে সরাসরি ইনস্টলযোগ্য `.apk` বিল্ড করার সম্পূর্ণ সেটআপ।

## কীভাবে নতুন APK ডাউনলোড করবেন

1. এই পরিবর্তনগুলো GitHub রিপোজিটরিতে পুশ করুন:
   ```powershell
   git add .
   git commit -m "Add Android APK setup (Capacitor, exact alarms, home widget, GitHub Actions)"
   git push origin main
   ```
2. GitHub-এ আপনার রিপোজিটরির **Actions** ট্যাবে যান।
3. **`Build Android APK`** ওয়ার্কফ্লোটি শেষ হলে সেটিতে ক্লিক করে নিচে **Artifacts → `Lalpanjika-Android-APK`** থেকে `.apk` ডাউনলোড করুন (ZIP খুলে ফোনে ইনস্টল করুন)।
   - যেকোনো সময় ম্যানুয়ালি বিল্ড করতে **Actions → Build Android APK → Run workflow** চাপুন।
   - `v1.2.0`-এর মতো ট্যাগ পুশ করলে `.apk` ফাইলটি সরাসরি **Releases** পেজেও যুক্ত হয়ে যাবে।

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
2. Xiaomi / Realme / Vivo / Samsung ফোনে **Battery → Unrestricted (No restrictions)** দিলে সিস্টেম অ্যাপের অ্যালার্ম বন্ধ করবে না।

## লোকাল ডেভেলপার কমান্ড

```powershell
# ওয়েব ফাইল কপি + WAV সাউন্ড জেনারেট + Capacitor Android সিঙ্ক
npm.cmd run android:sync
```
