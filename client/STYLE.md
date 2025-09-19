# Style Guide

## Brand Identity
- **Primary tone**: Forward-looking, collaborative, and concise. Copy favors active voice and keeps technical explanations approachable for builders.
- **Visual personality**: Clean layouts with bold color accents, generous negative space, and clear hierarchy. Contrast should support accessibility (WCAG AA or better).

## Color System
| Role | Token | Hex | Usage |
| --- | --- | --- | --- |
| Primary | `--true-blue` | `#0063DD` | Brand highlights, primary buttons, focused links, key icons |
| Secondary | `--dark-pastel-green` | `#28AF31` | Success states, secondary actions, positive status badges |
| Accent | `--yellow` | `#F8FF3C` | Attention callouts, notification highlights, loading indicators |
| Surface | `--white-smoke` | `#F2F2F2` | App backgrounds, cards, neutral dividers |
| Text/Base | `--raisin-black` | `#292829` | Default text, icons, high-contrast UI chrome |

### Color Usage Notes
- Pair the primary blue with white or light surfaces to maintain legibility (minimum contrast ratio 4.5:1 for text).
- Reserve yellow for targeted emphasis; limit large fills to avoid visual fatigue.
- Green should only signal completion or positive outcomes to keep semantic meaning consistent.
- Surfaces require subtle shadows or 1px borders in `#E2E2E2` (derived from white-smoke) to stay distinct on large screens.

## Typography
- **Primary font**: `"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- **Scale**:
  - Display: 48 / 56 / 600
  - Heading 1: 32 / 40 / 600
  - Heading 2: 24 / 32 / 600
  - Heading 3: 20 / 28 / 600
  - Body: 16 / 24 / 400
  - Small: 14 / 20 / 500
- **Guidelines**:
  - Use consistent letter spacing (tight for headings, default for body).
  - Limit body paragraphs to 70 characters per line for readability.
  - Apply `text-transform: uppercase` sparingly (e.g., navigation labels).

## Spacing & Layout
- Base spacing unit: `8px`.
- Grid: 12-column responsive grid with 24px gutters on desktop, collapsing to a stacked flow on mobile.
- Components maintain a minimum 16px internal padding and 24px margin between major sections.
- Rounded corners: 12px for cards, 999px for pills, 4px for buttons.

## Components
- **Buttons**:
  - Primary: Blue background, white text, 16px horizontal padding, 48px min height.
  - Secondary: White background, blue border (1px), blue text.
  - Success: Green background for confirmation actions only.
- **Cards**: White-smoke background, 12px radius, subtle shadow (`0 2px 8px rgba(0, 0, 0, 0.06)`), optional header divider (`1px solid rgba(41, 40, 41, 0.08)`).
- **Inputs**: White background, 1px solid `rgba(41, 40, 41, 0.12)`, focus ring `0 0 0 3px rgba(0, 99, 221, 0.15)`.

## Interaction States
- Hover states brighten primary blue by 8% (`#0A6FFF`), active states darken by 8% (`#0053BB`).
- Disabled elements reduce opacity to 40% and remove shadows.
- Focus indicators must be at least 2px wide and contrast against both dark and light backgrounds.

## Iconography & Imagery
- Icons use the same stroke weight across the system (prefer 1.5px). Fill icons reserve the primary blue for emphasis.
- Imagery should incorporate diagonal motion or gradients derived from primary blue to reinforce brand energy.

## Accessibility
- Maintain minimum 4.5:1 contrast for text against backgrounds; aim for 3:1 for large text (≥24px).
- Provide alternative text for all scenes or animations (see UnicornScene `altText` usage).
- Motion should be toggleable; respect `prefers-reduced-motion` by disabling non-essential animations.

## CSS Variables Reference
```css
:root {
  --true-blue: #0063ddff;
  --dark-pastel-green: #28af31ff;
  --yellow: #f8ff3cff;
  --white-smoke: #f2f2f2ff;
  --raisin-black: #292829ff;
}
```