import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SearchField from '../../src/components/SearchField';

const renderField = (onChange = vi.fn()) => {
  render(
    <>
      <label htmlFor="search">Search</label>
      <SearchField id="search" value="" onChange={onChange} placeholder="Search..." />
      <input aria-label="Other field" />
    </>
  );
  return { search: screen.getByLabelText('Search'), other: screen.getByLabelText('Other field') };
};

describe('SearchField shortcuts', () => {
  it('focuses the search on "/" pressed outside a field', () => {
    const { search } = renderField();

    const slash = fireEvent.keyDown(document.body, { key: '/' });

    expect(search).toHaveFocus();
    // The "/" is not typed into the field it just focused
    expect(slash).toBe(false);
  });

  it('leaves "/" alone while the user types in another field', () => {
    const { search, other } = renderField();
    other.focus();

    const slash = fireEvent.keyDown(other, { key: '/' });

    expect(search).not.toHaveFocus();
    expect(slash).toBe(true);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }])(
    'focuses the search on K with %o, even from another field',
    modifier => {
      const { search, other } = renderField();
      other.focus();

      fireEvent.keyDown(other, { key: 'k', ...modifier });

      expect(search).toHaveFocus();
    }
  );

  it('ignores a plain "k"', () => {
    const { search } = renderField();

    fireEvent.keyDown(document.body, { key: 'k' });

    expect(search).not.toHaveFocus();
  });
});
