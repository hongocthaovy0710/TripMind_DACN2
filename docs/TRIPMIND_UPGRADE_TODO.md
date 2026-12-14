# TripMind upgrade TODO

Last reviewed: 2026-12-14  
Scope: current TripMind project. No migration, import, shared-database write, or email send was performed.

Status values: `TODO`, `IN_PROGRESS`, `IMPLEMENTED`, `TESTED`, `BLOCKED`. A checkbox is checked only when the specific behavior was implemented and verified at the stated level.

## P0 — core experience

| Done | Task ID | Task | Status | Evidence | Remaining limit |
|---|---|---|---|---|---|
| [ ] | P0-DS-01 | Apply shared TripMind type and visual tokens. | IMPLEMENTED | Be Vietnam Pro is now the sole bundled app font; Playfair Display was removed. Home was inspected in the running desktop browser. | Full route, mobile, contrast, keyboard, and reduced-motion audit remains. |
| [ ] | P0-HOME-01 | Refine the full-bleed hero and responsive navigation. | TESTED | Home rendered in Brave on desktop; hero content, navigation, two slides, search, attribution, and controls were visible. | Mobile widths and all navigation routes were not audited. |
| [ ] | P0-HOME-02 | Improve real destination galleries and controls. | TESTED | Desktop home renders real catalogue records; featured carousel displays the available set. Coverflow right-arrow changed the centered destination. Seasonal gallery now sizes three real December records across the content width. | Autoplay timing, drag/swipe, pause, and reduced-motion were not each exercised. Catalog has 12 published attractions and only 3 December seasonal records. |
| [ ] | P0-HOME-03 | Expand seasonal recommendations from verified worldwide data only. | BLOCKED | Existing December endpoint returns 3 catalogue records. | No trusted, licensed global seasonal dataset is wired in. No records were invented or duplicated. |
| [ ] | P0-EXP-01 | Verify worldwide destination search and autocomplete. | IN_PROGRESS | Geoapify autocomplete/search integration remains in `ExplorePage.tsx` and catalog services. | Current live quota/rate behavior was not fully verified; the trip detail browser view showed Geoapify rate-limit messaging for recommendations. |
| [x] | P0-PLAN-01 | Allow a custom optional total-trip budget. | TESTED | `PlannerPage.tsx` accepts a formatted VND amount, has no preset/default tier, validates safe integer input, and shows a clear optional total-trip target. Typecheck and web export pass. | Live AI generation with this value remains unverified. |
| [x] | P0-PLAN-02 | Remove the arbitrary 12-interest limit. | TESTED | UI accepts catalog interests; request DTO permits up to 100 IDs. Backend tests pass. | Full Gemini flow is not live-verified. |
| [ ] | P0-PLAN-03 | Verify candidate selection and Gemini-generated itinerary quality. | BLOCKED | Fixed the known `LinkedHashMap.pollFirstEntry()` candidate error; Maven unit/security tests pass. | No live Gemini request or authenticated generation run was performed. |
| [ ] | P0-TRIP-01 | Improve trip imagery and itinerary activity presentation. | IMPLEMENTED | Trip response includes optional photo URL/alt text from existing place-image catalog; UI does not invent photos when a licensed/catalog image is unavailable. | Database-backed photo joins and full detail interaction were not integration-tested. |
| [ ] | P0-TRIP-02 | Verify trip map and routing. | IMPLEMENTED | Existing MapLibre/Geoapify map and routing components remain in place. | No live trip route/map request was verified in this pass. |
| [ ] | P0-TRIP-03 | Use real hotel, restaurant, and activity suggestions. | IN_PROGRESS | Trip detail uses provider-backed places and now surfaces provider rate-limit messages. | Live browser view showed Geoapify quota/rate limit; no reliable suggestions were returned during that check. |
| [ ] | P0-TRIP-04 | Verify AI save, reload, and My Trips detail. | BLOCKED | Save/detail UI and API integration remain in source. | No test trip was written to Supabase or reloaded. The permitted test inbox was not supplied in this work. |
| [ ] | P0-WEATHER-01 | Verify current, hourly, and daily weather. | IMPLEMENTED | Open-Meteo-based weather UI and error/retry states exist; 7 weather unit tests pass. | No live weather request or mobile layout audit was made. |
| [ ] | P0-API-01 | Check browser errors and key flows across desktop and mobile. | IN_PROGRESS | Desktop homepage and one trip-detail state inspected. | Not a full route smoke test; mobile and all API status codes remain unchecked. |
| [x] | P0-BE-01 | Run backend tests without applying migrations. | TESTED | `mvn.cmd test`: 50 tests, 23 passed, 27 database integration tests skipped, 0 failures/errors. | Skipped tests require database integration; this does not prove Supabase runtime grants or writes. |
| [x] | P0-FE-01 | Run frontend static and web checks. | TESTED | `npm run typecheck`, 7 weather tests, and Expo Web export all passed after changes. | Build output contains harmless Node module-type and color-environment warnings. |

## P1 — defense readiness

| Done | Task ID | Task | Status | Remaining limit |
|---|---|---|---|---|
| [ ] | P1-TRIP-01 | Real hotel/transport planning without implying a booking. | TODO | No booking provider exists; Geoapify rate-limit observed. |
| [ ] | P1-BUDGET-01 | Persist expense categories and remaining budget only if current APIs/schema support it. | BLOCKED | V009 and DB state are outside current approval; no DB changes made. |
| [ ] | P1-PROGRESS-01 | Persist visit completion/journal only if current schema supports it. | TODO | Persistence not verified. |
| [ ] | P1-SHARE-01 | Safe sharing/PDF using existing trip ownership rules. | TODO | Access-control review and implementation remain. |
| [ ] | P1-DATA-01 | Prepare a deduplicating, rate-limited open-data import with source/license tracking. | TODO | No data source plan or importer was run. |
| [ ] | P1-RESP-01 | Complete responsive, accessibility, and performance audit. | TODO | Desktop Home only was visually inspected. |

## P2 — after core demo

| Done | Task ID | Task | Status | Remaining limit |
|---|---|---|---|---|
| [ ] | P2-DATA-01 | Grow the international catalogue from verified open data. | BLOCKED | Current catalogue is small (12 published attractions observed); do not fabricate or import to shared DB without source review and separate approval. |
| [ ] | P2-MIG-01 | Review migration scope/dependencies before any separate migration approval. | TODO | No migration was run. V006–V010 remain out of scope. |
| [ ] | P2-CACHE-01 | Review provider caching, quotas, and retry behavior. | IN_PROGRESS | Geoapify quota response is visible; Gemini and live weather quota behavior not checked. |
| [ ] | P2-DOC-01 | Keep functional report, demo checklist, and UI handoff current. | TESTED | Updated alongside this checklist on 2026-12-14. |

## Safety boundary

- No database migration, reset, Flyway history repair, data import, or shared-database write was performed.
- No credentials, API keys, `.env` values, or SMTP secrets are included in this report.
- No bulk email was sent. Email notifications remain off; V005.3 remains pending.
- Do not represent missing photos, ratings, prices, opening hours, weather, routes, or booking confirmations as real data.
