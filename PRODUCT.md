# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary audience for the current website: **judges at the AAU AI Hackathon demo** (Infineon Challenge 01, 27–29 November 2026). They watch the app on a projector or laptop during a short pitch and may open the link on their own phones. The website must read as a credible, real product within seconds.

The product's story users are students at Nexus (Klagenfurt), represented by two fictional demo profiles: **Lena** (student looking for a study room) and **Group 7** (booker of O.1.09).

## Product Purpose

Mira detects **ghost bookings**: rooms that are booked but empty. It compares the booking calendar with real occupancy from a XIAO ESP32-S3 Sense board per room, reminds the booker, releases the room if nobody comes, and lets another student claim it. Success for the demo: judges understand "booked is not the same as used" and see a released room claimed and a protected booking kept.

## Positioning

Low-cost, campus-focused room assistant that explains every decision in plain language ("Why?"), keeps an existing booking when anyone arrives, and processes camera and audio on the board so only status numbers reach the app.

## Operating Context

- Live demo: Mira in one window, Velxio (XIAO simulator) Serial in another; see docs/demo-runbook.md.
- O.1.09 can be paired with the XIAO over MQTT; all other rooms are simulated in the browser.
- Browser simulation fallback with demo controls (clock, +5 min, presence, quiet, reset).

## Capabilities and Constraints

- Pages: Home (#/), Find a room map dashboard (#/map) with Assistant / Room / My bookings tabs, Lost & found (#/lost-found), demo Sign in (#/login).
- Features: floor map (floors 0–2), rule-based assistant, room "Why?" explanations, claim, booker reminder (confirm/release), shared quiet study, quiet meter, found-item reports with booker notices.
- Hard constraint: the board link (web/src/board/, MQTT topics, HMAC signing, reply format) and firmware/ must not change from web work.
- Thresholds (demo): 10 min empty → reminder, 5 min grace → release (board: 10 s + 5 s).
- Stack: React 18 + Vite, plain CSS, hash routing; deploy target Vercel (root `web`).

## Brand Commitments

- Name **Mira**, logo "Mira." with the period in red.
- Visual identity stays close to the Infineon challenge slide: red / black / warm off-white, technical monospace accents. Refine execution, do not replace the world.
- Building name **Nexus**; room codes use a capital letter O (O.1.09).

## Evidence on Hand

- Nexus room data: building/rooms.json. No third-party photos, maps or floor-plan screenshots are stored or shown; only use images the team made or has a licence for.
- Research figures with sources: docs/research.md (no-show rates are vendor/industry reports; say "industry reports suggest").
- Photos and logos: the team will supply separately. Until then, do not invent photos, logos, testimonials, partners or metrics.
- Demo calendar, people and sample lost items are fictional and must be labeled as such.

## Product Principles

1. Explain every status: a room's colour always comes with a plain-language reason.
2. Protect the booker: any arrival or uncertain reading keeps the booking.
3. Privacy first: no images or audio leave the board.
4. The demo must never break: browser simulation always works without the board.

## Accessibility & Inclusion

WCAG 2.1 AA contrast for text, full keyboard access to the map and tabs, reduced-motion support.
