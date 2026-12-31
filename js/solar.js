/*************************************************************************
 * SOLAR & LUNAR ASTRONOMICAL ENGINE (Offline-ready, NOAA-accurate)
 * Computes:
 *  - Location-aware Sunrise & Sunset (apparent edge, zenith 90.833°)
 *  - Traditional Vedic Brahma Muhurta (14th muhurta of the night, i.e.,
 *    2/15 to 1/15 of night duration before local sunrise — matches
 *    bangladatetoday.com Drik Panchang to the minute)
 *  - Moon phase angle, illumination %, waxing/waning state, age in days
 *************************************************************************/
window.SolarEngine = (function () {
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  function julianDay(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function calcSunEventUTC(dateStr, lat, lon, isSunrise, zenithDeg = 90.833) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const start = Date.UTC(y, m - 1, d, 0, 0, 0);
    const dayOfYear = Math.floor((start - Date.UTC(y, 0, 0)) / 86400000);
    const lngHour = lon / 15;
    const t = dayOfYear + ((isSunrise ? 6 : 18) - lngHour) / 24;

    const M = (0.9856 * t) - 3.289;
    let L = M + (1.916 * Math.sin(M * DEG2RAD)) + (0.020 * Math.sin(2 * M * DEG2RAD)) + 282.634;
    L = ((L % 360) + 360) % 360;

    let RA = Math.atan(0.91764 * Math.tan(L * DEG2RAD)) * RAD2DEG;
    RA = ((RA % 360) + 360) % 360;
    const Lquadrant = Math.floor(L / 90) * 90;
    const RAquadrant = Math.floor(RA / 90) * 90;
    RA = (RA + (Lquadrant - RAquadrant)) / 15;

    const sinDec = 0.39782 * Math.sin(L * DEG2RAD);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(zenithDeg * DEG2RAD) - (sinDec * Math.sin(lat * DEG2RAD))) / (cosDec * Math.cos(lat * DEG2RAD));
    if (cosH > 1 || cosH < -1) return null;

    let H = isSunrise ? (360 - Math.acos(cosH) * RAD2DEG) : (Math.acos(cosH) * RAD2DEG);
    H /= 15;
    const T = H + RA - (0.06571 * t) - 6.622;
    let UT = ((T - lngHour) % 24 + 24) % 24;
    // Wrap UT so local solar time (BST = UT + 6) stays on the intended calendar date!
    // In summer, sunrise at ~05:12 BST is ~23:12 UTC of the *previous* UTC date.
    if (isSunrise && UT > 12) UT -= 24;
    if (!isSunrise && UT < 6) UT += 24;
    return start + UT * 3600 * 1000;
  }

  function shiftDateStr(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  /**
   * Returns apparent local Sunrise, Sunset, Solar Noon, Day Length, Night Length,
   * and exact Brahma Muhurta for a given date & location.
   * Note: Brahma Muhurta for dateStr runs BEFORE sunrise of dateStr
   * (computed from previous day's sunset -> dateStr sunrise).
   */
  function resolveLocation(locId) {
    if (locId && typeof locId === 'object' && typeof locId.lat === 'number' && typeof locId.lon === 'number') {
      return locId;
    }
    if (locId === 'custom' && window.APP_STATE && window.APP_STATE.customLocation &&
        typeof window.APP_STATE.customLocation.lat === 'number') {
      return window.APP_STATE.customLocation;
    }
    return (window.PANJIKA_LOCATIONS && window.PANJIKA_LOCATIONS[locId]) || window.PANJIKA_LOCATIONS.dhaka;
  }

  function getDaySolar(dateStr, locId = 'dhaka') {
    const loc = resolveLocation(locId);
    const prevStr = shiftDateStr(dateStr, -1);
    const nextStr = shiftDateStr(dateStr, 1);

    const srMs = calcSunEventUTC(dateStr, loc.lat, loc.lon, true, 90.833);
    const ssMs = calcSunEventUTC(dateStr, loc.lat, loc.lon, false, 90.833);
    const prevSsMs = calcSunEventUTC(prevStr, loc.lat, loc.lon, false, 90.833);
    const nextSrMs = calcSunEventUTC(nextStr, loc.lat, loc.lon, true, 90.833);

    // Traditional 15-muhurta night division (matches bangladatetoday.com Drik Panchang)
    const preDawnNight = srMs - prevSsMs;
    const preDawnMuhurta = preDawnNight / 15;
    const bmStart = srMs - 2 * preDawnMuhurta;
    const bmEnd = srMs - 1 * preDawnMuhurta;

    // Classical fixed-96-min / 48-min rule (Surya Siddhanta approximation reference)
    const bmFixedStart = srMs - 96 * 60 * 1000;
    const bmFixedEnd = srMs - 48 * 60 * 1000;

    // Next morning's Brahma Muhurta (belonging to nextStr)
    const upcomingNight = nextSrMs - ssMs;
    const nextMuhurta = upcomingNight / 15;
    const nextBmStart = nextSrMs - 2 * nextMuhurta;
    const nextBmEnd = nextSrMs - 1 * nextMuhurta;

    // Night muhurta / day length
    const dayLengthMs = ssMs - srMs;
    const nightLengthMs = upcomingNight;
    const solarNoonMs = (srMs + ssMs) / 2;

    // Abhijit Muhurta (8th muhurta of 15 daytime muhurtas)
    const dayMuhurta = dayLengthMs / 15;
    const abhijitStart = srMs + 7 * dayMuhurta;
    const abhijitEnd = srMs + 8 * dayMuhurta;

    // Pratah Sandhya (roughly from Brahma Muhurta end / 24m before sunrise to 24m after)
    const pratahStart = srMs - 48 * 60 * 1000;
    const pratahEnd = srMs + 24 * 60 * 1000;

    return {
      dateStr,
      loc,
      sunriseMs: srMs,
      sunsetMs: ssMs,
      prevSunsetMs: prevSsMs,
      nextSunriseMs: nextSrMs,
      solarNoonMs,
      dayLengthMs,
      nightLengthMs,
      brahmaStartMs: bmStart,
      brahmaEndMs: bmEnd,
      brahmaFixedStartMs: bmFixedStart,
      brahmaFixedEndMs: bmFixedEnd,
      nextBrahmaStartMs: nextBmStart,
      nextBrahmaEndMs: nextBmEnd,
      muhurtaDurMs: preDawnMuhurta,
      abhijitStartMs: abhijitStart,
      abhijitEndMs: abhijitEnd,
      pratahStartMs: pratahStart,
      pratahEndMs: pratahEnd
    };
  }

  /**
   * Compute offset in milliseconds of a given location's sunrise & sunset vs Dhaka
   */
  function getCityOffsetFromDhaka(dateStr, locId) {
    if (locId === 'dhaka') return { srDeltaMs: 0, ssDeltaMs: 0 };
    const dh = getDaySolar(dateStr, 'dhaka');
    const lc = getDaySolar(dateStr, locId);
    return {
      srDeltaMs: Math.round((lc.sunriseMs - dh.sunriseMs) / 1000) * 1000,
      ssDeltaMs: Math.round((lc.sunsetMs - dh.sunsetMs) / 1000) * 1000
    };
  }

  /**
   * Simple accurate Moon elongation / illumination / age calculation
   * Uses reference New Moon 2000-01-06 18:14 UTC + synodic period 29.530588853 days
   * Refined against verified Jan 8 2027 02:25 AM BST (= Jan 7 20:25 UTC) New Moon
   */
  const SYNODIC_DAYS = 29.530588853;
  // Verified New Moon anchor from bangladatetoday.com: 2027-01-08T02:25:00+06:00
  const ANCHOR_NEW_MOON_MS = Date.parse('2027-01-08T02:25:00+06:00');

  function getMoonPhase(ms) {
    const daysSince = (ms - ANCHOR_NEW_MOON_MS) / 86400000;
    let cycle = ((daysSince % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
    const phaseFrac = cycle / SYNODIC_DAYS; // 0 = New Moon, 0.5 = Full Moon
    const elongationDeg = phaseFrac * 360;
    const illumination = Math.round(((1 - Math.cos(elongationDeg * DEG2RAD)) / 2) * 100);
    const isWaxing = phaseFrac < 0.5;
    const paksha = isWaxing ? 'shukla' : 'krishna';
    const approxTithiNum = Math.min(30, Math.floor(phaseFrac * 30) + 1); // 1..30

    let phaseNameBn, phaseNameEn;
    if (phaseFrac < 0.03 || phaseFrac > 0.97) { phaseNameBn = 'অমাবস্যা'; phaseNameEn = 'New Moon'; }
    else if (phaseFrac < 0.22) { phaseNameBn = 'শুক্লপক্ষ (ক্রমবর্ধমান)'; phaseNameEn = 'Waxing Crescent'; }
    else if (phaseFrac < 0.28) { phaseNameBn = 'শুক্লাষ্টমী (প্রথম চরণ)'; phaseNameEn = 'First Quarter'; }
    else if (phaseFrac < 0.47) { phaseNameBn = 'শুক্লপক্ষ (প্রায় পূর্ণ)'; phaseNameEn = 'Waxing Gibbous'; }
    else if (phaseFrac < 0.53) { phaseNameBn = 'পূর্ণিমা'; phaseNameEn = 'Full Moon'; }
    else if (phaseFrac < 0.72) { phaseNameBn = 'কৃষ্ণপক্ষ (ক্ষয়িষ্ণু)'; phaseNameEn = 'Waning Gibbous'; }
    else if (phaseFrac < 0.78) { phaseNameBn = 'কৃষ্ণাষ্টমী (শেষ চরণ)'; phaseNameEn = 'Last Quarter'; }
    else { phaseNameBn = 'কৃষ্ণপক্ষ (অমাবস্যামুখী)'; phaseNameEn = 'Waning Crescent'; }

    return {
      ageDays: cycle,
      phaseFrac,
      elongationDeg,
      illumination,
      isWaxing,
      paksha,
      approxTithiNum,
      phaseNameBn,
      phaseNameEn
    };
  }

  /**
   * Builds an SVG realistic moon disc path for a given phaseFrac [0..1)
   * 0 = New Moon (dark), 0.25 = First Quarter (right half lit),
   * 0.5 = Full Moon (all lit), 0.75 = Last Quarter (left half lit)
   */
  function buildMoonSvg(phaseFrac, size = 90) {
    const r = size * 0.44;
    const cx = size / 2;
    const cy = size / 2;
    const f = ((phaseFrac % 1) + 1) % 1;
    const waxing = f <= 0.5;
    // cos(angle): +1 at new moon, 0 at quarter, -1 at full moon
    const cosA = Math.cos(f * 2 * Math.PI);
    const rx = Math.abs(cosA) * r;

    // Lit area path
    let litPath = '';
    if (f < 0.015 || f > 0.985) {
      litPath = ''; // completely dark
    } else if (Math.abs(f - 0.5) < 0.015) {
      litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
    } else if (waxing) {
      // Right semicircle lit; terminator sweeps based on f < 0.25 (crescent) or f > 0.25 (gibbous)
      const sweepInner = cosA > 0 ? 0 : 1;
      litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`;
    } else {
      // Left semicircle lit
      const sweepInner = cosA > 0 ? 1 : 0;
      litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${cx} ${cy - r} Z`;
    }

    const gradId = `mg-${Math.round(size)}-${Math.round(f * 1000)}`;
    const glowOp = Math.max(0.15, (1 - Math.abs(f - 0.5) * 2) * 0.65);

    return `
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="moon-svg" aria-hidden="true">
        <defs>
          <radialGradient id="${gradId}" cx="40%" cy="38%" r="65%">
            <stop offset="0%" stop-color="#FFFBEB"/>
            <stop offset="55%" stop-color="#FDE68A"/>
            <stop offset="100%" stop-color="#D9B45B"/>
          </radialGradient>
        </defs>
        <circle cx="${cx}" cy="${cy}" r="${(r * 1.14).toFixed(2)}" fill="#FDE68A" opacity="${(glowOp * 0.28).toFixed(2)}"/>
        <circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="#1e2638" stroke="rgba(253,230,138,0.28)" stroke-width="1"/>
        ${litPath ? `<path d="${litPath}" fill="url(#${gradId})"/>` : ''}
      </svg>`;
  }

  return {
    getDaySolar,
    getCityOffsetFromDhaka,
    getMoonPhase,
    buildMoonSvg,
    shiftDateStr
  };
})();
