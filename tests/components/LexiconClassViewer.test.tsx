import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LexiconClassViewer from '../../src/components/LexiconClassViewer';
import { mockLexiconClass, mockDeprecatedClass, mockSearchResultClass } from '../mockData';

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Helper function to render with router
const renderWithRouter = (component: React.ReactElement) => {
  return render(<MemoryRouter>{component}</MemoryRouter>);
};

describe('LexiconClassViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset clipboard mock
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      writable: true,
    });
  });

  describe('Basic Rendering', () => {
    it('should render class names correctly', () => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} />);

      expect(screen.getByText('TestClass')).toBeInTheDocument();
    });

    it('should render multiple classes', () => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass, mockDeprecatedClass]} />);

      expect(screen.getByText('TestClass')).toBeInTheDocument();
      // DeprecatedClass is now in a collapsible section, so we check for the section header
      expect(screen.getByText('Deprecated Classes:')).toBeInTheDocument();
    });

    it('should show deprecated classes section for deprecated classes', () => {
      renderWithRouter(<LexiconClassViewer classes={[mockDeprecatedClass]} />);

      // Deprecated classes are now shown in a collapsible section
      expect(screen.getByText('Deprecated Classes:')).toBeInTheDocument();
    });
  });

  describe('Expand/Collapse Functionality', () => {
    it('should expand class when expand button is clicked', async () => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} />);

      const expandButton = screen.getByRole('button', { name: /expand/i });
      fireEvent.click(expandButton);

      await waitFor(() => {
        expect(screen.getByText('Properties:')).toBeInTheDocument();
      });
    });

    it('should collapse class when collapse button is clicked', async () => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} />);

      fireEvent.click(screen.getByRole('button', { name: /expand/i }));
      expect(screen.getByText('Properties:')).toBeInTheDocument();

      const collapseButton = screen.getByRole('button', { name: /collapse/i });
      fireEvent.click(collapseButton);

      await waitFor(() => {
        expect(screen.queryByText('Properties:')).not.toBeInTheDocument();
      });
    });

    it('should expand by default when expandByDefault is true', () => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} expandByDefault={true} />);

      expect(screen.getByText('Properties:')).toBeInTheDocument();
      expect(screen.getByText('testProperty')).toBeInTheDocument();
    });

    it('should leave the relationships to the class page when expandByDefault is true', () => {
      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[mockLexiconClass]} expandByDefault={true} />
      );

      expect(screen.getByText('Properties:')).toBeInTheDocument();
      expect(screen.queryByText('Relationships:')).not.toBeInTheDocument();
      expect(container.querySelector('[data-slot="relationships-list"]')).toBeNull();
    });

    it('should list the relationships of a class expanded in a list', () => {
      const { container } = renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} />);

      expect(screen.queryByText('Relationships:')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /expand/i }));

      expect(screen.getByText('Relationships:')).toBeInTheDocument();
      const relNames = Array.from(
        container.querySelectorAll(
          '[data-slot="relationships-list"] [data-slot="relationship-name"]'
        )
      ).map(el => el.textContent);
      expect(relNames).toEqual(['testRelationship', 'singleTargetRelationship']);
    });

    it('should expand deprecated classes section when clicked', async () => {
      renderWithRouter(<LexiconClassViewer classes={[mockDeprecatedClass]} />);

      const deprecatedClassesButton = screen.getByRole('button', {
        name: /expand deprecated classes/i,
      });
      fireEvent.click(deprecatedClassesButton);

      await waitFor(() => {
        expect(screen.getByText('DeprecatedClass')).toBeInTheDocument();
      });
    });

    it('should expand deprecated properties section when clicked', async () => {
      // Create a class with deprecated properties
      const classWithDeprecatedProps = {
        ...mockLexiconClass,
        type: 'ClassWithDeprecatedProps',
        deprecated_properties: {
          deprecatedProp: true,
        },
        properties: {
          ...mockLexiconClass.properties,
          deprecatedProp: {
            type: 'string',
            comment: 'A deprecated property',
          },
        },
      };

      renderWithRouter(
        <LexiconClassViewer classes={[classWithDeprecatedProps]} expandByDefault={true} />
      );

      // First expand the class to see the deprecated properties section
      const deprecatedPropertiesButton = screen.getByRole('button', {
        name: /expand deprecated properties/i,
      });
      fireEvent.click(deprecatedPropertiesButton);

      await waitFor(() => {
        expect(screen.getByText('deprecatedProp')).toBeInTheDocument();
      });
    });
  });

  describe('Properties Display', () => {
    beforeEach(() => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} expandByDefault={true} />);
    });

    it('should display property names and types', () => {
      expect(screen.getByText('testProperty')).toBeInTheDocument();
      expect(screen.getAllByText('string')).toHaveLength(2); // testProperty and enumProperty are both string type
      expect(screen.getByText('number')).toBeInTheDocument();
    });

    it('should display property descriptions', () => {
      expect(screen.getByText('A test property for testing purposes')).toBeInTheDocument();
      expect(screen.getByText('A number property')).toBeInTheDocument();
    });

    it('should display enum values for properties with enums', () => {
      expect(screen.getByText('Possible Values:')).toBeInTheDocument();
      expect(screen.getByText('value1')).toBeInTheDocument();
      expect(screen.getByText('value2')).toBeInTheDocument();
      expect(screen.getByText('value3')).toBeInTheDocument();
    });

    it('should link a format that names a Common Pattern and leave any other as text', () => {
      const classWithFormats = {
        ...mockLexiconClass,
        type: 'ClassWithFormats',
        properties: {
          documentUri: { type: 'string', comment: 'Where it is pinned', format: 'ipfs-uri' },
          recordedOn: { type: 'string', comment: 'When it was recorded', format: 'date' },
          madeUp: { type: 'string', comment: 'No pattern for this', format: 'made-up-format' },
        },
      };

      renderWithRouter(<LexiconClassViewer classes={[classWithFormats]} expandByDefault={true} />);

      // Pattern types are snake_case; the format keeps its own spelling as the link text
      expect(screen.getByRole('link', { name: 'ipfs-uri' })).toHaveAttribute(
        'href',
        '/pattern/ipfs_uri'
      );
      expect(screen.getByRole('link', { name: 'date' })).toHaveAttribute('href', '/pattern/date');
      expect(screen.getByText('made-up-format')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'made-up-format' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /made-up-format/ })).not.toBeInTheDocument();
    });

    it('should display deprecated properties in collapsible section', () => {
      // Create a class with both active and deprecated properties
      const classWithDeprecatedProps = {
        ...mockLexiconClass,
        type: 'ClassWithDeprecatedProps',
        deprecated_properties: {
          deprecatedProp: true,
        },
        properties: {
          ...mockLexiconClass.properties,
          deprecatedProp: {
            type: 'string',
            comment: 'A deprecated property',
          },
        },
      };

      renderWithRouter(
        <LexiconClassViewer classes={[classWithDeprecatedProps]} expandByDefault={true} />
      );

      // Active properties are shown in the main properties section
      expect(screen.getAllByText('testProperty')).toHaveLength(2); // One from each class

      // Deprecated properties are now in a collapsible section
      expect(screen.getByText('Deprecated Properties:')).toBeInTheDocument();
    });
  });

  describe('Clipboard Functionality', () => {
    beforeEach(() => {
      renderWithRouter(<LexiconClassViewer classes={[mockLexiconClass]} expandByDefault={true} />);
    });

    it('should copy enum value to clipboard when clicked', async () => {
      const enumButton = screen.getByRole('button', { name: 'value1' });
      fireEvent.click(enumButton);

      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('value1');

      await waitFor(() => {
        expect(enumButton).toHaveAttribute('data-copied');
      });
    });

    it('should handle clipboard API failure gracefully', async () => {
      // Mock clipboard.writeText to reject
      navigator.clipboard.writeText = vi.fn().mockRejectedValue(new Error('Clipboard error'));

      // Mock document.execCommand for fallback
      document.execCommand = vi.fn().mockReturnValue(true);

      const enumButton = screen.getByRole('button', { name: 'value1' });
      fireEvent.click(enumButton);

      // Should still show copied feedback
      await waitFor(() => {
        expect(enumButton).toHaveAttribute('data-copied');
      });
    });
  });

  describe('Search Functionality', () => {
    it('should display search match indicators', () => {
      renderWithRouter(
        <LexiconClassViewer
          classes={[mockSearchResultClass]}
          searchTerm="matched"
          expandByDefault={true}
        />
      );

      expect(
        screen.getByText(/Found in \d+ propert(y|ies) and \d+ relationship/)
      ).toBeInTheDocument();
    });

    it('should highlight search matches in class names', () => {
      const classWithHighlight = {
        ...mockLexiconClass,
        _searchMatches: [
          {
            type: 'class' as const,
            field: 'type' as const,
            value: 'TestClass',
            score: 1.0,
          },
        ],
      };

      renderWithRouter(
        <LexiconClassViewer
          classes={[classWithHighlight]}
          searchTerm="test"
          expandByDefault={true}
        />
      );

      // Should render highlighted text (mark tags will be rendered as HTML)
      const elements = screen.getAllByText((content, element) => {
        return element?.innerHTML.includes('<mark>Test</mark>Class') || false;
      });
      expect(elements.length).toBeGreaterThan(0);
    });

    it('should summarise where the search matched', () => {
      renderWithRouter(
        <LexiconClassViewer
          classes={[mockSearchResultClass]}
          searchTerm="matched"
          expandByDefault
        />
      );

      expect(
        screen.getByText(/Found in \d+ propert(y|ies) and \d+ relationship/)
      ).toBeInTheDocument();
    });

    it('should only show matched properties when searching', () => {
      const searchClass = {
        ...mockLexiconClass,
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'name' as const,
            value: 'testProperty',
            score: 1.0,
          },
        ],
      };

      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[searchClass]} searchTerm="test" expandByDefault={true} />
      );

      const propNames = Array.from(container.querySelectorAll('[data-slot="property-name"]')).map(
        el => el.textContent
      );
      expect(propNames).toContain('testProperty');
      expect(propNames).not.toContain('enumProperty');
      expect(propNames).not.toContain('numberProperty');
    });

    it('should filter enum lists to matching values during search and toggle Show all / Show fewer', () => {
      const bigEnumClass = {
        ...mockLexiconClass,
        type: 'address',
        properties: {
          county_name: {
            type: 'string',
            comment: 'County name',
            enum: ['Alachua', 'Broward', 'Miami-Dade', 'Orange', 'Pinellas'],
          },
        },
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'enum' as const,
            value: 'county_name',
            matchedEnumValue: 'Miami-Dade',
            score: 0.4,
          },
        ],
      };

      renderWithRouter(
        <LexiconClassViewer classes={[bigEnumClass]} searchTerm="miami" expandByDefault />
      );

      expect(screen.getByText(/Possible Values \(1 matching of 5\):/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Alachua' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Show all 5 values' }));
      expect(screen.getByRole('button', { name: 'Alachua' })).toBeInTheDocument();

      // Even with <= 12 total values, Show fewer should collapse back to matches
      fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
      expect(screen.queryByRole('button', { name: 'Alachua' })).not.toBeInTheDocument();
    });

    it('should not leak unmatched properties that have deprecated enum arrays', () => {
      const classWithDeprecatedEnums = {
        ...mockLexiconClass,
        type: 'layout',
        deprecated_properties: {
          space_type: ['OldRoom'],
        },
        properties: {
          roof_note: { type: 'string', comment: 'Roof info' },
          space_type: {
            type: 'string',
            comment: 'Space type',
            enum: ['Bedroom', 'Kitchen', 'OldRoom'],
          },
        },
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'name' as const,
            value: 'roof_note',
            score: 0.72,
          },
        ],
      };

      const { container } = renderWithRouter(
        <LexiconClassViewer
          classes={[classWithDeprecatedEnums]}
          searchTerm="roof"
          expandByDefault
        />
      );

      const propNames = Array.from(container.querySelectorAll('[data-slot="property-name"]')).map(
        el => el.textContent
      );
      expect(propNames).toEqual(['roof_note']);
    });

    it('should auto-expand deprecated properties when a search matches a deprecated property', () => {
      const classWithDeprecatedProp = {
        ...mockLexiconClass,
        deprecated_properties: {
          legacy_field: true as const,
        },
        properties: {
          ...mockLexiconClass.properties,
          legacy_field: { type: 'string', comment: 'Old field' },
        },
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'name' as const,
            value: 'legacy_field',
            score: 0.5,
          },
        ],
      };

      const { container } = renderWithRouter(
        <LexiconClassViewer
          classes={[classWithDeprecatedProp]}
          searchTerm="legacy"
          expandByDefault
        />
      );

      const propNames = Array.from(container.querySelectorAll('[data-slot="property-name"]')).map(
        el => el.textContent
      );
      expect(propNames).toContain('legacy_field');
    });

    it('should allow toggling "Show full class" while searching', () => {
      const searchClass = {
        ...mockLexiconClass,
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'name' as const,
            value: 'testProperty',
            score: 0.72,
          },
        ],
      };

      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[searchClass]} searchTerm="test" expandByDefault />
      );

      expect(container.querySelectorAll('[data-slot="property-name"]')).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Show full class' }));
      expect(container.querySelectorAll('[data-slot="property-name"]')).toHaveLength(3);
    });

    it('should filter nested object properties to matched entries during search', () => {
      const nestedClass = {
        ...mockLexiconClass,
        type: 'property_seed',
        properties: {
          entry_http_request: {
            type: 'object',
            comment: 'HTTP request',
            properties: {
              headers: {
                type: 'object',
                comment: 'HTTP headers',
              },
              url: { type: 'string', comment: 'Target URL' },
            },
          },
        },
        _searchMatches: [
          {
            type: 'property' as const,
            field: 'nested' as const,
            value: 'entry_http_request',
            nestedPath: 'headers',
            score: 0.64,
          },
        ],
      };

      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[nestedClass]} searchTerm="headers" expandByDefault />
      );

      expect(
        container.querySelector('[data-slot="nested-properties-section"] mark')?.textContent
      ).toBe('headers');
      expect(screen.queryByText('url')).not.toBeInTheDocument();
    });

    it('should expand duplicate class types in different containers independently', () => {
      const firstTicket = {
        ...mockLexiconClass,
        type: 'ticket',
        container_name: 'container_a',
        properties: { alphaProp: { type: 'string', comment: 'Alpha' } },
      };
      const secondTicket = {
        ...mockLexiconClass,
        type: 'ticket',
        container_name: 'container_b',
        properties: { betaProp: { type: 'string', comment: 'Beta' } },
      };

      renderWithRouter(<LexiconClassViewer classes={[firstTicket, secondTicket]} />);

      const expandButtons = screen.getAllByRole('button', { name: /expand/i });
      fireEvent.click(expandButtons[0]);

      expect(screen.getByText('alphaProp')).toBeInTheDocument();
      expect(screen.queryByText('betaProp')).not.toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('shows a class with one example the same way as a class with a list of them', () => {
      const withExample = { ...mockLexiconClass, example: { testProperty: 'value' } };
      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[withExample]} expandByDefault />
      );

      expect(container.querySelector('pre')).toHaveTextContent('"testProperty": "value"');
      expect(screen.getByRole('button', { name: 'Copy Example 1' })).toBeInTheDocument();
    });

    it('lets a long property name wrap after an underscore without changing its text', () => {
      const longClass = {
        ...mockLexiconClass,
        properties: { license_authority_level_type: { type: 'string', comment: 'c' } },
      };
      const { container } = renderWithRouter(
        <LexiconClassViewer classes={[longClass]} expandByDefault />
      );

      const name = container.querySelector('[data-slot="property-name"]')!;
      expect(name.textContent).toBe('license_authority_level_type');
      expect(name.querySelectorAll('wbr')).toHaveLength(3);
      expect(name).toHaveClass('wrap-anywhere');
    });

    it('should handle empty classes array', () => {
      renderWithRouter(<LexiconClassViewer classes={[]} />);

      expect(screen.queryByText('TestClass')).not.toBeInTheDocument();
    });

    it('should handle classes without properties', () => {
      const classWithoutProps = {
        ...mockLexiconClass,
        properties: {},
      };

      renderWithRouter(<LexiconClassViewer classes={[classWithoutProps]} expandByDefault={true} />);

      expect(screen.queryByText('Properties:')).not.toBeInTheDocument();
    });

    it('should handle classes without relationships', () => {
      const classWithoutRels = {
        ...mockLexiconClass,
        relationships: {},
      };

      renderWithRouter(<LexiconClassViewer classes={[classWithoutRels]} expandByDefault={true} />);

      expect(screen.queryByText('Relationships:')).not.toBeInTheDocument();
    });

    it('should handle classes with empty enum arrays', () => {
      const classWithEmptyEnum = {
        ...mockLexiconClass,
        properties: {
          testProperty: {
            type: 'string',
            comment: 'Test property',
            // Omit enum property entirely for empty enum
          },
        },
      };

      renderWithRouter(
        <LexiconClassViewer classes={[classWithEmptyEnum]} expandByDefault={true} />
      );

      expect(screen.queryByText('Possible Values:')).not.toBeInTheDocument();
    });

    it('should render conditional validation rules from class allOf if/then clauses', () => {
      const classWithRules = {
        ...mockLexiconClass,
        type: 'source_document',
        allOf: [
          {
            if: { properties: { scope: { const: 'individual' } }, required: ['scope'] },
            then: {
              required: ['content', 'content_encoding'],
              properties: {
                content: { type: 'string' },
                content_encoding: { type: 'string' },
                archive_ipfs_url: { type: 'null' },
              },
            },
          },
          {
            if: { properties: { scope: { const: 'archive' } }, required: ['scope'] },
            then: {
              required: ['archive_ipfs_url'],
              properties: {
                archive_ipfs_url: { type: 'string' },
                content: { type: 'null' },
                content_encoding: { type: 'null' },
              },
            },
          },
        ],
      };

      renderWithRouter(<LexiconClassViewer classes={[classWithRules]} expandByDefault={true} />);

      expect(screen.getByText('Validation Rules:')).toBeInTheDocument();
      expect(screen.getByText('scope = "individual"')).toBeInTheDocument();
      expect(screen.getByText('scope = "archive"')).toBeInTheDocument();
      expect(
        screen.getByText(/Must provide: content \(string\), content_encoding \(string\)/)
      ).toBeInTheDocument();
      expect(screen.getByText(/Must be omitted or null: archive_ipfs_url/)).toBeInTheDocument();
      expect(screen.getByText(/Must provide: archive_ipfs_url \(string\)/)).toBeInTheDocument();
      expect(
        screen.getByText(/Must be omitted or null: content, content_encoding/)
      ).toBeInTheDocument();
    });
  });
});
