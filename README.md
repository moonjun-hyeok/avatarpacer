# AvatarPacer — AI Avatar Video Credit Calculator

Free static calculator: script → video length → monthly credits (video + dubbing + edit buffer) → cheapest plan.
No build step, no server, no external requests.

## Deploy (GitHub Pages)
1. Create a public repo named `avatarpacer` (if you choose another name, replace `avatarpacer` in
   `index.html` (canonical, og:url, og:image, twitter:image, JSON-LD url), `robots.txt` and `sitemap.xml`).
2. Upload every file in this folder to the repo root (including `.nojekyll`).
3. Settings → Pages → Deploy from branch → `main` / root.
4. Replace `YOUR_REF` in the CTA link (`index.html`, id `ctaLink`) with your affiliate referral link once approved.
5. Submit `sitemap.xml` in Google Search Console.

## Updating prices
All plan data lives in `DATA` at the top of `calc.js`; the visible tables/FAQ in `index.html` mention the same numbers
and the check date (2026-12-14). Update both together.

## Files
- `index.html` — page, SEO meta, FAQ + JSON-LD
- `styles.css` — responsive styles, dark mode
- `calc.js` — calculator logic (pure functions + UI)
- `robots.txt`, `sitemap.xml`, `og.png`, `.nojekyll`
