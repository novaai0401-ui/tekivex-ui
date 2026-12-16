import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TkxFileUpload } from '../src/components/TkxFileUpload';
import { ThemeProvider } from '../src/themes';
import { quantumDark } from '../src/themes';

function Wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
}

describe('TkxFileUpload', () => {
  it('renders upload area', () => {
    render(<TkxFileUpload />, { wrapper: Wrapper });
    const input = document.querySelector('input[type="file"]');
    expect(input).toBeInTheDocument();
  });

  it('applies accept prop to file input', () => {
    render(<TkxFileUpload accept=".png,.jpg" />, { wrapper: Wrapper });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toHaveAttribute('accept', '.png,.jpg');
  });

  it('supports multiple file selection', () => {
    render(<TkxFileUpload multiple />, { wrapper: Wrapper });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toHaveAttribute('multiple');
  });

  it('renders custom label', () => {
    render(<TkxFileUpload label="Upload Documents" />, { wrapper: Wrapper });
    expect(screen.getByText('Upload Documents')).toBeInTheDocument();
  });

  it('renders as disabled when isDisabled is true', () => {
    render(<TkxFileUpload isDisabled />, { wrapper: Wrapper });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeDisabled();
  });

  // A progress timer used to outlive the component, setting state for up to
  // a second after unmount (and failing CI when it fired after jsdom was
  // torn down).
  it('stops upload progress timers on unmount', async () => {
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    try {
      const { container, unmount } = render(<TkxFileUpload />, { wrapper: Wrapper });
      const png = new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])],
        'ok.png',
        { type: 'image/png' },
      );
      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.change(input, { target: { files: [png] } });
      await waitFor(() => expect(setSpy.mock.calls.some(([, ms]) => ms === 100)).toBe(true));
      const index = setSpy.mock.calls.findIndex(([, ms]) => ms === 100);
      const timer = setSpy.mock.results[index].value;
      unmount();
      expect(clearSpy).toHaveBeenCalledWith(timer);
    } finally {
      setSpy.mockRestore();
      clearSpy.mockRestore();
    }
  });
});
