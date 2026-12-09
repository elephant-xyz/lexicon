# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

This project uses **Vite** (migrated from Create React App) with TypeScript:

- `npm start` or `npm run dev`: Start development server on http://localhost:3000
- `npm run build`: TypeScript compilation + production build to `/dist`
- `npm run test:coverage`: Run tests with coverage report
- `npm run preview`: Preview production build locally
- `npm test`: Run tests with Vitest

**Important**: The project was recently migrated from react-scripts to Vite. The README.md still references the old Create React App commands, but package.json contains the correct Vite commands.

## Architecture Overview

**Elephant Lexicon** is a React+TypeScript schema viewer for displaying lexicon data. The app provides search and browse functionality for structured schema definitions.

### Core Architecture

```
Data Flow: lexicon.json → dataService → Route Components → LexiconClassViewer
Navigation: AllClassesViewer ↔ SingleClassViewer (via relationship links)
```

**Key Pattern**: Route components follow consistent patterns:
1. Extract URL parameters via `useParams`
2. Call appropriate `dataService` method for filtered data
3. Apply search filtering via `dataService.filterClassesForSearch`
4. Render via shared `LexiconClassViewer` component

**Navigation System**: One form per click action, and state that lives in the URL:
- **Go to a class**: Anything that names another class is a real link (`ClassLink`) to `/class/:className`
- **Copy a value**: Enum values, patterns, CIDs and examples are chips that copy on click (monospace only for literal code: patterns, CIDs)
- **Go to a pattern**: A property format that names a Common Pattern is a link to `/pattern/:name`; any other format is plain text
- **URL State**: The shell keeps the query in `?q=` on every route; property rows have `#<class>-<property>` anchors
- **Layout**: Sidebar + detail, like API docs. The sidebar lists every class, data group and pattern (the search filters it); the detail pane shows the one selected entry. Nothing expands in place. Back and Forward are the browser's

### Routing Structure

The app uses hierarchical URL-based filtering and individual class navigation:
- `/`, `/class/:name`, `/group/:name`, `/pattern/:name` → `AllClassesViewer`, one shell on a layout route (so the sidebar and search survive navigation). `/` shows the first entry of the list
- `/:language_name` → `LanguageHTMLViewer`
- `/:language_name/:product_api_identifier/:schema_type` → `HTMLViewer`  
- `/:language_name/:product_api_identifier/:schema_type/:output_language` → `CustomerAPIHTMLViewer`

Route order matters in React Router v7 - most specific routes are listed first in App.tsx.

**Navigation Flow**:
1. Users start at `/`: the sidebar lists everything, the detail pane shows the first entry (the top hit while searching)
2. Pick an entry in the sidebar, or follow a class name (relationship target, data-group From/To) in the detail pane
3. A class page ends with its "Outbound relationships" and "Inbound relationships": every other class it links to or is linked from, with the data groups that define the link
4. Typing a query leads back to `/` (the new list); on a phone `/` is the list and an entry page has a "Back to list" link

### Data Source

- **Source**: `src/data/lexicon.json` (784KB, contains real estate/education domain schemas)
- **Access**: Via `dataService.ts` singleton with filtering methods
- **Blockchain only**: The viewer covers the classes listed in the file's `blockchain` tag. `dataService` drops every other class when it loads, so they cannot be browsed, searched or linked to (a `ClassLink` to one is plain text). There is no category to choose
- **Structure**: Array of `LexiconClass` objects with properties and relationships
- **Important**: Deprecated properties are filtered out during rendering
- **Changing the file**: its digest is pinned. Put the new SHA-256 in `SOURCE_DIGEST` (`scripts/build-model-composition.mjs`), run `npm run model:composition`, and update the digests in `tests/model/modelComposition.test.ts`. A merge to `main` then publishes the changed schemas and examples to IPFS

### Component Architecture

