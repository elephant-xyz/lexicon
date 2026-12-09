---
name: Elephant Lexicon
description: The elephant.xyz visual system, compiled from the live home page for use in the lexicon viewer.
colors:
  green: "#2be786"
  espresso: "#423e3e"
  paper: "#fffdfa"
  mist: "#f5f5f5"
  white: "#ffffff"
  muted: "#6a6666"
  card-ink: "#6f6a6a"
  line: "#d8d4d0"
  line-soft: "#ece9e5"
  mint: "#ccf7d7"
  tag-ink: "#68706c"
  nav-glass: "rgba(35, 32, 32, 0.72)"
  on-espresso-soft: "rgba(255, 255, 255, 0.72)"
typography:
  display:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "clamp(46px, 5.6vw, 78px)"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.004em"
  headline:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "clamp(36px, 4.2vw, 56px)"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.004em"
  statement:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "clamp(24px, 3.2vw, 46px)"
    fontWeight: 600
    lineHeight: 1.03
    letterSpacing: "0.01em"
  title:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "clamp(24px, 2.2vw, 31px)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "0"
  lede:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "clamp(17px, 1.45vw, 20px)"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0"
  body:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    letterSpacing: "0"
  label:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.004em"
  button:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    letterSpacing: "0.01em"
  eyebrow:
    fontFamily: "'Neue Elephant', Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 800
    letterSpacing: "0.16em"
  meta:
    fontFamily: "Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0"
  numeral:
    fontFamily: "'Bebas Neue', ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
    fontSize: "clamp(70px, 11vw, 168px)"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.04em"
rounded:
  tag: "7px"
  media: "8px"
  menu: "12px"
  card: "14px"
  pill: "999px"
spacing:
  gutter: "24px"
  gap: "20px"
  card: "28px"
  section: "72px"
  hero: "104px"
components:
  button-primary:
    backgroundColor: "{colors.green}"
    textColor: "{colors.espresso}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 52px"
    height: "52px"
  button-primary-nav:
    backgroundColor: "{colors.green}"
    textColor: "{colors.espresso}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "48px"
    width: "168px"
  button-primary-hero:
    backgroundColor: "{colors.green}"
    textColor: "{colors.espresso}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 56px 0 30px"
    height: "54px"
  nav-bar:
    backgroundColor: "{colors.nav-glass}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    padding: "14px 24px"
    height: "77px"
  announcement-bar:
    backgroundColor: "{colors.green}"
    textColor: "{colors.espresso}"
    padding: "9px 24px"
    height: "42px"
  card-content:
    backgroundColor: "{colors.white}"
    textColor: "{colors.espresso}"
    rounded: "{rounded.card}"
    padding: "28px"
  card-choice:
    backgroundColor: "{colors.white}"
    textColor: "{colors.espresso}"
    rounded: "{rounded.card}"
    padding: "28px 44px 24px"
  tag:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.tag-ink}"
    rounded: "{rounded.tag}"
    padding: "6px 13px"
  link-arrow:
    textColor: "{colors.espresso}"
    typography: "{typography.button}"
  link-arrow-hover:
    textColor: "{colors.green}"
  footer-block:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.white}"
    rounded: "{rounded.media}"
    padding: "80px 64px 56px"
  flip-digit:
    backgroundColor: "{colors.white}"
    textColor: "{colors.green}"
    typography: "{typography.numeral}"
    rounded: "{rounded.card}"
---

# Design System: Elephant Lexicon

## Overview

**Creative North Star: "The Public Ledger"**

Elephant presents data the way a public record does: plainly, heavily set, with no ornament between the reader and the fact. The page is warm paper, the ink is espresso, and a single acid green marks what is verified or actionable. Headlines are large, bold and tightly leaded; everything else stays quiet so the numbers and names carry the page.

The system is flat. Depth comes from full-width bands that change ground (espresso, paper, mist, white) and from thin warm-grey borders on white cards, not from shadows. Corners are soft on containers and fully round on actions. Motion is small and quick: an arrow that nudges forward, an underline that draws in.

This file was compiled from the live home page of elephant.xyz on 2026-12-09 (its single stylesheet plus computed styles at 1440px and 390px). It records that page only. The home page is a marketing page, so it defines no tables, form inputs, code blocks or dense lists; those are listed under Components as not defined by the source.

**Key Characteristics:**
- Warm paper ground with espresso ink; espresso bands for the hero, navigation and footer.
- One accent, acid green, used as a fill for actions and as a signal on espresso.
- One grotesk family in three weights (400, 600, 800), with very large, tight display type.
- Flat surfaces: 1px warm borders, no card or button shadows.
- Pill-shaped actions that always end in an arrow.

## Colors

A warm near-monochrome (paper, mist, espresso) carrying a single saturated green.

