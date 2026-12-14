import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { screen, setup } from './support';

const open = async () => {
  await setup({ route: '#/ranges' });
  await screen.findByRole('heading', { level: 1, name: 'Ranges' });
};
const cell = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name} `) });
const counter = () => screen.getByTestId('combos').textContent;
const text = () => (screen.getByRole('textbox', { name: 'Range text' }) as HTMLInputElement).value;

describe('RG1-RG3: range grid', () => {
  it('has 169 cells and starts empty', async () => {
    await open();
    expect(
      within(screen.getByRole('grid', { name: 'Range grid' })).getAllByRole('button'),
    ).toHaveLength(169);
    expect(counter()).toMatch(/^0 combos/);
  });

  it('RG1: a click paints one cell and counts its combos; dragging paints the rectangle', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(cell('AA'));
    expect(counter()).toMatch(/^6 combos/);
    await user.click(cell('AKs'));
    expect(counter()).toMatch(/^10 combos/);
    await user.click(cell('AKo'));
    expect(counter()).toMatch(/^22 combos/);
    await user.pointer([
      { keys: '[MouseLeft>]', target: cell('KK') },
      { target: cell('QQ') },
      { keys: '[/MouseLeft]', target: cell('QQ') },
    ]);
    // KK, KQs, KQo, QQ added: 6 + 4 + 12 + 6 = 28
    expect(counter()).toMatch(/^50 combos/);
    expect(cell('KQo').getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking a painted cell clears it', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(cell('AA'));
    await user.click(cell('AA'));
    expect(counter()).toMatch(/^0 combos/);
  });

  it('RG2: a 50% weight counts half the combos', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('radio', { name: '50%' }));
    await user.click(cell('AKo'));
    expect(counter()).toMatch(/^6 combos/);
    expect(text()).toBe('AKo:50');
  });

  it('RG3: painting shows the text and typing the text paints the grid', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(cell('QQ'));
    await user.pointer([
      { keys: '[MouseLeft>]', target: cell('AA') },
      { target: cell('KK') },
      { keys: '[/MouseLeft]', target: cell('KK') },
    ]);
    await user.click(cell('AKs'));
    const box = screen.getByRole('textbox', { name: 'Range text' });
    expect(text()).toMatch(/QQ\+/);
    await user.clear(box);
    await user.type(box, 'JJ-99, ATs+');
    expect(cell('TT').getAttribute('aria-pressed')).toBe('true');
    expect(cell('AQs').getAttribute('aria-pressed')).toBe('true');
    expect(cell('QQ').getAttribute('aria-pressed')).toBe('false');
    expect(counter()).toMatch(/^34 combos/);
  });

  it('says what it cannot read and keeps the last good grid', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(cell('AA'));
    await user.click(screen.getByRole('textbox', { name: 'Range text' }));
    await user.keyboard('{End}, AhKh');
    expect((await screen.findByRole('alert')).textContent).toMatch(/whole hand/);
    expect(counter()).toMatch(/^6 combos/);
  });

  it('can clear the whole grid', async () => {
    const user = userEvent.setup();
    await open();
    await user.click(cell('AA'));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(counter()).toMatch(/^0 combos/);
  });
});