**Shared Component**: `LexiconClassViewer` handles the display logic for all lexicon classes:
- Renders class metadata (type, container_name, deprecation status)
- Shows the class's examples as copyable JSON above the properties (`examples`, else the single `example`). Every blockchain class has one, and `tests/schema/class-examples.test.ts` checks it against the class's schema
- Displays non-deprecated properties with type information and enums
- Shows relationships with target information
- All styling via Tailwind utilities and shadcn components (no inline styles)

**Route Components**: Thin wrappers that handle URL parameters and data filtering, then delegate to `LexiconClassViewer`.

### Service Layer

`dataService.ts` provides filtered access to lexicon data:
- **Filtering Methods**: Filter by language, schema type, product API identifier
- **Search**: Multi-field text search across type, container, properties, and relationships
- **Individual Class Access**: `getClassByName(className)` method for single class retrieval
- **Pattern**: Singleton service instantiated as default export

## Technology Stack

- **React 19** with TypeScript 5.8.3 (ES2024 target)
- **React Router DOM 7.6.2** (uses `Routes`/`Route`, not `Switch`)
- **Vite 7.0.0** for build/dev server
- **UI**: shadcn/ui (`radix-nova` style, components in `src/components/ui/`) on Tailwind CSS v4 (`@tailwindcss/vite`), icons from `lucide-react`. The theme in `src/index.css` implements `DESIGN.md`
- **Testing**: Vitest + React Testing Library

## TypeScript Configuration

- **Target**: ES2024 with ES2022 modules (latest standards)
- **Strict mode**: Enabled
- **Module resolution**: Bundler (optimized for Vite)
- **allowJs**: true (supports mixed JS/TS during migration)

## Key Files

- `src/services/dataService.ts`: Data access layer with filtering logic and individual class retrieval
- `src/types/lexicon.ts`: TypeScript interfaces for lexicon data structure
- `src/components/LexiconClassViewer.tsx`: Shared rendering component with class links, copy pills and property anchors
- `src/AllClassesViewer.tsx`: The shell: header search, sidebar (classes, data groups, patterns), detail pane, URL state
- `src/SingleClassViewer.tsx`: The class detail (`className`, `searchTerm` props): the class, then its outbound and inbound relationship lists; handles property anchors
- `src/components/ClassLink.tsx`: The link to a class page; keeps the current `?q=`
- `src/App.tsx`: Router configuration: the shell's layout route, then the legacy routes
- `src/data/lexicon.json`: Static lexicon data (large file - 16,922 lines)
- `src/index.css`: Tailwind entry and the theme tokens (colors, radii, fonts) from `DESIGN.md`; the only stylesheet
- `src/components/ui/`: shadcn primitives (`Button`, `Badge`, `Input`, `Switch`), restyled to the theme. `Badge variant="flag"` is a plain word ("Array", "Required"), not a box
- `src/components/ItemList.tsx` (`Item`, `ItemBody`), `CardHeader.tsx`: an entry's frame. Without `onToggle` (the detail pane) `CardHeader` is the pane's `h2` title; with it (the legacy list routes) it is a collapsible row with an `h3`. `meta` is for screen readers only: no counts on screen
- `src/components/SiteHeader.tsx`: the one sticky espresso bar (`z-20`): the h1 "Elephant Lexicon", the search (its `children`), a link to elephant.xyz, the light/dark switch. There is no footer
- `src/components/CopyButton.tsx`, `SearchField.tsx`: copy chip and search input. `/` (outside a field) and Cmd/Ctrl+K focus the search
- `src/components/ClampedText.tsx`: a paragraph cut to three lines with "Show more" (only when something is hidden); used for a class's description
- `DESIGN.md`: the visual system (compiled from elephant.xyz); follow it for any UI change
- `vite.config.ts`: Vite configuration with React plugin and path aliases

## Development Notes

**Performance**: The lexicon.json file is large (784KB) and loaded at startup. This is intentional for the current use case, but consider lazy loading or chunking for larger datasets.

