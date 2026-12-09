# Testing Documentation

## Overview

This project uses **Vitest** with **React Testing Library** for comprehensive testing. Tests are organized in a separate `/tests` directory to keep them isolated from the main application code.

## Test Structure

```
tests/
├── setup.ts              # Global test setup and mocks
├── mockData.ts           # Shared mock data for tests
├── services/             # dataService, searchService, search ranking
├── components/           # The detail components, rendered on their own
│   ├── CardHeader.test.tsx            # Entry header: h3 + link + toggle in a list, h2 in the detail pane
│   ├── LexiconClassViewer.test.tsx
│   ├── DataGroupViewer.test.tsx
│   └── CommonPatternsViewer.test.tsx
├── pages/                # The shell and the class detail
│   ├── AllClassesViewer*.test.tsx     # Sidebar, search, URL state (?q=&tag=), layout, edge cases
│   ├── SingleClassViewer*.test.tsx    # Class detail, relationship lists, property anchors
│   └── accessibility.test.tsx         # Whole <App /> on real data
└── api/, model/, pipelines/, schema/, scripts/   # Schema generation and publishing
```

## Page Structure Under Test

`/`, `/class/:name`, `/group/:name` and `/pattern/:name` all render one shell (`AllClassesViewer`): the header with the search, the `Lexicon` sidebar that links to every class, data group and pattern, and `<main>` with the one entry on show (at `/`, the first one listed). Nothing expands in the sidebar or the detail pane; only `LexiconClassViewer` rendered without `expandByDefault` (the legacy list routes) has collapsible rows.

`accessibility.test.tsx` checks each of those routes for the landmarks, a single h1, a heading outline that never skips a level, an accessible name on every control, `aria-current="page"` on the sidebar link of the entry on show, and the result count announced in `#live-region` once typing settles.

## Available Scripts

- `npm test` - Run tests in watch mode
- `npm run test:run` - Run tests once
- `npm run test:coverage` - Run tests with coverage report
- `npm run test:ui` - Run tests with Vitest UI
- `npm run test:watch` - Run tests in watch mode (explicit)

## Test Categories

### Service Tests (`dataService.test.ts`)
- ✅ **Fully Working** - Comprehensive coverage of data filtering, search, and retrieval
- Tests all public methods with various edge cases
- Mocks the lexicon.json data for reliable testing
- Covers fuzzy search, filtering, and data group handling

### Component Tests
- Tests basic rendering, props, user interactions
- Uses React Testing Library for realistic user behavior testing
- Mocks external dependencies and browser APIs

## Current Test Coverage

The working dataService tests provide:
- **91.78%** statement coverage
- **85.1%** branch coverage  
- **100%** function coverage

## Testing Patterns

### Mock Data
Shared mock data in `tests/mockData.ts` provides:
- `mockLexiconClass` - Basic class structure
- `mockDeprecatedClass` - Class with deprecated properties
- `mockSearchResultClass` - Class with search matches
- `mockLexiconClasses` - Array of test classes

### Browser API Mocks
Global mocks in `tests/setup.ts`:
- `sessionStorage` / `localStorage`
- `navigator.clipboard`
- `window.scrollTo`
- `IntersectionObserver` / `ResizeObserver`
- React Router history/location APIs

### Component Testing Patterns
```typescript
// Render with Router context
const renderWithRouter = (component: React.ReactElement) => {
  return render(<MemoryRouter>{component}</MemoryRouter>);
};

// A component in a list starts collapsed
fireEvent.click(screen.getByRole('button', { name: 'Expand property' }));
expect(screen.getByText('Properties:')).toBeInTheDocument();

// A whole page: render <App /> at a route
render(
  <MemoryRouter initialEntries={['/class/property']}>
    <App />
  </MemoryRouter>
);
```

## GitHub Actions Integration

The CI pipeline runs:
1. **Lint and Format** - ESLint + Prettier checks
2. **Tests with Coverage** - Vitest with v8 coverage
3. **Build** - TypeScript compilation and Vite build

Coverage reports are uploaded as artifacts and can integrate with Codecov.

## Future Improvements

1. **Integration Tests** - Add end-to-end testing with Playwright
2. **Visual Testing** - Add component snapshot tests
3. **Performance Testing** - Add tests for large dataset handling

## Running Tests Locally

```bash
# Install dependencies
npm install

# Run one file or folder
npm run test:run -- tests/pages/accessibility.test.tsx

# Run with coverage
npm run test:coverage

# Start test UI
npm run test:ui
```

## Debugging Tests

- Use `console.log` within tests for debugging
- Use `screen.debug()` to see rendered DOM
- Use `--no-coverage` flag to improve performance during development
- Use `--reporter=verbose` for detailed test output