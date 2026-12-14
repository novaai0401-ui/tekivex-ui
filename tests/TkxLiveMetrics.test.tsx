import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TkxLiveMetrics, type MetricItem } from '../src/components/TkxLiveMetrics';
import { ThemeProvider, quantumDark } from '../src/themes';

const metric: MetricItem = { id: 'rev', label: 'Revenue', value: 'n/a' };

function renderMetrics(onMetricClick?: (m: MetricItem) => void) {
  return render(
    <ThemeProvider theme={quantumDark}>
      <TkxLiveMetrics metrics={[metric]} animate={false} onMetricClick={onMetricClick} />
    </ThemeProvider>,
  );
}

describe('TkxLiveMetrics keyboard access', () => {
  it('exposes no button when the cards are not clickable', () => {
    renderMetrics();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('activates on click, Enter and Space', () => {
    const onClick = vi.fn();
    renderMetrics(onClick);
    const card = screen.getByRole('button');
    expect(card.tabIndex).toBe(0);

    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(2); // Space fires on keyup
    fireEvent.keyUp(card, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(3);
    expect(onClick).toHaveBeenLastCalledWith(metric);
  });

  it('ignores other keys', () => {
    const onClick = vi.fn();
    renderMetrics(onClick);
    const card = screen.getByRole('button');
    fireEvent.keyDown(card, { key: 'a' });
    fireEvent.keyUp(card, { key: 'Enter' });
    expect(onClick).not.toHaveBeenCalled();
  });
});