**Search Implementation**: Real-time search updates as user types, searches across multiple fields (class type, container, property names, relationship names). A word that starts with the query outranks one that only contains it (`matchText` in `searchService.ts`). In the sidebar a class result says where it matched on a second line (`matchHint`), unless its own name is the best match.

**Styling**: Tailwind utilities and shadcn components only; the only hand-written classes are the three in `src/index.css`: `.band-espresso` (inverted tokens for the header), `.on-light` (a white control on it) and `.anchor-target` (the marked property row). Colors come from the theme tokens (`bg-card`, `text-muted-foreground`, `border-divider`…), never hex values. Dark mode: each token in `src/index.css` is a `light-dark(light, dark)` value, so a component that uses tokens needs no `dark:` classes. It follows the system until the header switch (`ThemeSwitch` in `SiteHeader.tsx`) pins a side with `data-theme` on `<html>`, kept in `localStorage` under `theme` and applied before first paint by the inline script in `index.html`. Markup that tests need to find carries a `data-slot` attribute (`item`, `item-header`, `item-body`, `item-toggle`, `property-name`…). Add a shadcn component with `npx shadcn@latest add <name>`, then restyle it to the theme. Monospace (`font-mono`, `CopyButton mono`) is for literal code only: regex patterns, CIDs, JSON. Names, types and enum values are set in the text face.

**Build Output**: Vite generates optimized bundles with asset hashing. Build warns about large chunks (>500KB) due to the lexicon data size.

## New Features and Enhancements

### Navigation System (December 2024)

**Click Model**: Three actions, three forms, the same everywhere (class, data-group and pattern pages):
- **Go to a class**: `ClassLink` (`src/components/ClassLink.tsx`) renders a React Router `<Link>` (underlined text), so it supports open-in-new-tab. Used for relationship targets, data-group From/To, related classes and not-found suggestions. A name that `dataService.getClassByName` does not resolve renders as plain text
- **Copy a value**: `CopyButton` (`src/components/CopyButton.tsx`), a chip with a copy icon (`mono` for literal code) and `cursor: copy`. On copy the icon becomes a check, the chip gets `data-copied`, and the live region announces it. Chips never navigate
- **Go to a pattern**: a format that names a Common Pattern (`ipfs-uri` → `ipfs_uri`) is a `<Link>` to `/pattern/<type>`; any other format is plain text

**URL State**: What the user is looking at is in the URL, so it survives refresh, sharing and Back:
- **Query**: `?q=<query>` on every shell route, omitted when empty. The input keeps local state for typing. A change navigates to `/`: with `replace` when already there (typing adds no history entries), with a push when it leaves an entry page. Every link inside the shell keeps the query, except a property's `#` permalink, which is the canonical `/class/<class>#<class>-<property>` (a filtered view might not contain the row)
- **Property Anchors**: In the detail pane every property row has the id `<class>-<property>`; `/class/<class>#<class>-<property>` scrolls to it and marks it for a moment (`anchor-target`). The `#` link beside a property name is that URL. Rows have `scroll-mt-20` so they land below the sticky header
- **Focus**: Opening another entry moves the keyboard focus to `<main>` (not on first load, and never while typing a query). The "On this page" links are plain fragment links (`#outbound-relationships`), so the browser scrolls and continues the Tab order in the list
- **Document Title**: `<entry> · Elephant Lexicon` on an entry route, restored on leaving

