import { describe, expect, it } from 'vitest';
import { setup } from './support';

describe('brand mark', () => {
  it('is a flat svg logo, not a text glyph', async () => {
    const { container } = await setup();
    expect(container.querySelector('.brand svg.logo')).toBeTruthy();
    expect(container.querySelector('.brand')?.textContent).not.toContain('★');
    expect(container.querySelector('.brand svg')?.getAttribute('fill')).toBe('currentColor');
  });
});
