# ADVokatvia Premium Legal Bento

## Soft Depth UI v1.1

Use `.ui-button` for button-style actions. Component styles live in [bento.css](assets/bento.css), and visual tokens in [design-tokens.css](assets/design-tokens.css).

| Variant | Surface | Use |
| --- | --- | --- |
| Primary | `--button-primary-gradient`, `--button-primary-border`, `--button-primary-shadow` | Booking, submission and next step |
| Secondary | `--button-secondary-gradient`, cold border and `--button-light-shadow` | Supporting actions on light surfaces |
| Outline | Transparent, 1 px primary border | Lower-priority actions on light surfaces |
| Soft | `--button-soft-gradient`, light border and shadow | Supporting functional actions |
| Inverse | Secondary gradient, navy text | Actions on dark surfaces |
| Tertiary | Transparent, no shadow | Links, navigation and utility controls |

The primary gradient runs from #316E96 through #215A86 and #123B65 to #0B2948, with white content. Secondary runs from #FFFFFF through #F6F8FB to #EAF1F8. Soft runs from #EAF1F8 to #DCE9F7. Secondary, Outline and Soft use #123B65 text. Inverse uses #0B213A. Preserve official social icons and keep informational cards and FAQ controls separate from CTA styling.

Standard minimum height is 52 px with 24 px horizontal padding. Compact is 44 px with 16 px padding. Width is content-driven or 100% with `.ui-button--full`. Use a 999 px radius, a 1 px border, Inter 16/600 with 1.25 line height, centered content and a 12 px gap. SVG icons are 20 px with 2 px strokes. Navigation, icon-only social controls and responsive multi-line actions retain their existing geometry.

Hover uses a 7% white overlay, a cold shadow and a 1 px lift for filled variants over 180 ms. Directional arrows travel 4 px. Active uses a 12% navy overlay, reduced shadow and scale .97 over 100 ms. Focus uses a 2 px outline offset by 3 px; use white on dark surfaces. Disabled buttons use muted colors and no gradient or shadow. Set `aria-busy="true"` only during an asynchronous operation; the centered 20 px indicator overlays the existing content to preserve dimensions. The caller must manage submission and duplicate activation. Reduced motion disables movement and spinner rotation.
