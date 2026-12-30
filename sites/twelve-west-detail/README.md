# Twelve West Detail concept, in Astro

The concept for Chad's detailing shop in Walkersville, served at
https://www.perkinsproduction.com/concepts/twelve-west-detail/ once published, with the
appraisal at `/concepts/twelve-west-detail/proposal/`. Astro turns these components and
data files into plain HTML plus assets, which get copied into the website repository at
`public/concepts/twelve-west-detail/`. The live server never runs Astro.

The proposed build price is $5,000, with $2,500 to start and $2,500 at launch,
set in `src/data/appraisal.js`. These are proposed terms. The preview records no payments.

## Meeting walkthrough

Use **Build your quote → Try a Chevy Tahoe → Preview booking**. The $395
Platinum service splits into $197.50 now and $197.50 at pickup. **Edit quote**
keeps the current entry. **Start another quote** clears personal details and
photos. A specialty or decal request shows only its known line items and
leaves the full price for the shop to confirm.

All times are generated samples in America/New_York. The preview never
collects a card, reserves an appointment, imports a calendar event, uploads
photos or sends text messages. Use sample details. Live availability, slot
holds and checkout must be confirmed on the server before a booking can be
shown as paid. Confirm the shop's sizes, hours, full-day capacity, deposit
and cancellation terms before wiring the live services.

## Where to change things

| To change | Edit |
|---|---|
| Any price, package, coating, add on or vehicle size | `src/data/prices.js` (cards, quote builder and appraisal all follow) |
| Which add ons a package already includes | the `included` list on that add on in `src/data/prices.js` |
| Deposit percentage for priced bookings | `depositRate` in `src/data/prices.js` |
| Phone, address, hours, closed days, social links, award | `src/data/shop.js` |
| Gallery and interior photos | `src/data/photos.js` (files in `public/img/`) |
| Appraisal agency lines and Brice's price | `src/data/appraisal.js` |
| Wording of a section | its file in `src/components/` |
| Colors, spacing, type | `src/styles/site.css` (concept) and `src/styles/proposal.css` (appraisal) |
| Quote math and shop calendar rules | `src/lib/booking.js` |
| Quote builder and booking preview | `src/components/Quote.astro`, `src/scripts/quote.js`, `src/styles/booking.css` |

Section order is set in `src/pages/index.astro`. The appraisal is `src/pages/proposal.astro`.

## Commands

```bash
npm ci               # use the lockfile
npm test             # catalog, split, vehicle sizes and time zones
npm run meeting      # rebuild and export both offline HTML files to meeting/
npm run build        # builds into dist/
npm run preview      # serves dist at http://127.0.0.1:8772/concepts/twelve-west-detail/
```

Open `meeting/Twelve West Detail.html` directly in a browser. Keep `Proposal.html` beside it for the draft proposal link. `npm run meeting -- "/path/to/folder"` chooses another output directory. The portable export omits analytics and remote feeds.

## Facebook photo feed

The "Just posted on Facebook" row above the gallery asks `/api/facebook-photos?site=twelvewest`
(in `api/facebook-photos.js` at the repository root) for Chad's newest page photos. Vercel
keeps each answer for six hours. It stays hidden until two environment variables are set
in the perkinsproduction.com Vercel project:

- `FB_PAGE_ID_TWELVEWEST`: 100063487360834
- `FB_PAGE_TOKEN_TWELVEWEST`: a Page access token for Twelve West Detail, made by someone
  Chad has added as a manager of the page

If the token stops working, the row hides itself and the regular gallery shows.

## Photos

Gallery photos from Chad's GoDaddy site are only about 1,300 pixels wide, so never use
them full width. The hero (`hero-vette-wide.jpg`) is cut from a full size Facebook photo.
