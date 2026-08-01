# RCYC Pickleball frontend guide

Every frontend task must consult this guide. The aesthetic is quiet editorial hospitality: white space, charcoal typography, fine rules, spacious composition and powder-blue operational highlights. Maritime character comes through rhythm, language and restrained color—not anchors, ropes or decorative clichés. The signature gesture is an editorial date rail paired with precise operational cards.

Values in `packages/design-system/tokens.css` are mandatory CSS custom properties. The approved core palette is RCYC Powder Blue `#C7DDF3`, RCYC Charcoal `#1C1C1C`, and White `#FFFFFF`. Functional status colors are permitted only where meaning requires them. Display typography uses Big Caslon; interface typography uses Mulish. Until the licensed Big Caslon webfont is supplied, the declared fallback stack may render. Official logo files live in `brand-assets/logos/`.

## Reference direction

The approved tender-status interface is the primary visual reference. Use its system rather than copying a single screen:

- Editorial Big Caslon titles are left aligned, large, regular weight, and tightly led.
- Short italic serif overlines may introduce location, day, or voyage context.
- Mulish carries navigation, timestamps, controls, metadata, and operational copy.
- Layouts use strong left alignment, generous blank space, and thin horizontal rules.
- Powder blue appears as a full-width information or selected-state band, not as a decorative gradient.
- Operational rows are flat, edge-to-edge, and separated by hairlines. Avoid floating card grids when a structured list communicates better.
- Serif numerals may highlight courts, scores, rounds, dates, or other premium data points.
- Corners are square. Shadows are absent by default and reserved only for modal layers.
- Header and navigation treatments stay quiet, compact, and typographic.
- The official logo must retain its proportions, clear space, and approved dark/reverse variant.

## Type and layout

Display titles use the serif stack at `--text-2xl`, regular weight and .92–1 line-height. Page titles are 1.75rem serif; section and card headings use body font, 600 weight. Labels/navigation are .75–.875rem with modest tracking. Data values may use large serif numerals. Body copy is 1rem/1.55; supporting copy is .875rem/1.5. Guest layouts are editorial and mobile-first; admin layouts use a 248px sidebar and denser 12-column content grid.

Administration interfaces must not render functional text below 11px. Table status and action text uses at least 12px and is vertically centered. Display headings remain editorial but must not overpower operational content; administration page titles are capped at 72px on large screens. Every enabled button uses a pointer cursor; disabled buttons use a not-allowed cursor.

Spacing uses only `--space-*`; corners are square. Buttons are at least `--touch-target`, primary charcoal filled, secondary transparent with a hairline. Cards use white or powder blue, one-pixel borders, and no default shadow. Inputs have persistent labels and visible focus rings. Status badges always include text, not color alone. Tables retain semantic markup and become labeled rows when narrow. Dialogs trap focus; drawers are reserved for contextual work. Toasts announce via `aria-live` and never replace inline recovery.

All consequential confirmations use the shared `ConfirmationModal` component. Browser-native `confirm()` and `alert()` dialogs are not permitted. The modal uses an editorial heading, powder-blue context band, explicit consequence text, Cancel-first focus, Escape handling, loading protection, and an error region. Destructive confirmation buttons use the functional error color and must name the action clearly.

All directional navigation uses the shared `ArrowIcon` SVG. Forward actions use its default direction; back actions use the same SVG rotated 180 degrees. Unicode arrow characters and one-off arrow drawings are not permitted.

Programme cards prioritize date/time, title, venue, capacity and explicit registration state. Match cards show participants, status and score hierarchy. Score entry validates each game inline. Brackets use round tabs and match cards on mobile, columns on desktop. Empty states state what happened and the next action; loading uses stable reserved space; errors use calm language and retry.

## Interaction and responsive rules

Hover adds a subtle border/translate change; focus uses `--focus-ring`; disabled controls retain legible labels. Destructive actions require a reason and confirmation. Optimistic display is allowed only for reversible preferences—never registration, publishing, attendance or scores. Motion uses `--duration-fast`/`--duration` and `--ease`, confirms transitions, and is removed under `prefers-reduced-motion`.

Small webviews (320–389px) use 16px gutters; standard mobile 20px; tablets 32px. Bottom navigation remains within safe areas and touch targets are 44px. Admin becomes a compact rail below 1100px and a top/drawer navigation below 820px. Content maxes at `--container`; large screens add whitespace, not oversized controls. No hover-only actions or horizontal page overflow are permitted.

Desktop administration uses a fixed-height application shell. The sidebar and header remain stationary; scrolling occurs only inside the main content region. Page-title sections should be content-led rather than viewport-filling, normally 210–230px high, so primary operational content remains visible without excessive blank space.
