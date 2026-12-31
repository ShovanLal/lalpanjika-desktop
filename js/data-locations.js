/*************************************************************************
 * BANGLADESH REGIONS (4 Selected Locations Only)
 * Coordinates verified against ponjika.com & bangladatetoday.com
 *************************************************************************/
window.PANJIKA_LOCATIONS = {
  dhaka: {
    id: 'dhaka',
    nameBn: 'ঢাকা',
    nameEn: 'Dhaka',
    lat: 23.8103,
    lon: 90.4125,
    tzHours: 6,
    noteBn: 'কেন্দ্রীয় সময় (প্রধান রেফারেন্স)',
    noteEn: 'Central Bangladesh (Primary reference)'
  },
  chattogram: {
    id: 'chattogram',
    nameBn: 'চট্টগ্রাম',
    nameEn: 'Chattogram',
    lat: 22.3569,
    lon: 91.7832,
    tzHours: 6,
    noteBn: 'পূর্ব-দক্ষিণ অঞ্চল (সূর্যোদয় ~৮ মি. আগে)',
    noteEn: 'South-East (sunrise ~8 min earlier)'
  },
  brahmanbaria: {
    id: 'brahmanbaria',
    nameBn: 'ব্রাহ্মণবাড়িয়া',
    nameEn: 'Brahmanbaria',
    lat: 23.9571,
    lon: 91.1119,
    tzHours: 6,
    noteBn: 'পূর্বাঞ্চল (সূর্যোদয় ~৩ মি. আগে)',
    noteEn: 'Eastern region (sunrise ~3 min earlier)'
  },
  tangail: {
    id: 'tangail',
    nameBn: 'টাঙ্গাইল',
    nameEn: 'Tangail',
    lat: 24.2513,
    lon: 89.9167,
    tzHours: 6,
    noteBn: 'উত্তর-মধ্য অঞ্চল (সূর্যোদয় ~৩ মি. পরে)',
    noteEn: 'North-Central (sunrise ~3 min later)'
  }
};

window.PANJIKA_LOCATION_ORDER = ['dhaka', 'chattogram', 'brahmanbaria', 'tangail'];

// Offline lookup table for nearest city naming after GPS / auto-detection
window.BANGLADESH_CITIES = [
  { nameBn: 'ঢাকা', nameEn: 'Dhaka', lat: 23.8103, lon: 90.4125 },
  { nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', lat: 22.3569, lon: 91.7832 },
  { nameBn: 'ব্রাহ্মণবাড়িয়া', nameEn: 'Brahmanbaria', lat: 23.9571, lon: 91.1119 },
  { nameBn: 'টাঙ্গাইল', nameEn: 'Tangail', lat: 24.2513, lon: 89.9167 },
  { nameBn: 'সিলেট', nameEn: 'Sylhet', lat: 24.8949, lon: 91.8687 },
  { nameBn: 'রাজশাহী', nameEn: 'Rajshahi', lat: 24.3745, lon: 88.6042 },
  { nameBn: 'খুলনা', nameEn: 'Khulna', lat: 22.8456, lon: 89.5403 },
  { nameBn: 'রংপুর', nameEn: 'Rangpur', lat: 25.7439, lon: 89.2752 },
  { nameBn: 'বরিশাল', nameEn: 'Barishal', lat: 22.7010, lon: 90.3535 },
  { nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', lat: 24.7471, lon: 90.4203 },
  { nameBn: 'কুমিল্লা', nameEn: 'Cumilla', lat: 23.4607, lon: 91.1809 },
  { nameBn: 'কক্সবাজার', nameEn: 'Cox\'s Bazar', lat: 21.4272, lon: 92.0058 },
  { nameBn: 'বগুড়া', nameEn: 'Bogura', lat: 24.8465, lon: 89.3773 },
  { nameBn: 'যশোর', nameEn: 'Jashore', lat: 23.1664, lon: 89.2081 },
  { nameBn: 'গাজীপুর', nameEn: 'Gazipur', lat: 23.9999, lon: 90.4203 },
  { nameBn: 'নারায়ণগঞ্জ', nameEn: 'Narayanganj', lat: 23.6238, lon: 90.5000 },
  { nameBn: 'নোয়াখালী', nameEn: 'Noakhali', lat: 22.8696, lon: 91.0994 },
  { nameBn: 'ফেনী', nameEn: 'Feni', lat: 23.0159, lon: 91.3976 },
  { nameBn: 'দিনাজপুর', nameEn: 'Dinajpur', lat: 25.6217, lon: 88.6355 },
  { nameBn: 'পাবনা', nameEn: 'Pabna', lat: 24.0064, lon: 89.2372 },
  { nameBn: 'কুষ্টিয়া', nameEn: 'Kushtia', lat: 23.9013, lon: 89.1205 },
  { nameBn: 'ফরিদপুর', nameEn: 'Faridpur', lat: 23.6071, lon: 89.8429 },
  { nameBn: 'কলকাতা', nameEn: 'Kolkata', lat: 22.5726, lon: 88.3639 }
];
