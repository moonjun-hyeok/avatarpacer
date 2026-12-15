/*
 * AvatarPacer — pure calculation core (no DOM, no network, no storage).
 * Loads in the browser as window.AvatarPacerCalc and in Node via require().
 *
 * Data checked on the official pages on 2026-12-15 (see index.html "Plan data used"):
 *   - Pricing page: Starter $19/mo or $168/yr with 1,250 credits/mo or 15,000/yr;
 *     Pro $89/mo or $708/yr with 6,000 credits/mo or 72,000/yr; Basic 500 credits + 10 min/mo.
 *   - Help center (credits guide, and the "plans changing on October 1, 2026" article):
 *     every self-serve plan, Basic included, gets the same monthly base of 500 credits
 *     and 10 minutes of video creation or dubbing; Starter totals 1,750 and Pro 6,500 credits/mo.
 *     Video about 100 credits/min, dubbing 80 (lip sync) or 40 (no lip sync) credits/min.
 *
 * creditBasis 'help'    (default): base allowance added to every plan → 1,750 / 6,500 a month.
 * creditBasis 'pricing' (cautious): paid plans get only the credits printed on the pricing page.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AvatarPacerCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DATA = {
    checked: '2026-12-15',
    // Credits per finished minute (help center, checked 2026-12-15)
    rates: { studio: 100, dubLip: 80, dubNoLip: 40 },
    // Monthly base allowance on every self-serve plan (help center, checked 2026-12-15).
    // TODO(사용자 확인): the help center says "every self-serve plan includes the same monthly
    // allowance"; that this also applies on yearly billing is our reading, not a quoted line.
    base: { credits: 500, freeMin: 10 },
    plans: [
      { id: 'basic', name: 'Basic (free)', download: false,
        monthly: { price: 0, credits: 0 }, annual: null },            // Basic = base allowance only, monthly only
      { id: 'starter', name: 'Starter', download: true,
        monthly: { price: 19, credits: 1250 }, annual: { price: 168, credits: 15000 } },
      { id: 'pro', name: 'Pro', download: true,
        monthly: { price: 89, credits: 6000 }, annual: { price: 708, credits: 72000 } }
    ],
    // Pro monthly plan-credit tiers shown on the pricing page (prices of higher tiers not modelled).
    proTiers: [6000, 12000, 24000, 36000, 48000],
    limits: { wpm: [60, 300], cpm: [100, 600], buffer: [0, 200], dubLangs: [0, 50] }
  };

  // Hiragana/Katakana, CJK Ext A, CJK Unified, Hangul Jamo, Hangul compatibility Jamo, Hangul syllables, CJK compatibility
  var CJK = /[぀-ヿ㐀-䶿一-鿿ᄀ-ᇿ㄰-㆏가-힯豈-﫿]/g;
  var EPS = 1e-9;

  function num(v, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : fallback;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /** Count spoken units in a script: Latin-style words and CJK characters. */
  function countText(text) {
    text = String(text == null ? '' : text);
    var m = text.match(CJK);
    var cjk = m ? m.length : 0;
    var rest = text.replace(CJK, ' ');
    var words = rest.split(/\s+/).filter(function (t) { return /[A-Za-z0-9À-ɏЀ-ӿ]/.test(t); }).length;
    return { words: words, cjk: cjk };
  }

  /** Minutes of speech: words ÷ wpm + CJK characters ÷ cpm. */
  function scriptMinutes(words, cjk, wpm, cpm) {
    words = Math.max(0, num(words, 0)); cjk = Math.max(0, num(cjk, 0));
    wpm = num(wpm, 0); cpm = num(cpm, 0);
    return (wpm > 0 ? words / wpm : 0) + (cpm > 0 ? cjk / cpm : 0);
  }

  /** Inverse of scriptMinutes for a Latin-only script: words that fit in a number of minutes. */
  function wordsForMinutes(minutes, wpm) {
    minutes = Math.max(0, num(minutes, 0)); wpm = num(wpm, 0);
    return wpm > 0 ? Math.round(minutes * wpm) : 0;
  }

  /** Normalise user inputs with safe defaults. `adjusted` lists fields that were clamped. */
  function normalise(i) {
    i = i || {};
    var r = i.rates || {};
    var adjusted = [];
    function lim(name, raw, def, lo, hi) {
      var v = num(raw, def), c = clamp(v, lo, hi);
      if (c !== v) adjusted.push(name);
      return c;
    }
    var L = DATA.limits;
    return {
      words: Math.max(0, Math.round(num(i.words, 0))),
      cjk: Math.max(0, Math.round(num(i.cjk, 0))),
      wpm: lim('wpm', i.wpm, 150, L.wpm[0], L.wpm[1]),
      cpm: lim('cpm', i.cpm, 300, L.cpm[0], L.cpm[1]),
      minutesOverride: Math.max(0, num(i.minutesOverride, 0)),
      videos: Math.max(0, num(i.videos, 4)),
      dubLangs: Math.round(lim('dubLangs', i.dubLangs, 0, L.dubLangs[0], L.dubLangs[1])),
      lipSync: i.lipSync === undefined ? true : !!i.lipSync,
      buffer: lim('buffer', i.buffer, 15, L.buffer[0], L.buffer[1]),
      billing: i.billing === 'annual' ? 'annual' : 'monthly',
      needDownload: i.needDownload === undefined ? true : !!i.needDownload,
      creditBasis: i.creditBasis === 'pricing' ? 'pricing' : 'help',
      rates: {
        studio: Math.max(1, num(r.studio, DATA.rates.studio)),
        dubLip: Math.max(1, num(r.dubLip, DATA.rates.dubLip)),
        dubNoLip: Math.max(1, num(r.dubNoLip, DATA.rates.dubNoLip))
      },
      adjusted: adjusted
    };
  }

  /** Monthly allowance of a plan under a credit basis: { credits, freeMin, planCredits, baseCredits }. */
  function planAllowance(plan, billing, creditBasis) {
    var mode = billing === 'annual' && plan.annual ? 'annual' : 'monthly';
    var t = plan[mode];
    var planCredits = mode === 'annual' ? t.credits / 12 : t.credits;
    var withBase = plan.id === 'basic' || creditBasis !== 'pricing';
    var baseCredits = withBase ? DATA.base.credits : 0;
    return {
      mode: mode,
      price: t.price,
      planCredits: planCredits,
      baseCredits: baseCredits,
      credits: planCredits + baseCredits,
      freeMin: withBase ? DATA.base.freeMin : 0
    };
  }

  /**
   * Credits charged for buffered minutes after included minutes are used.
   * Included minutes cover video minutes first, then dubbing minutes.
   */
  function creditsAfterFree(studioMin, dubMin, freeMin, studioRate, dubRate) {
    var fs = Math.min(freeMin, studioMin);
    var fd = Math.min(freeMin - fs, dubMin);
    return {
      credits: (studioMin - fs) * studioRate + (dubMin - fd) * dubRate,
      freeUsed: fs + fd
    };
  }

  /**
   * Inverse: how many finished minutes (video + dubbed) a credit allowance covers,
   * for a given share of video minutes, buffer and included minutes.
   */
  function maxOutputMinutes(credits, freeMin, studioShare, buffer, studioRate, dubRate) {
    credits = Math.max(0, credits); freeMin = Math.max(0, freeMin);
    var s = clamp(isFinite(studioShare) ? studioShare : 1, 0, 1), d = 1 - s, k = 1 + buffer / 100;
    var perMin = k * (s * studioRate + d * dubRate);
    if (perMin <= 0) return 0;
    // Case A: included minutes all used on video minutes.
    var mA = (credits + freeMin * studioRate) / perMin;
    if (s * mA * k >= freeMin - EPS) return mA;
    // Case B: video minutes covered in full, the rest of the included minutes go to dubbing.
    return d > 0 ? (credits / dubRate + freeMin) / k : freeMin / k;
  }

  /** Main calculation. Returns usage, per-plan comparison and a recommendation. */
  function compute(input) {
    var i = normalise(input);
    var minPerVideo = i.minutesOverride > 0 ? i.minutesOverride : scriptMinutes(i.words, i.cjk, i.wpm, i.cpm);
    var studioMin = minPerVideo * i.videos;
    var dubMin = studioMin * i.dubLangs;
    var outputMin = studioMin + dubMin;
    var k = 1 + i.buffer / 100;
    var dubRate = i.lipSync ? i.rates.dubLip : i.rates.dubNoLip;
    var creditsStudio = studioMin * i.rates.studio;
    var creditsDub = dubMin * dubRate;
    var rawCredits = creditsStudio + creditsDub;
    var needCredits = rawCredits * k; // gross, before included minutes
    var studioShare = outputMin > 0 ? studioMin / outputMin : 1;

    var plans = DATA.plans.map(function (p) {
      var a = planAllowance(p, i.billing, i.creditBasis);
      var charged = creditsAfterFree(studioMin * k, dubMin * k, a.freeMin, i.rates.studio, dubRate);
      var fits = charged.credits <= a.credits + EPS;
      var costMonth = a.mode === 'annual' ? a.price / 12 : a.price;
      var maxOut = maxOutputMinutes(a.credits, a.freeMin, studioShare, i.buffer, i.rates.studio, dubRate);
      var perVideoOut = minPerVideo * (1 + i.dubLangs);
      return {
        id: p.id,
        name: p.name,
        billing: a.mode,
        download: p.download,
        price: a.price,
        costMonth: costMonth,
        costYear: a.mode === 'annual' ? a.price : a.price * 12,
        creditsMonth: a.credits,
        planCredits: a.planCredits,
        baseCredits: a.baseCredits,
        freeMin: a.freeMin,
        freeUsed: charged.freeUsed,
        chargedCredits: charged.credits,
        fits: fits,
        usable: fits && (p.download || !i.needDownload),
        shortBy: fits ? 0 : charged.credits - a.credits,
        utilisation: a.credits > 0 ? charged.credits / a.credits : (charged.credits > 0 ? Infinity : 0),
        maxOutputMin: maxOut,
        costPerOutputMin: outputMin > 0 && costMonth > 0 ? costMonth / outputMin : null,
        videosCovered: perVideoOut > 0 ? Math.floor(maxOut / perVideoOut + EPS) : null
      };
    });

    var usable = plans.filter(function (p) { return p.usable; });
    usable.sort(function (a, b) { return a.costMonth - b.costMonth; });
    var rec = usable.length ? usable[0] : null;

    var tier = null;
    if (needCredits <= 0) rec = null;
    if (!rec && needCredits > 0) {
      var baseC = i.creditBasis === 'pricing' ? 0 : DATA.base.credits;
      var baseM = i.creditBasis === 'pricing' ? 0 : DATA.base.freeMin;
      var chargedPro = creditsAfterFree(studioMin * k, dubMin * k, baseM, i.rates.studio, dubRate).credits;
      for (var t = 0; t < DATA.proTiers.length; t++) {
        if (DATA.proTiers[t] + baseC + EPS >= chargedPro) { tier = DATA.proTiers[t]; break; }
      }
    }

    return {
      inputs: i,
      minPerVideo: minPerVideo,
      studioMin: studioMin,
      dubMin: dubMin,
      outputMin: outputMin,
      creditsStudio: creditsStudio,
      creditsDub: creditsDub,
      rawCredits: rawCredits,
      needCredits: needCredits,
      plans: plans,
      recommendation: rec ? rec.id : (tier ? 'pro-tier' : (needCredits > 0 ? 'enterprise' : null)),
      proTier: tier
    };
  }

  return {
    DATA: DATA,
    countText: countText,
    scriptMinutes: scriptMinutes,
    wordsForMinutes: wordsForMinutes,
    normalise: normalise,
    planAllowance: planAllowance,
    creditsAfterFree: creditsAfterFree,
    maxOutputMinutes: maxOutputMinutes,
    compute: compute
  };
});
