# AvatarPacer — AI Avatar Video Credit Calculator

Free static calculator: script → video length → monthly credits (video + dubbing + edit buffer) → cheapest plan.
No build step, no server, no external requests.

## Deploy (GitHub Pages)
1. Create a public repo named `avatarpacer` (if you choose another name, replace `avatarpacer` in
   `index.html` (canonical, og:url, og:image, twitter:image, JSON-LD url), `robots.txt` and `sitemap.xml`).
2. Upload every file in this folder to the repo root (including `.nojekyll`).
3. Settings → Pages → Deploy from branch → `main` / root.
4. The outbound button is set in **one place**: the `CTA` object at the top of `app.js`.
   It ships as the official site with `affiliate: false` ("Not an affiliate link").
   Once the affiliate program approves you, set `url` to your referral link and `affiliate: true` —
   rel, badge and disclosure then switch automatically. Nothing else needs to change.
5. Submit `sitemap.xml` in Google Search Console.

## Outbound CTAs (two)
- **Synthesia (primary)**: the `CTA` object at the top of `app.js` — one place. It ships as the official site with
  `affiliate: false` ("Not an affiliate link"). Once an affiliate program approves, set `url` to the referral link and
  `affiliate: true`; rel, badge and disclosure switch automatically.
- **Voiceover (secondary)**: static markup in `index.html` — the button `#voiceCta` goes to ScriptPacer
  (`https://moonjun-hyeok.github.io/scriptpacer/`), and `#voiceAffLink` carries the ElevenLabs PartnerStack
  affiliate link (`https://try.elevenlabs.io/35iqrg26cdrz`, `rel="sponsored nofollow noopener"`).
  Edit both in `index.html` only; no JavaScript is involved, so they also work with JS off.

## Updating prices
All plan data lives in `DATA` at the top of `calc.js`; the visible tables/FAQ in `index.html` mention the same numbers
and the check date (2026-12-15). Update both together.

## Files
- `index.html` — page, SEO meta, FAQ + JSON-LD
- `styles.css` — responsive styles, dark mode
- `calc.js` — calculator logic (pure functions only, no DOM)
- `app.js` — UI wiring + the single `CTA` setting
- `robots.txt`, `sitemap.xml`, `og.png`, `.nojekyll`