### Primary
- **Signal Green** (`green`, #2be786): fill for every primary action pill, the announcement bar and the mobile menu button; text colour for eyebrows, flip-counter digits and one accent phrase on espresso or in a display headline. Text on a green fill is always espresso (6.47:1).

### Neutral
- **Espresso** (`espresso`, #423e3e): all primary text on light grounds (10.39:1 on paper), and the ground of the hero band and footer block.
- **Paper** (`paper`, #fffdfa): the default page ground.
- **Mist** (`mist`, #f5f5f5): the ground of a band that holds white cards.
- **White** (`white`, #ffffff): card surfaces, flip-counter tiles, and all primary text on espresso (10.55:1).
- **Muted** (`muted`, #6a6666): secondary text on paper, such as the lede under a headline (5.58:1).
- **Card Ink** (`card-ink`, #6f6a6a): secondary text inside white cards (meta lines, card descriptions).
- **Line** (`line`, #d8d4d0): the 1px border of a card that sits on white.
- **Soft Line** (`line-soft`, #ece9e5): the 1px border of a card that sits on mist.
- **Mint** (`mint`, #ccf7d7): the tag fill and small separators. The site's tag uses the near-identical literal #cff6df.
- **Tag Ink** (`tag-ink`, #68706c): text on a mint tag.
- **Nav Glass** (`nav-glass`): the translucent dark fill of the fixed navigation bar, used with a 16px backdrop blur.
- **Soft White** (`on-espresso-soft`): secondary text on espresso, such as the hero's supporting line. Navigation links sit slightly brighter at 78% white.

### Dark scheme (in this repo)
The home page has no dark scheme; this one is built from its own dark tones. It follows the system setting until the reader uses the switch at the right end of the header, which pins light or dark (kept in `localStorage`; choosing what the system already shows goes back to following it). Each token in `src/index.css` is one `light-dark(light, dark)` value.
- **Dark Roast** (#232020): the page ground. It is the site's Nav Glass tone made opaque, so the espresso header (#423e3e, unchanged) still reads as a band above it.
- **Surfaces**: card #2a2727, mist's counterpart #322e2e (chips, code blocks, hover rows).
- **Ink**: #f5f2ee for text (14.49:1 on the ground), #b8b2ad for secondary text (7.71:1).
- **Lines**: #4d4747 (`line`), #383434 (`line-soft`).
- **Green**: the fill is unchanged, with espresso text on it. Mint inverts: a deep green fill (#1f4d38) with mint ink (#ccf7d7, 8.2:1) for tags, search matches and the current sidebar entry.
- **JSON tokens**: string #7ddcae, number #f2a56f, literal #f291b2, all above 6:1 on #322e2e.
- **The search in the header** becomes a dark well (card on espresso) with light ink.
- **The switch**: a 44 by 24px pill track (the header's ink at 25%) with a 20px white thumb that carries a sun or a moon. The state is the thumb's position and icon, never a colour, so green stays reserved for actions.

### Named Rules
**The One Green Rule.** Green is the only accent. It fills the primary action in a band, or it colours a short signal on espresso. It never colours body-size text on paper, mist or white, where it measures 1.61:1. At rest, the site sets green text on a light ground exactly once, for a two-word phrase in the 78px display headline.

**The Espresso Ink Rule.** Text on green, paper, mist and white is espresso, not black. Black (#111) appears once on the home page and is not part of the system.

## Typography

**Display Font:** Neue Elephant (with Arial, sans-serif). The site self-hosts it as three files, `neue-roman`, `neue-medium` and `neue-bold`, mapped to weights 400, 600 and 800. This repo already loads the matching grotesk as `neue-haas-grotesk-display` from Adobe Fonts (`--font-family-primary`); use that stack here.
**Body Font:** the same family.
**Label/Mono Font:** Bebas Neue for flip-counter numerals only. Arial is used for syndicated card content (article excerpts, dates, partner names).

**Character:** One heavy neo-grotesk does all the work. Hierarchy comes from size and weight, never from a second typeface or from colour.

### Hierarchy
- **Display** (800, clamp(46px, 5.6vw, 78px), 1.04, -0.004em): the page's main headline on paper, max width 940px, balanced wrapping. 40px on phones.
- **Headline** (800, clamp(36px, 4.2vw, 56px), 1.04): section headings. One section uses a fixed 48px at 1.08.
- **Statement** (600, clamp(24px, 3.2vw, 46px), 1.03, 0.01em): the sentence under the flip counter, white on espresso, max width 760px. A heavier 800 variant at clamp(28px, 2.8vw, 38px) sets two-line closing statements, with the second line in muted.
- **Title** (800, clamp(24px, 2.2vw, 31px), 1.08): card headings.
- **Lede** (400, clamp(17px, 1.45vw, 20px), 1.5 to 1.55): the supporting paragraph under a headline, in muted, max width 620px, balanced wrapping.
- **Body** (400, 16px): default text, including footer links and copyright. Card descriptions run larger, at 21px with 1.13 line height.
- **Label** (600, 14px, 0.004em): navigation links.
- **Button** (800, 15px, 0.01em): action pills and arrow links. The navigation pill uses 14px.
- **Eyebrow** (800, 13px, 0.16em, uppercase): a short green line above a hero number or headline on espresso.
- **Meta** (Arial 600, 13px): date and author lines on cards.
- **Numeral** (Bebas Neue, clamp(70px, 11vw, 168px), 0.04em, tabular figures): flip-counter digits.

### Named Rules
**The Three Weights Rule.** Only 400, 600 and 800 exist as font files. The stylesheet asks for 500 and 700 in places; they render as 400 and 800. Specify 400, 600 or 800 directly.

**In this repo.** The Adobe Fonts kit loaded in `index.html` carries `neue-haas-grotesk-display` at 500, 600 and 700 only. Map the site's weights one step inward: 400 becomes 500 (Tailwind `font-normal` resolves to it), 600 stays 600 (`font-semibold`), 800 becomes 700 (`font-bold`). The implemented tokens live in `src/index.css`.

**The Tight Headline Rule.** Display and headline line height stays between 1.03 and 1.08, with tracking at zero or slightly negative. Wide tracking (0.14em and up) is reserved for uppercase eyebrows of 13px or less.

## Layout

A single centred column inside full-width bands. Each band sets its own ground and holds one idea: a hero number, a headline with a lede, a row of cards, a pair of choices.

- **Band order on the home page:** espresso hero at full viewport height (100svh), paper, mist, white, then the espresso footer block.
- **Content widths:** 1320px for the navigation row, 1180px for hero copy and card grids, 940px for a display headline, 820px for a section header, 760px for a statement, 620px for a lede.
- **Band padding:** 64 to 72px above and 80 to 88px below, with 24px side gutters. The paper hero uses 104px above and 88px below with 32px sides.
- **Card grids:** three equal columns with a 20px gap for content cards; two columns of 280 to 390px with a 28px gap for choice cards, centred.
- **Alignment:** hero copy and section headers are centred. Text inside content cards is left-aligned; text inside choice cards is centred.
- **Fixed header:** a 42px green announcement bar above a 77px glass navigation bar, 119px in total. Content beneath must clear it.
- **Breakpoints:** 1024px (card gaps tighten to 14px, card padding to 20px) and 760px.
- **Below 760px:**
  - Side gutters drop to 12 to 20px.
  - The three-card row becomes a horizontal scroll-snap strip with cards 82vw wide.
  - The two choice cards stack in one column with an 18px gap.
  - Navigation links move into a dropdown opened by a green pill menu button, and the navigation action pill is hidden.
  - The hero action pill goes full width up to 260px.
  - The footer loses its margin and radius and stacks vertically.

## Elevation & Depth

Flat. Cards, buttons, tiles and bands carry no shadow at rest or on hover; the flip-counter tiles set `box-shadow: none` explicitly. Depth is conveyed three ways: a change of band ground, a 1px warm border around white cards, and the translucent navigation bar blurring whatever scrolls beneath it.

### Shadow Vocabulary
- **Menu drop** (`box-shadow: 0 18px 40px rgba(0, 0, 0, 0.36)`): the mobile navigation dropdown only, which floats over page content.

### Named Rules
**The Band Rule.** To separate two groups, change the ground or draw a 1px line. Do not add a shadow.

## Shapes

Two shapes do nearly everything: the pill and the soft rectangle.

- **Pill** (999px): every action, plus the mobile menu button.
- **Card** (14px): white cards and flip-counter tiles (the tiles scale from 8px to 14px with the viewport).
- **Media** (8px): images inside cards, and the footer block.
- **Tag** (7px): the mint tag.
- **Menu** (12px): the mobile navigation dropdown.
- **Borders:** 1px solid, in `line` on white and `line-soft` on mist. The navigation bar has a 1px bottom border of white at 6%.
- **The inset footer:** the footer is not a full-bleed band. It is an espresso block with 24px of page showing on three sides and 8px corners.
- **The hinge line:** each flip-counter tile is crossed at its midpoint by a 2px espresso line.

## Components

### Buttons
One action style, in three sizes. There is no secondary or ghost button on the home page.
- **Shape:** pill (999px), no border, no shadow.
- **Primary:** green fill, espresso label at 15px and weight 800, centred, with an arrow (→) pinned 14 to 24px from the right edge (22px on the standard 52px pill). Heights and minimum widths: 48px by 168px in the navigation bar, 52px by 240 to 280px in cards and the footer, 54px by 210px in the hero.
- **Hover / Focus:** the fill does not change. The arrow moves 3px to the right over 0.18s (2px in the navigation bar, where the pill also rises 1px).
- **Phone:** the hero pill spans the column up to 260px.

### Arrow Links
The text-only action inside a content card.
- **Style:** espresso, 15px, weight 800, followed by an arrow with an 8px gap, pinned to the bottom of the card.
- **Hover / Focus:** the text turns green and the arrow moves 3px right over 0.18s. This is on a white card at 15px; see the One Green Rule before reusing it.

### Tags
- **Style:** mint fill, tag-ink text at 21px and weight 400, 6px by 13px padding, 7px corners. One per card, directly under the title, naming the card's distinguishing quality.

### Eyebrow
- **Style:** green, 13px, weight 800, uppercase, 0.16em tracking, 36px above the element it introduces. Used on espresso.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** white.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px, `line-soft` on a mist band and `line` on a white band.
- **Content card:** 28px padding, left-aligned. From top to bottom: a 3:2 image with 8px corners, a meta line, a title, a description, and an arrow link pinned to the bottom. Minimum height 360px.
- **Choice card:** 28px top, 44px sides, 24px bottom, centred. A title, a tag, a description, and a primary pill. Minimum height 370px.

### Navigation
- **Bar:** fixed below the announcement bar, 77px tall, nav-glass fill with `backdrop-filter: blur(16px) saturate(140%)` and a 1px bottom border of white at 6%.
- **Brand:** a 32px white elephant mark with the lowercase wordmark at 18px, weight 800, 12px apart.
- **Links:** 14px, weight 600, white at 78%, 32px apart. On hover, focus or the current page the text goes to full white and a 1px green underline, 7px below the text, scales in from the centre over 0.22s.
- **Action:** one primary pill at the far right.
- **Phone:** links move into a dropdown with 12px corners, a near-black translucent fill and the menu drop shadow. It opens over 0.22s and closes over 0.16s. The trigger is a 44px by 36px green pill with two espresso bars that cross into an X.

### Announcement Bar
- **Style:** fixed at the very top, 42px, green fill, espresso text at 14px, centred, with one bold inline link ending in an arrow. On phones it drops to 40px and 11.5px and swaps to a shorter message.

### Flip Counter (signature)
The home page hero shows a statistic as a row of split-flap tiles.
- **Tile:** white, corners 8 to 14px, width clamp(66px, 10.2vw, 152px), height clamp(88px, 12.8vw, 196px), tiles 7 to 16px apart.
- **Digit:** green Bebas Neue filling the tile, tabular figures.
- **Detail:** a 2px espresso hinge line across the middle and a faint white gradient over the top half.
- **Context:** a green eyebrow above naming the place, a white statement below completing the sentence.

### Footer Block
- **Style:** an inset espresso block (see Shapes) with 80px top, 64px side and 56px bottom padding, minimum height 476px.
- **Content:** the mark at 110px with the wordmark at 84px, a two-line 43px statement whose second line is green, a right-aligned short statement with a primary pill, then copyright and links at 16px in a light warm grey.

### Not defined by the source
The home page contains none of the following, so this file sets no rules for them: tables, text inputs and selects, search fields, code and monospaced text, accordions or disclosure rows, breadcrumbs, tabs, tooltips, empty and error states, and focus rings. The site removes the default focus outline on its links and pills; this repo keeps its own visible focus ring.

## Do's and Don'ts

### Do:
- **Do** set content on paper (#fffdfa), mist (#f5f5f5) or white, with espresso text. Reserve espresso grounds for the hero band, the navigation bar and the footer block.
- **Do** use green as a fill with espresso text on it, or as a short signal on espresso.
- **Do** give every primary action the pill shape and a trailing arrow that nudges right on hover.
- **Do** separate groups with a change of band ground or a 1px `line` / `line-soft` border.
- **Do** keep headlines at weight 800 with line height between 1.03 and 1.08, and supporting text at 400 in muted.
- **Do** use 14px corners for cards and 8px for media inside them.
- **Do** keep hover motion to 0.18s and 1 to 3px of travel, and remove it under `prefers-reduced-motion`.

### Don't:
- **Don't** put card or button shadows anywhere; the only shadow in the system is under the mobile menu dropdown.
- **Don't** use green for body-size text on paper, mist or white (1.61:1).
- **Don't** use pure black for text; ink is espresso.
- **Don't** introduce a second accent colour or a second text typeface. Bebas Neue is for flip-counter numerals only.
- **Don't** specify weights 500 or 700 on elephant.xyz itself; only 400, 600 and 800 are loaded there. This repo's kit is the reverse (see Typography, "In this repo").
- **Don't** draw a coloured stripe down one side of a card. The home page has none.
- **Don't** copy the site's `outline: none` focus handling into this repo; keep the visible focus ring.
