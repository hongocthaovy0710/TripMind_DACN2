# TripMind design system

## Brand direction

Premium editorial travel with cinematic landscape photography, calm content panels, clear navigation, and one warm accent for primary actions. The product remains Vietnamese-first and keeps the existing TripMind brand.

## Color tokens

| Token | Value | Use |
| --- | --- | --- |
| Primary | `#087F8C` | Main actions, links, selected controls |
| Primary hover | `#066873` | Hover and pressed states |
| Deep navy | `#102B35` | Hero panels, headings, footer |
| Secondary navy | `#174652` | Layered dark surfaces |
| Accent | `#E7C99A` | Warm CTA and active details |
| Canvas | `#FAF9F6` | Page background |
| Surface | `#FFFFFF` | Cards, forms, controls |
| Ink | `#17212B` | Body text |
| Muted ink | `#64748B` | Secondary information |
| Border | `#DCE3E3` | Input and card boundaries |
| Soft teal | `#EAF4F5` | Selected and quiet panels |

Tokens live in `frontend-user/src/theme.ts`; shared controls consume these values.

## Typography

- UI and Vietnamese text: Be Vietnam Pro, bundled with the app.
- Editorial display headings: bundled Playfair Display, regular and italic weights.
- The prompt requested Lora. Its Expo font package could not be fetched from npm in this environment (`EACCES`), so Playfair Display remains the local fallback. The app has no runtime Google Fonts dependency.
- Use concise body copy, comfortable line height, and hierarchy through size and weight instead of excessive all-caps text.

## Layout and interaction

- Shared content container: max width 1440 px, centered; narrower layouts keep responsive side padding.
- Compact layouts: one column, wrap controls, preserve touch targets and horizontal forecast scrolling.
- Cards: white surface, subtle border, 16–24 px radius; avoid heavy shadows.
- Hero: full-bleed image with legible gradient overlay; white text and champagne accent CTA. On Home the navigation is transparent above the hero and returns to a light surface after scrolling.
- Focus: visible high-contrast outline from the shared `Control` component.
- Motion: 7-second homepage carousel, 900 ms crossfade, gentle image zoom, pause control and hidden-tab pause; honor reduced-motion preferences. Seasonal cards fade in when the selected month changes.
- Errors and loading: state messages stay visible and include retry where available.

## Shared patterns

- `ResponsiveContainer` for centered page width.
- `Control`, `ActionLink`, and `AppIcon` for consistent interactions.
- `EditorialHeading`, `EditorialPhoto`, and `PlaceStory` for catalogue imagery and cards.
- `CatalogMessage` for shared loading/error/empty feedback.
- `GeoapifyAttribution` for search results supplied through Geoapify/OpenStreetMap.
