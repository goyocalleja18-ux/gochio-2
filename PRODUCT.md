# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Astro (static multi-page site, zero JS by default, plain HTML/CSS output that plain HTML/CSS) plus a small own server in worker/ (Cloudflare Workers + D1) for payments with Stripe, orders, stock, emails, forms and withdrawals. Owner decided on 2026-12-30: online shop without Shopify.

## Users

- Spanish amateur and committed athletes who go out at a specific light: road cyclists and MTB riders, trail runners and hikers, people on the water and in the snow, people who drive by day. They arrive mostly on mobile (77 % of Spanish e-commerce traffic), often from Instagram/TikTok or from a shop counter.
- Their job: pick the right sports sunglasses for the light they go out in, trust a new Spanish brand, and buy (online from April 2027) or try them in a nearby shop.
- Secondary: shop owners (bike shops, opticians, sports stores) who could stock GOCHIO; companies and clubs who want glasses for their team.

## Product Purpose

The definitive website of GOCHIO, a Spanish sports sunglasses brand launching its first collection in April 2027. Until April it collects a waiting list ("Avísame"); from April it sells through its own checkout (Stripe). It must make people understand one idea, send them to buy online or in a physical shop, and recruit stockists and B2B clients. Success: waitlist sign-ups per model, clicks to "Cómo llegar" to shops, distributor applications.

## Positioning

"Una lente para cada luz." You choose GOCHIO by the light you go out in, not by colour: three lens families for three lights (AIR transparent Cat 0 for no sun, ALBA photochromic Cat 1–3 for changing light, ZENIT polarised Cat 3 for strong sun and reflections). Every family says honestly what it is for and what it is not for. Glasses come with the GOCHIO App (one code, one owner; which lens to wear now). The website promotes the shops that stock it.

## Operating Context

- Collection 2027 (final range, owner's update of 22/12/2026; MAREA and CUMBRE are no longer used anywhere): 3 lines, 8 references by code. AIR 49 € (GC-001 Black, GC-002 White), ZENIT 69 € (GC-003 Full Black, GC-004 Sunset (provisional name), GC-005 Full White, GC-006 Ocean (provisional name)), ALBA 79 € (GC-007 Arctic Ice, GC-008 Military Olive). Prices with VAT, same online and in shop (shop sets final price; GOCHIO gives recommended price).
- Shipping is PAID by destination (owner, 30/12/2026: gives shops an advantage), shown before payment, never "free"; proposed prices in src/data/envio.ts, editable in /gestion; 14 days to return; "3 años de garantía legal" (always worded as legal guarantee, never as own perk).
- Only confirmed shop: MT Bikes, Carrer de Sant Joan 79, 08230 Matadepera (Barcelona). Tel. 937 470 474, WhatsApp 681 020 460. L–V 10:00–13:00 y 17:00–20:30, S 10:00–13:30.
- Forms: sent to our own server (/api/formulario). In the preview build they are simulated.
- Source of truth: Claude Doc "GOCHIO: briefing para la nueva web".

## Capabilities and Constraints

- Real sales stay closed until the owner opens them in /gestion; while closed, "Avísame" replaces "buy".
- Shops hold glasses on deposit: /gestion keeps their files, delivery notes, 15-day counts and what to bill; /profesionales is what each shop sees. The site never issues legal invoices.
- Mandatory "Desistir del contrato aquí" button in footer, menu and contact (from 25/01/2027).
- noindex until legal data exists. Legal pages: aviso legal, condiciones, envíos y devoluciones, garantía, privacidad, cookies.
- Pending data shown as visible placeholders in brackets, never invented: owner name, NIF, address, phone, domain emails, shipping zone and times, who pays returns, payment methods, social links, manufacturer address.
- Unverified technical data (22 g, TR90, UV400, laser crown, driving suitability) must not be published as fact.
- No store counts, reviews, testimonials, press or "best price" claims that are not true. Currently one shop.
- No secrets in code; no production deploy or costs without owner permission.

## Brand Commitments

- Name GOCHIO, logo = crown + GOCHIO wordmark (white PNGs on file; recoloured for light grounds). Lema "Eyes on your vibes". © 2026 GOCHIO (never "S.L.").
- Brand colour: pastel / ice blue; owner dislikes pastel-blue buttons and pastel-blue text on dark grounds (reads as AI-made, untrustworthy). Use it sparingly.
- Owner's design direction (binding): clean like Apple, inspired not copied; light grounds preferred, dark grey (not black) sections allowed; one typeface for everything, sporty-luxury midpoint (reference: Alo); premium-looking but sporty ("adrenalina"); scroll-triggered animations that play fully once after a small scroll (not scrubbed); must be very fast and equally good on desktop and mobile; multi-page site, not a single landing.
- Tone: Spanish from Spain, tú, short sentences, problem → solution, no jargon, never name competitors.

## Evidence on Hand

- Studio renders of all 8 references (supplier renders with GOCHIO crown), side view, light ground.
- Lifestyle photos shot by the owner with supplier samples: road cyclist (ZENIT Full Black), golfer with blue mirror, stacked glasses portraits, hooded snow portraits, car detail shots, box and pouch packshots. Some show lens colours outside the 2027 collection: don't present those as collection items.
- No professional athlete photos yet, no 3D model, no reviews, no press, no testimonials.

## Product Principles

1. Light first: every path starts from the light/activity, then the colour.
2. Honest limits: every family shows "Ten en cuenta".
3. Shops win too: the site sends people to shops that stock GOCHIO.
4. Only true claims; missing data is a visible placeholder.
5. Speed is a feature: every animation must justify its weight.

## Accessibility & Inclusion

WCAG 2.2 AA target; keyboard; accessible names; respects prefers-reduced-motion; on mobile no interactive element traps page scroll.
