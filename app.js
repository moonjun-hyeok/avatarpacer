/*
 * AvatarPacer — UI wiring. All arithmetic lives in calc.js (window.AvatarPacerCalc).
 *
 * ▸ CTA: the ONE place to change after the affiliate program approves you.
 *   Now:   url = the official site, affiliate = false  → button says "Not an affiliate link".
 *   Later: url = your approved affiliate link, affiliate = true
 *          → rel becomes "sponsored nofollow noopener" and the affiliate disclosure appears.
 *   Nothing else in index.html, calc.js or styles.css needs to change.
 *
 * ▸ Voiceover CTA (second monetization path): the ScriptPacer button and the ElevenLabs
 *   affiliate link live in index.html markup only (ids voiceCta, voiceAffLink) — no JavaScript,
 *   so they also work with JS off. Change them there, in one place.
 */
(function () {
  'use strict';

  var CTA = {
    url: 'https://www.synthesia.io/',
    affiliate: false
  };

  var Calc = window.AvatarPacerCalc;
  if (!Calc) return;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return '–';
    return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return '–';
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n < 10 && n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function mins(m) {
    if (m === null || m === undefined || !isFinite(m)) return '–';
    var total = Math.round(m * 60);
    var h = Math.floor(total / 3600), mm = Math.floor((total % 3600) / 60), s = total % 60;
    if (h) return h + 'h ' + mm + 'm';
    return mm + 'm ' + (s < 10 ? '0' : '') + s + 's';
  }

  /* ---------- CTA (driven only by the CTA object above) ---------- */
  function applyCta() {
    var a = $('ctaLink');
    if (!a) return;
    a.href = CTA.url;
    a.rel = CTA.affiliate ? 'sponsored nofollow noopener' : 'noopener';
    $('ctaBadge').textContent = CTA.affiliate ? 'Affiliate link' : 'Not an affiliate link';
    $('ctaBadge').className = 'cta-badge' + (CTA.affiliate ? ' is-aff' : '');
    $('ctaDisclosure').textContent = CTA.affiliate
      ? 'Affiliate link: if you subscribe through this button, AvatarPacer may earn a commission at no extra cost to you. It does not change the numbers above. AvatarPacer is independent and not endorsed by Synthesia.'
      : 'This button goes to the official Synthesia site. It is not an affiliate link and AvatarPacer earns nothing from it. AvatarPacer is independent and not endorsed by Synthesia.';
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
      creditBasis: $('basisPricing').checked ? 'pricing' : 'help',
      rates: { studio: $('rStudio').value, dubLip: $('rDubLip').value, dubNoLip: $('rDubNoLip').value }
    };
  }

  var announceTimer = null;
  function announce(text) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(function () { $('srStatus').textContent = text; }, 700);
  }

  function render() {
    var r = Calc.compute(readInputs());
    var i = r.inputs;
    $('outMinPerVideo').textContent = mins(r.minPerVideo);
    $('outStudioMin').textContent = mins(r.studioMin);
    $('outDubMin').textContent = mins(r.dubMin);
    $('outCredits').textContent = fmt(Math.ceil(r.needCredits - 1e-9));
    $('outCreditsBreak').textContent = fmt(Math.round(r.creditsStudio)) + ' video + ' +
      fmt(Math.round(r.creditsDub)) + ' dubbing + ' + i.buffer + '% edit buffer, before included minutes';
    $('dubBlock').hidden = i.dubLangs === 0;
    $('adjustNote').textContent = i.adjusted.length
      ? 'Some values were outside the supported range and were adjusted: ' + i.adjusted.join(', ') + '.'
      : '';

    var verdict = $('verdict');
    var rec = null;
    r.plans.forEach(function (p) { if (p.id === r.recommendation) rec = p; });
    var spoken;
    if (r.needCredits <= 0) {
      verdict.className = 'verdict';
      verdict.innerHTML = '<strong>Enter a script, word count or minutes</strong> to see which plan fits.';
      spoken = 'Enter a script, word count or minutes to see which plan fits.';
    } else if (rec) {
      verdict.className = 'verdict ok';
      verdict.innerHTML = '<span class="tag">Best fit</span><strong>' + esc(rec.name) + '</strong> (' +
        (rec.billing === 'annual' ? 'billed yearly' : 'billed monthly') + ') — ' + money(rec.costMonth) +
        '/mo, about ' + fmt(Math.min(rec.utilisation, 9.99) * 100) + '% of its credits used. ' +
        (rec.costPerOutputMin !== null ? 'That is roughly <strong>' + money(rec.costPerOutputMin) + ' per finished minute</strong>.' : '');
      spoken = 'Best fit: ' + rec.name + ', ' + money(rec.costMonth) + ' a month.';
      var cheaper = null;
      r.plans.forEach(function (p) {
        if (!p.fits && p.download && p.costMonth > 0 && p.costMonth < rec.costMonth && p.shortBy <= p.creditsMonth * 0.5) cheaper = p;
      });
      if (cheaper) {
        verdict.innerHTML += '<br><small>' + esc(cheaper.name) + ' is short by about ' + fmt(Math.ceil(cheaper.shortBy)) +
          ' credits a month. Top-up credits roll over and may cost less than upgrading; check the top-up price in Billing first.</small>';
      }
    } else if (r.recommendation === 'pro-tier') {
      verdict.className = 'verdict warn';
      verdict.innerHTML = '<span class="tag">Higher tier</span>You need about <strong>' + fmt(Math.ceil(r.needCredits)) +
        ' credits/month</strong>, more than base Pro covers. The smallest Pro credit tier that fits is <strong>' +
        fmt(r.proTier) + ' plan credits/month</strong>. Check the current tier price on the official pricing page.';
      spoken = 'Higher Pro tier needed: ' + fmt(r.proTier) + ' plan credits a month.';
    } else {
      verdict.className = 'verdict warn';
      verdict.innerHTML = '<span class="tag">Team / Enterprise</span>You need about <strong>' + fmt(Math.ceil(r.needCredits)) +
        ' credits/month</strong>, above the largest self-serve Pro tier. Team or Enterprise plans (custom quote) are the realistic option.';
      spoken = 'Above the largest self-serve tier. Team or Enterprise needed.';
    }
    announce(spoken);

    var rows = r.plans.map(function (p) {
      var status = p.fits ? (p.usable ? '<span class="pill ok">Fits</span>' : '<span class="pill muted">Fits, no download</span>')
        : '<span class="pill no">Short ' + fmt(Math.ceil(p.shortBy)) + '</span>';
      var credits = fmt(p.creditsMonth) + (p.freeMin ? ' + ' + p.freeMin + ' min' : '') +
        '<small>' + (p.baseCredits && p.planCredits ? fmt(p.planCredits) + ' plan + ' + fmt(p.baseCredits) + ' base' : (p.planCredits ? 'plan credits' : 'base allowance')) + '</small>';
      return '<tr' + (p.id === r.recommendation ? ' class="rec"' : '') + '>' +
        '<th scope="row">' + esc(p.name) + '<small>' + (p.billing === 'annual' ? 'yearly' : 'monthly') + '</small></th>' +
        '<td>' + money(p.costMonth) + '<small>' + money(p.costYear) + '/yr</small></td>' +
        '<td>' + credits + '</td>' +
        '<td>' + mins(p.maxOutputMin) + (p.videosCovered !== null ? '<small>≈ ' + fmt(p.videosCovered) + ' videos</small>' : '') + '</td>' +
        '<td>' + (p.costPerOutputMin === null || !p.fits ? '–' : money(p.costPerOutputMin)) + '</td>' +
        '<td>' + status + '</td></tr>';
    }).join('');
    $('planRows').innerHTML = rows;
    $('capNote').textContent = (i.creditBasis === 'pricing'
      ? 'Cautious mode: paid plans count only the credits printed on the pricing page. '
      : 'Credits include the monthly base of 500 credits + 10 minutes that the help center says every plan gets. ') +
      (i.billing === 'annual'
        ? 'Yearly plans get one credit pool for the year; shown here as a monthly average. Basic is monthly only.'
        : 'Monthly credits reset each billing period; bought top-ups roll over.');
    writeHash();
  }

  function writeHash() {
    var p = new URLSearchParams();
    // The script text itself is never put in the URL, only its counts.
    FIELDS.forEach(function (f) { p.set(f, $(f).value); });
    p.set('lip', $('lipSync').checked ? 1 : 0);
    p.set('bill', $('billAnnual').checked ? 'y' : 'm');
    p.set('dl', $('needDownload').checked ? 1 : 0);
    p.set('basis', $('basisPricing').checked ? 'p' : 'h');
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
    if (p.has('basis')) { $('basisPricing').checked = p.get('basis') === 'p'; $('basisHelp').checked = p.get('basis') !== 'p'; }
  }

  function syncPace() {
    var b = document.querySelectorAll('[data-wpm]');
    for (var j = 0; j < b.length; j++) b[j].setAttribute('aria-pressed', String(b[j].getAttribute('data-wpm') === $('wpm').value));
  }

  function onScript() {
    var c = Calc.countText($('script').value);
    $('words').value = c.words;
    $('cjk').value = c.cjk;
    $('scriptCount').textContent = fmt(c.words) + ' words' + (c.cjk ? ' · ' + fmt(c.cjk) + ' CJK characters' : '');
    render();
  }

  function init() {
    applyCta();
    readHash();
    $('script').addEventListener('input', onScript);
    var all = document.querySelectorAll('#calc input, #calc select');
    for (var k = 0; k < all.length; k++) {
      if (all[k].id === 'script') continue;
      all[k].addEventListener('input', function () { syncPace(); render(); });
      all[k].addEventListener('change', render);
    }
    var pace = document.querySelectorAll('[data-wpm]');
    for (var j = 0; j < pace.length; j++) {
      pace[j].addEventListener('click', function (e) {
        $('wpm').value = e.currentTarget.getAttribute('data-wpm');
        syncPace();
        render();
      });
    }
    $('copyLink').addEventListener('click', function () {
      writeHash();
      var btn = $('copyLink');
      var fallback = function () { btn.textContent = 'Copy the address bar'; };
      var done = function () { btn.textContent = 'Link copied'; setTimeout(function () { btn.textContent = 'Copy share link'; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, fallback);
      else fallback();
    });
    $('reset').addEventListener('click', function () {
      try { if (history.replaceState) history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
      $('calc').reset();
      $('scriptCount').textContent = '0 words';
      syncPace();
      render();
    });
    syncPace();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
