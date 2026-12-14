# TripMind image asset inventory

## Homepage hero

The current carousel contains two slides, and only these two slides:

| Slide | Local asset | Subject | Credit |
| --- | --- | --- | --- |
| 1 | `frontend-user/src/assets/catalog/ha-long.jpg` | Vịnh Hạ Long | Vyacheslav Argenberg, CC BY 4.0; source and license link in `catalogPhotos.ts` |
| 2 | `frontend-user/src/assets/trang-an-hero.jpg` | Green river and limestone landscape at Tràng An | Existing AI illustration; labeled `Ảnh minh họa AI` in the hero |

The carousel now contains only the two images the user selected: the credited Hạ Long photograph and the existing Tràng An illustration. The previous Tràng An boats/bridge catalog photo is no longer used in the hero carousel. The carousel preserves Hạ Long's source/license credit, labels the Tràng An illustration as AI, and keeps automatic rotation. The Ha Giang artwork showing a backpacker remains outside the hero carousel.

## Curated destination catalog

`frontend-user/src/features/catalog/catalogPhotos.ts` is the source registry for the local Commons files under `frontend-user/src/assets/catalog/`. Each entry has the depicted place, author, source page and license URI. Components show attribution where a licensed local asset is rendered. Current curated destinations are: Củ Chi, Đà Lạt, Đà Nẵng, Hà Giang, Hạ Long, Hà Nội, Hội An, Huế, Nha Trang, Phú Quốc, Sa Pa and Tràng An.

## Shared Destination Image Resolver

`frontend-user/src/features/catalog/DestinationImage.tsx` resolves existing trip covers and API photos first, then a verified exact local catalog image, then an exact Wikimedia article image. If there is no exact article image, it may use a photo attached to the exact country article and explicitly label it as a regional illustration. Wikimedia image metadata is checked for HTTPS URL and license, credited with author/license, cached in memory and (on web) local storage, and negative lookups are cached for six hours. Requests are serialized and throttled. Broken URLs trigger the next allowed source. An unverified city never receives an image from an unrelated country; when all sources fail, the component shows a designed notice rather than a false destination photo.

The resolver is used by homepage recommendation/season cards, editorial catalog cards, global Geoapify result cards, AI preview activities, trip cards and detail hero/activity cards, hotel/food suggestions, and map fallback. New worldwide destinations may depend on Wikipedia/Wikimedia availability and cross-origin API access; the no-image notice is the honest fallback when no licensed image can be verified.

## Image and map attribution

- Wikimedia page and file links are exposed alongside remote image credits; country-level images are labeled `Ảnh minh họa khu vực`.
- Geoapify result cards preserve the existing Geoapify attribution shown with search results.
- Map fallback uses the same destination resolver and displays the existing map-unavailable notice and directions link; it does not draw a fake map.
- AI-generated/decorative local artwork is not relabeled as a real place photograph.