**Individual Class Views**: Dedicated `SingleClassViewer` component for viewing single classes:
- **Route Pattern**: `/class/:name`; the shell reads the entry with `useMatch('/:kind/:name')` and passes `className` and the active search term as props. A class the query does not match is shown in full
- **Data Access**: Uses `dataService.getClassByName(className)` for individual class retrieval
- **Relationships**: `dataService.getClassRelationships(className)` returns `{ outbound, inbound }`, merging class-level relationships with the ones data groups define (deprecated ones left out). Each row: the other class (`ClassLink`), the relationship name, links to the data groups, the comment. `LexiconClassViewer` leaves its own "Relationships:" section out when `expandByDefault`
- **Always Expanded**: `expandByDefault` keeps a class open, removes the collapse control and moves body headings up one level (`h3` under the `h2` title). `DataGroupViewer` and `CommonPatternsViewer` are only used in the detail pane and are always open. Section headings (`sectionClass`, 18px) sit above row size; comments use `proseClass` (about 80 characters a line)
- **Error Handling**: "Class Not Found" suggests up to 3 near matches from `dataService.suggestClassNames(className)` (the search service's fuzzy matching)

### Scroll-to-Top Feature (December 2024)

**Floating Button**: Sticky scroll-to-top button for long content pages:
- **Trigger**: Appears when scrolled down more than 300px (past header section)
- **Position**: Fixed bottom-right corner with responsive positioning
- **Behavior**: Smooth scrolling back to top on click using `window.scrollTo` with `scrollBehavior()` (instant under reduced motion)
- **Visibility**: Automatically hides when at top of page

**Implementation Details**:
- **Scroll Detection**: `useEffect` with scroll event listener and cleanup
- **State Management**: `visible` React state controls button visibility
- **Styling**: `ScrollToTopButton` (`src/components/ScrollToTopButton.tsx`), an outline icon `Button`, rendered once, in the shell
- **Responsive**: Sits closer to the corner on small screens
- **Accessibility**: Proper ARIA labels and keyboard navigation support

### Technical Implementation Notes

**Shell URL Sync**: `AllClassesViewer` holds `searchTerm` in React state (a controlled input must update synchronously; router updates are transitions) and mirrors it to the URL:
1. A state → URL effect navigates to `/?q=` whenever the state changes (`replace` on `/`, push from an entry page)
2. A URL → state effect follows the URL when it changes underneath (Back/Forward, a link to `/?q=...`)
3. A ref holding the last value both sides agreed on stops the two effects from echoing each other; the state → URL effect must stay declared first

**Component Architecture**: New components follow established patterns:
- **Shared Logic**: `SingleClassViewer` and the legacy routes use the shared `LexiconClassViewer` component
- **Navigation State**: Lives in the URL, never in storage or router state
- **Styling**: Tailwind utilities and shadcn components; no new stylesheets
- **TypeScript**: Full type safety maintained with proper interfaces and type checking

**Performance Considerations**:
- **Scroll Listeners**: Properly cleaned up in `useEffect` to prevent memory leaks
- **Navigation State**: URL writes are skipped when state and URL already agree
- **CSS Animations**: Uses CSS transitions for smooth user experience

## Testing Infrastructure (December 2024)

### Comprehensive Test Suite
**Framework**: Vitest with React Testing Library + jsdom for modern, fast testing optimized for Vite projects.

**Test Organization**: Tests are organized in separate `/tests` directory to avoid production bundle pollution:
```
/tests/
├── setup.ts                           # Global test configuration
├── services/dataService.test.ts       # Data access layer tests
├── components/
│   ├── LexiconClassViewer.test.tsx    # Main display component
│   └── CommonPatternsViewer.test.tsx  # Pattern entries
└── pages/
    ├── AllClassesViewer.test.tsx      # The shell (plus .harden, .layout, .urlstate)
    └── SingleClassViewer.test.tsx     # Class detail (plus .navigation, accessibility)
```

**Test Coverage**: 
- Run `npm run test:coverage` for current counts and coverage

**Key Testing Features**:
- **React Router v7 Compatibility**: Uses `MemoryRouter` for isolated route testing
- **Module Mocking**: Comprehensive mocking of dataService, components, and React Router hooks
- **Component Integration**: Tests user interactions, search functionality, and navigation flows
- **Error Handling**: Tests edge cases like missing classes and empty data states
- **Accessibility**: Tests proper ARIA labels, button roles, and keyboard navigation

### Test Commands
- `npm test`: Run all tests in watch mode
- `npm run test:coverage`: Generate coverage report with v8 provider
- Tests run automatically in GitHub Actions CI/CD pipeline

### Testing Patterns
**Consistent Mock Setup**: All tests follow similar patterns:
1. Mock external dependencies (dataService, React Router hooks)
2. Render components with `MemoryRouter` for isolation
3. Use `beforeEach` for clean mock state
4. Test user interactions with `fireEvent` and `waitFor`

**DOM Testing Strategy**: 
- Use `screen.getByTestId()` for reliable element selection
- Use `document.getElementById()` for elements with label associations
- Avoid text matching across split DOM nodes (use container-based assertions)

## Deployment Configuration (December 2024)

### Netlify Deployment
**Configuration**: `netlify.toml` provides comprehensive deployment settings:

**Build Settings**:
- **Command**: `npm run build` (Vite build process)
- **Publish Directory**: `build` (matches outDir in vite.config.ts)
- **Node.js Version**: 22 (latest LTS for optimal performance)

**SPA Routing**: Configured redirect rules to handle client-side routing:
```toml
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

**Performance Optimizations**:
- **Asset Caching**: Long-term caching (1 year) for immutable assets in `/assets/*`
- **Font Optimization**: Aggressive caching for `.woff2` files
- **Image Optimization**: Optimized caching for `.jpg`, `.png`, `.svg` files
- **CSS/JS Bundling**: Enabled minification and bundling

**Security Headers**:
- **Content Security Policy**: Restricts script and style sources
- **Frame Protection**: `X-Frame-Options: DENY`
- **Content Type Protection**: `X-Content-Type-Options: nosniff`
- **Referrer Policy**: `strict-origin-when-cross-origin`

**Development Support**:
- **Deploy Previews**: Automatic builds for pull requests
- **Branch Deploys**: Automatic builds for feature branches
- **Netlify Dev**: Local development with `npm run dev` on port 3000

### CI/CD Pipeline
**GitHub Actions**: Automated testing and quality checks on every push:
- **Test Execution**: Runs full test suite with coverage reporting
- **TypeScript Checking**: Validates type safety
- **Build Verification**: Ensures production build succeeds
- **Coverage Reporting**: Tracks test coverage metrics

## Development Best Practices

### Code Quality
**TypeScript**: Strict mode enabled with ES2024 target for modern JavaScript features
**Testing**: Comprehensive test coverage with focus on user interactions and edge cases
**Performance**: Optimized bundle size with Vite's tree shaking and code splitting

### Architecture Patterns
**Component Composition**: Shared `LexiconClassViewer` component used across different views
**Service Layer**: Centralized data access through `dataService.ts` singleton
**Route-Based Architecture**: URL-driven filtering and navigation state

### Future Considerations
**Data Loading**: Consider lazy loading or chunking for larger datasets beyond 784KB
**Search Optimization**: Consider search indexing for faster query performance
**Accessibility**: Comprehensive ARIA labels and keyboard navigation support
**Mobile Optimization**: Responsive design with mobile-first CSS approach

## File Structure Reference

### Critical Configuration Files
- `vite.config.ts`: Build configuration with React plugin and path aliases
- `netlify.toml`: Deployment configuration for Netlify hosting
- `tests/setup.ts`: Global test environment configuration
- `tsconfig.json`: TypeScript compiler configuration with strict mode
- `package.json`: Dependencies and build scripts for Vite workflow

### Data and Types
- `src/data/lexicon.json`: 16,922 lines of lexicon data (784KB)
- `src/types/lexicon.ts`: TypeScript interfaces for type safety
- `src/services/dataService.ts`: Data access layer with filtering and search

### Styling
- `src/index.css`: Tailwind entry and theme tokens
- `components.json`: shadcn configuration
- Tailwind utility classes; `cn()` from `src/lib/utils.ts` to merge them

## JSON Schema Generation

### Blockchain Class Schemas
**Automated Filebase IPFS publishing**: JSON Schemas are generated for blockchain-tagged classes locally during `npm run build` (for tests and the Legacy git view), and pinned to Filebase IPFS with an updated IPNS manifest on every merge to `main` via `.github/workflows/publish.yml`.

- **Shared Generator**: `vite-plugins/json-schema-generator/generator.mjs` (used by both the Vite plugin and `scripts/publish-ipfs.mjs`)
- **Publisher**: `scripts/publish-ipfs.mjs` (`npm run publish:ipfs`, or `npm run publish:ipfs:dry-run` locally) pins canonicalized class, relationship, data-group, and example JSON schemas as CIDv1 raw leaves to Filebase Kubo RPC, pins `schema-manifest.json`, updates `LEXICON_IPNS_KEY`, and verifies IPNS resolution and gateway readback
- **Schema manifest**: Read at runtime (for IPFS schema links in the class views) from Filebase through `/api/manifest`, always from the published IPNS name (`PUBLISHED_LEXICON_IPNS` in `api/manifest.ts`, equal to `LEXICON_IPNS_ID`)
- **Schema bodies**: Fetched by CID through `/api/ipfs/:cid`

**Configuration**:
1. Set GitHub Actions secrets `ELEPHANT_FILEBASE_ACCESS_KEY` and `ELEPHANT_FILEBASE_SECRET_KEY`, and repository variables `FILEBASE_BUCKET`, `LEXICON_IPNS_KEY`, and `LEXICON_IPNS_ID`.
2. `/api/manifest` reads `PUBLISHED_LEXICON_IPNS` (keep it equal to `LEXICON_IPNS_ID`); no Vercel setting is needed.
3. Run `npm run publish:ipfs:dry-run` locally to preview CID changes without uploading.

## SEO and Social Media Optimization (December 2024)

### Meta Tags and Open Graph
**Comprehensive SEO Setup**: Enhanced `index.html` with full SEO and social media optimization:

**Basic SEO**:
- **Title**: "Elephant Lexicon - Blockchain Schema Explorer"
- **Description**: Comprehensive description highlighting search and exploration capabilities
- **Keywords**: blockchain, lexicon, schema, data explorer, API documentation, elephant.xyz, smart contracts, web3
- **Canonical URL**: https://lexicon.elephant.xyz
- **Robots**: index, follow (search engine friendly)

**Open Graph (Facebook/LinkedIn)**:
- **Type**: website
- **Title/Description**: Optimized for social sharing
- **Image**: Uses existing Elephant.xyz favicon (framerusercontent.com hosted)
- **Site Name**: Elephant Lexicon
- **Locale**: en_US

**Twitter Cards**:
- **Card Type**: summary_large_image for better visual appeal
- **Creator/Site**: @elephant_xyz
- **Optimized titles and descriptions for Twitter's character limits

**Mobile App Integration**:
- **Apple Mobile Web App**: Configured for iOS home screen installation
- **Progressive Web App**: Mobile-friendly configuration
- **App Names**: Consistent across platforms

**Schema.org Structured Data**:
- **Type**: SoftwareApplication for better search engine understanding
- **Category**: DeveloperApplication
- **Free offering**: Price set to 0 for clear value proposition
- **Organization**: Linked to elephant.xyz for authority

### Social Sharing Benefits
**Enhanced Discoverability**:
- Rich previews when shared on social media platforms
- Improved search engine indexing and ranking
- Professional appearance in developer communities
- Clear value proposition for blockchain/web3 developers

**Technical Implementation**:
- All meta tags follow current best practices
- Uses existing Elephant.xyz brand assets for consistency
- Proper Twitter card format
- JSON-LD structured data for search engines
- Canonical URLs to prevent duplicate content issues