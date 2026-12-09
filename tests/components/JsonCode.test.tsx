import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import JsonCode from '../../src/components/JsonCode';

describe('JsonCode', () => {
  it('colours each token and keeps the text identical to the JSON', () => {
    const json = JSON.stringify(
      { name: 'a "quoted": 12 value', count: -3.5e2, ok: true, none: null, list: [1] },
      null,
      2
    );
    const { container } = render(<JsonCode value={json} />);

    expect(container.querySelector('pre')?.textContent).toBe(`${json}\n`);
    const texts = (cls: string) =>
      [...container.querySelectorAll(`.${cls}`)].map(el => el.textContent);
    expect(texts('text-foreground')).toEqual(['"name"', '"count"', '"ok"', '"none"', '"list"']);
    expect(texts('text-code-string')).toEqual(['"a \\"quoted\\": 12 value"']);
    expect(texts('text-code-number')).toEqual(['-350', '1']);
    expect(texts('text-code-literal')).toEqual(['true', 'null']);
  });
});
