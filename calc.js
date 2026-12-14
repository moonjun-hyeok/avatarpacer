/*
 * AvatarPacer — AI avatar video credit & plan calculator
 * Pure static JS. No network requests, no storage beyond the URL hash.
 * Plan data checked on the official pricing/help pages on 2026-12-14 (see index.html "Sources").
 */
(function (root) {
  'use strict';

  var DATA = {
    checked: '2026-12-14',
    // Credits per finished minute (official help center, checked 2026-12-14)
    rates: { studio: 100, dubLip: 80, dubNoLip: 40 },
    plans: [
      {
        id: 'basic', name: 'Basic (free)', download: false,
        monthly: { price: 0, credits: 500, freeMin: 10 },
        annual: null // monthly only
      },
      {
        id: 'starter', name: 'Starter', download: true,
        monthly: { price: 19, credits: 1250, freeMin: 0 },
        annual: { price: 168, credits: 15000, freeMin: 0 }
      },
      {
        id: 'pro', name: 'Pro', download: true,
        monthly: { price: 89, credits: 6000, freeMin: 0 },
        annual: { price: 708, credits: 72000, freeMin: 0 }
      }
    ],
    // Pro "flexible credit tiers" (credits per month). Prices for higher tiers are not published here.
    proTiers: [6000, 12000, 24000, 36000, 48000]
  };

  var CJK = /[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿]/g;

  function num(v, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : fallback;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /** Count spoken units in a script: Latin-style words and CJK characters (Korean/Japanese/Chinese). */
  function countText(text) {
    text = String(text || '');
    var cjkMatches = text.match(CJK);
    var cjk = cjkMatches ? cjkMatches.length : 0;
    var rest = text.replace(CJK, ' ');
    var tokens = rest.split(/\s+/).filter(function (t) { return /[A-Za-z0-9À-ɏЀ-ӿ]/.test(t); });
    return { words: tokens.length, cjk: cjk };
  }

  /** Normalise user inputs with safe defaults. */
  function normalise(i) {
    i = i || {};
    var r = i.rates || {};
    return {
      words: Math.max(0, Math.round(num(i.words, 0))),
      cjk: Math.max(0, Math.round(num(i.cjk, 0))),
      wpm: clamp(num(i.wpm, 150), 60, 300),
      cpm: clamp(num(i.cpm, 300), 100, 600),
      minutesOverride: Math.max(0, num(i.minutesOverride, 0)),
      videos: Math.max(0, num(i.videos, 4)),
      dubLangs: Math.max(0, Math.round(num(i.dubLangs, 0))),
      lipSync: i.lipSync === undefined ? true : !!i.lipSync,
      buffer: clamp(num(i.buffer, 15), 0, 200),
      billing: i.billing === 'annual' ? 'annual' : 'monthly',
      needDownload: i.needDownload === undefined ? true : !!i.needDownload,
      rates: {
        studio: Math.max(1, num(r.studio, DATA.rates.studio)),
        dubLip: Math.max(1, num(r.dubLip, DATA.rates.dubLip)),
        dubNoLip: Math.max(1, num(r.dubNoLip, DATA.rates.dubNoLip))
      }
    };
  }

  /** Main calculation. Returns usage, per-plan comparison and a recommendation. */
  function compute(input) {
    var i = normalise(input);
    var minPerVideo = i.minutesOverride > 0 ? i.minutesOverride : (i.words / i.wpm + i.cjk / i.cpm);
    var studioMin = minPerVideo * i.videos;
    var dubMin = studioMin * i.dubLangs;
    var dubRate = i.lipSync ? i.rates.dubLip : i.rates.dubNoLip;
    var creditsStudio = studioMin * i.rates.studio;
    var creditsDub = dubMin * dubRate;
    var rawCredits = creditsStudio + creditsDub;
    var needCredits = rawCredits * (1 + i.buffer / 100); // per month
    var outputMin = studioMin + dubMin;
    var creditsPerOutputMin = outputMin > 0 ? needCredits / outputMin : i.rates.studio * (1 + i.buffer / 100);

    var plans = DATA.plans.map(function (p) {
      var mode = i.billing === 'annual' && p.annual ? 'annual' : 'monthly';
      var t = p[mode];
      var monthlyCredits = mode === 'annual' ? t.credits / 12 : t.credits;
      // Free minutes (Basic) are converted to credit-equivalents at the Studio rate.
      var capacity = monthlyCredits + t.freeMin * i.rates.studio;
      var costMonth = mode === 'annual' ? t.price / 12 : t.price;
      var fits = capacity + 1e-9 >= needCredits;
      return {
        id: p.id,
        name: p.name,
        billing: mode,
        download: p.download,
        price: t.price,
        costMonth: costMonth,
        costYear: mode === 'annual' ? t.price : t.price * 12,
        creditsMonth: monthlyCredits,
        capacity: capacity,
        fits: fits,
        usable: fits && (p.download || !i.needDownload),
        utilisation: capacity > 0 ? needCredits / capacity : Infinity,
        maxOutputMin: creditsPerOutputMin > 0 ? capacity / creditsPerOutputMin : 0,
        costPerOutputMin: outputMin > 0 ? costMonth / outputMin : null,
        videosCovered: (minPerVideo > 0 && creditsPerOutputMin > 0)
          ? Math.floor(capacity / (minPerVideo * (1 + i.dubLangs) * creditsPerOutputMin) + 1e-9)
          : null
      };
    });

    var usable = plans.filter(function (p) { return p.usable; });
    usable.sort(function (a, b) { return a.costMonth - b.costMonth; });
    var rec = usable.length ? usable[0] : null;

    var tier = null;
    if (!rec) {
      for (var k = 0; k < DATA.proTiers.length; k++) {
        if (DATA.proTiers[k] + 1e-9 >= needCredits) { tier = DATA.proTiers[k]; break; }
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
      recommendation: rec ? rec.id : (tier ? 'pro-tier' : 'enterprise'),
      proTier: tier
    };
  }

  var api = { DATA: DATA, countText: countText, normalise: normalise, compute: compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AvatarPacer = api;

  /* ---------------- Browser UI ---------------- */
  if (typeof document === 'undefined') return;

  function $(id) { return document.getElementById(id); }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '–';
    return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function money(n) {
    if (n === null || !isFinite(n)) return '–';
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n < 10 && n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function mins(m) {
    if (!isFinite(m)) return '–';
    var total = Math.round(m * 60);
    var h = Math.floor(total / 3600), mm = Math.floor((total % 3600) / 60), s = total % 60;
    if (h) return h + 'h ' + mm + 'm';
    return mm + 'm ' + (s < 10 ? '0' : '') + s + 's';
  }

  var FIELDS = ['words', 'cjk', 'wpm', 'cpm', 'minutesOverride', 'videos', 'dubLangs', 'buffer', 'rStudio', 'rDubLip', 'rDubNoLip'];

  function readInputs() {
    return {
      words: $('words').value,
      cjk: $('cjk').value,
      wpm: $('wpm').value,
      cpm: $('cpm').value,
      minutesOverride: $('minutesOverride').value,
      videos: $('videos').value,
      dubLangs: $('dubLangs').value,
      lipSync: $('lipSync').checked,
      buffer: $('buffer').value,
      billing: $('billAnnual').checked ? 'annual' : 'monthly',
      needDownload: $('needDownload').checked,
      rates: { studio: $('rStudio').value, dubLip: $('rDubLip').value, dubNoLip: $('rDubNoLip').value }
    };
  }

  function render() {
    var r = compute(readInputs());
    var i = r.inputs;
    $('outMinPerVideo').textContent = mins(r.minPerVideo);
    $('outStudioMin').textContent = mins(r.studioMin);
    $('outDubMin').textContent = mins(r.dubMin);
    $('outCredits').textContent = fmt(Math.ceil(r.needCredits));
    $('outCreditsBreak').textContent = fmt(Math.round(r.creditsStudio)) + ' video + ' +
      fmt(Math.round(r.creditsDub)) + ' dubbing + ' + i.buffer + '% edit buffer';
    $('dubBlock').hidden = i.dubLangs === 0;

    var verdict = $('verdict');
    var rec = null;
    r.plans.forEach(function (p) { if (p.id === r.recommendation) rec = p; });
    if (r.needCredits <= 0) {
      verdict.innerHTML = '<strong>Enter a script, word count or minutes</strong> to see which plan fits.';
      verdict.className = 'verdict';
    } else if (rec) {
      verdict.className = 'verdict ok';
      verdict.innerHTML = '<span class="tag">Best fit</span><strong>' + rec.name + '</strong> (' +
        (rec.billing === 'annual' ? 'billed yearly' : 'billed monthly') + ') — ' + money(rec.costMonth) +
        '/mo, about ' + fmt(rec.utilisation * 100) + '% of its credits used. ' +
        (rec.costPerOutputMin !== null ? 'That is roughly <strong>' + money(rec.costPerOutputMin) + ' per finished minute</strong>.' : '');
      var cheaper = null;
      r.plans.forEach(function (p) {
        if (!p.fits && p.download && p.costMonth > 0 && p.costMonth < rec.costMonth && r.needCredits - p.capacity <= p.capacity * 0.5) cheaper = p;
      });
      if (cheaper) {
        verdict.innerHTML += '<br><small>' + cheaper.name + ' is short by about ' + fmt(Math.ceil(r.needCredits - cheaper.capacity)) +
          ' credits a month. Top-up credits roll over and may cost less than upgrading; check the top-up price in Billing first.</small>';
      }
    } else if (r.recommendation === 'pro-tier') {
      verdict.className = 'verdict warn';
      verdict.innerHTML = '<span class="tag">Higher tier</span>You need about <strong>' + fmt(Math.ceil(r.needCredits)) +
        ' credits/month</strong>, more than the base Pro allowance. Pro offers larger credit tiers — the smallest that fits is <strong>' +
        fmt(r.proTier) + ' credits/month</strong>. Check the current tier price on the official pricing page.';
    } else {
      verdict.className = 'verdict warn';
      verdict.innerHTML = '<span class="tag">Team / Enterprise</span>You need about <strong>' + fmt(Math.ceil(r.needCredits)) +
        ' credits/month</strong>, above the largest self-serve Pro tier. Team or Enterprise plans (custom quote) are the realistic option.';
    }

    var rows = r.plans.map(function (p) {
      var status = p.fits ? (p.usable ? '<span class="pill ok">Fits</span>' : '<span class="pill muted">Fits, no download</span>')
        : '<span class="pill no">Short ' + fmt(Math.ceil(r.needCredits - p.capacity)) + '</span>';
      return '<tr' + (p.id === r.recommendation ? ' class="rec"' : '') + '>' +
        '<th scope="row">' + p.name + '<small>' + (p.billing === 'annual' ? 'yearly' : 'monthly') + '</small></th>' +
        '<td>' + money(p.costMonth) + '<small>' + money(p.costYear) + '/yr</small></td>' +
        '<td>' + fmt(p.capacity) + '</td>' +
        '<td>' + mins(p.maxOutputMin) + '</td>' +
        '<td>' + (p.costPerOutputMin === null || p.price === 0 || !p.fits ? '–' : money(p.costPerOutputMin)) + '</td>' +
        '<td>' + status + '</td></tr>';
    }).join('');
    $('planRows').innerHTML = rows;
    $('capNote').textContent = i.billing === 'annual'
      ? 'Yearly plans get one credit pool for the year; shown here as a monthly average. Basic is monthly only.'
      : 'Monthly credits reset each billing period; bought top-ups roll over.';
    writeHash();
  }

  function writeHash() {
    var p = new URLSearchParams();
    // The script text itself is never put in the URL, only its counts.
    FIELDS.forEach(function (f) { p.set(f, $(f).value); });
    p.set('lip', $('lipSync').checked ? 1 : 0);
    p.set('bill', $('billAnnual').checked ? 'y' : 'm');
    p.set('dl', $('needDownload').checked ? 1 : 0);
    var h = '#' + p.toString();
    try { if (location.hash !== h && history.replaceState) history.replaceState(null, '', h); } catch (e) { /* sandboxed frame */ }
  }

  function readHash() {
    if (!location.hash || location.hash.length < 2) return;
    var p = new URLSearchParams(location.hash.slice(1));
    FIELDS.forEach(function (f) { if (p.has(f)) $(f).value = p.get(f); });
    if (p.has('lip')) $('lipSync').checked = p.get('lip') === '1';
    if (p.has('bill')) { $('billAnnual').checked = p.get('bill') === 'y'; $('billMonthly').checked = p.get('bill') !== 'y'; }
    if (p.has('dl')) $('needDownload').checked = p.get('dl') === '1';
  }

  function onScript() {
    var c = countText($('script').value);
    $('words').value = c.words;
    $('cjk').value = c.cjk;
    $('scriptCount').textContent = fmt(c.words) + ' words' + (c.cjk ? ' · ' + fmt(c.cjk) + ' CJK characters' : '');
    render();
  }

  function init() {
    readHash();
    $('script').addEventListener('input', onScript);
    var all = document.querySelectorAll('#calc input, #calc select');
    for (var k = 0; k < all.length; k++) {
      if (all[k].id === 'script') continue;
      all[k].addEventListener('input', render);
      all[k].addEventListener('change', render);
    }
    var pace = document.querySelectorAll('[data-wpm]');
    for (var j = 0; j < pace.length; j++) {
      pace[j].addEventListener('click', function (e) {
        $('wpm').value = e.currentTarget.getAttribute('data-wpm');
        render();
      });
    }
    $('copyLink').addEventListener('click', function () {
      writeHash();
      var url = location.href;
      var fallback = function () { $('copyLink').textContent = 'Copy the address bar'; };
      var done = function () { $('copyLink').textContent = 'Link copied'; setTimeout(function () { $('copyLink').textContent = 'Copy share link'; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, fallback);
      } else { fallback(); }
    });
    $('reset').addEventListener('click', function () {
      try { if (history.replaceState) history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
      $('calc').reset();
      $('scriptCount').textContent = '0 words';
      render();
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
