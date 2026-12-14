import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TkxBadge } from '../src/components/TkxBadge';
import { ThemeProvider, auroraLight, quantumDark, onColorVars, themeFromCSSVars } from '../src/themes';
import { contrastRatio } from '../src/engine/wcag';

describe('onColorVars', () => {
  it('gives every hex token an AA-or-better black/white foreground', () => {
    for (const theme of [auroraLight, quantumDark]) {
      const vars = onColorVars(theme);
      for (const key of ['primary', 'secondary', 'danger', 'warning', 'success', 'info', 'border'] as const) {
        const fg = vars[`--tkx-on-${key}`];
        expect(fg).toMatch(/^#(000000|ffffff)$/);
        const other = fg === '#ffffff' ? '#000000' : '#ffffff';
        expect(contrastRatio(fg, theme[key])).toBeGreaterThanOrEqual(contrastRatio(other, theme[key]));
      }
    }
  });

  it('resets non-hex tokens to initial so consumers use their own fallback', () => {
    const theme = themeFromCSSVars({ success: '--brand-success' }, auroraLight);
    expect(onColorVars(theme)['--tkx-on-success']).toBe('initial');
  });

  it('is emitted by ThemeProvider on the wrapper', () => {
    const { container } = render(
      <ThemeProvider theme={auroraLight}><span>x</span></ThemeProvider>,
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.getPropertyValue('--tkx-on-success')).toBe(onColorVars(auroraLight)['--tkx-on-success']);
  });
});

describe('TkxBadge foreground', () => {
  it('reads the provider-published --tkx-on-<token> first', () => {
    render(
      <ThemeProvider theme={auroraLight}>
        <TkxBadge variant="success">ok</TkxBadge>
        <TkxBadge>plain</TkxBadge>
      </ThemeProvider>,
    );
    expect(screen.getByText('ok').getAttribute('style')).toContain('var(--tkx-on-success');
    expect(screen.getByText('plain').getAttribute('style')).toContain('var(--tkx-on-border');
  });
});
