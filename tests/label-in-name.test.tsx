// WCAG 2.5.3 Label in Name: a control's accessible name contains the text it
// shows. axe-core 4.14 checks this (label-content-name-mismatch) and flagged
// these six components, each of which had an aria-label naming only part of
// what was on screen. These tests pin each fix.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { computeAccessibleName } from 'dom-accessibility-api';
import type { ReactNode } from 'react';
import { ThemeProvider, quantumDark } from '../src/themes';
import { TkxFileUpload } from '../src/components/TkxFileUpload';
import { TkxStepper } from '../src/components/TkxStepper';
import { TkxOrgChart } from '../src/components/TkxOrgChart';
import { TkxMessageThread } from '../src/components/TkxMessageThread';
import type { PeerMessage, PeerSender } from '../src/components/TkxMessageThread';
import { TkxColorPicker } from '../src/components/TkxColorPicker';
import { TkxCarousel } from '../src/components/TkxCarousel';

const W = ({ children }: { children: ReactNode }) => <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
const nameOf = (el: Element) => computeAccessibleName(el);

describe('Label in Name (WCAG 2.5.3)', () => {
  it('TkxFileUpload: the dropzone is named by its label and hint', () => {
    render(<TkxFileUpload label="Upload documents" hint="PDF only" />, { wrapper: W });
    const zone = screen.getByRole('button', { name: /Upload documents/ });
    expect(zone.hasAttribute('aria-label')).toBe(false);
    expect(nameOf(zone)).toContain('Upload documents');
    expect(nameOf(zone)).toContain('PDF only');
  });

  it('TkxStepper: a clickable step is named by what it shows', () => {
    render(
      <TkxStepper clickable steps={[{ id: 'a', title: 'Cart', description: 'Review items' }, { id: 'b', title: 'Address' }]} activeStep={0} />,
      { wrapper: W },
    );
    const step = screen.getByRole('button', { name: /Cart/ });
    expect(step.hasAttribute('aria-label')).toBe(false);
    expect(nameOf(step)).toContain('Review items');
  });

  it('TkxOrgChart: a node is named by its text, not a shorter aria-label', () => {
    const { container } = render(
      <TkxOrgChart data={{ id: 'ceo', label: 'Ada Lovelace', subLabel: 'Chief Executive Officer', badge: 'CEO' }} />,
      { wrapper: W },
    );
    const item = container.querySelector('[role="treeitem"]') as HTMLElement;
    expect(item.hasAttribute('aria-label')).toBe(false);
    const name = nameOf(item);
    for (const text of ['Ada Lovelace', 'Chief Executive Officer', 'CEO']) expect(name).toContain(text);
    // The initials avatar is decorative: aria-hidden, so not in the name.
    expect(name).not.toMatch(/^AD\b/);
  });

  it('TkxMessageThread: a reaction chip\'s name starts with its emoji and count', () => {
    const senders: Record<string, PeerSender> = { me: { id: 'me', name: 'Me' }, bob: { id: 'bob', name: 'Bob' } };
    const messages: PeerMessage[] = [{ id: '1', senderId: 'bob', text: 'hi', timestamp: new Date(2026, 0, 1).getTime(), reactions: [{ emoji: '🎉', by: ['bob', 'me'] }] }];
    render(<TkxMessageThread messages={messages} senders={senders} currentUserId="me" />, { wrapper: W });
    const chip = screen.getByRole('button', { name: /react with 🎉/ });
    expect(chip.textContent).toBe('🎉 2');
    expect(nameOf(chip).startsWith('🎉 2')).toBe(true);
  });

  it('TkxColorPicker: the trigger\'s name contains the value it shows, in its format', () => {
    render(<TkxColorPicker defaultValue="#f43f5e" format="rgb" />, { wrapper: W });
    const trigger = screen.getByRole('button', { name: /Color picker/ });
    const shown = trigger.textContent ?? '';
    expect(shown).toMatch(/^rgb\(/);
    expect(nameOf(trigger)).toContain(shown);
  });

  it('TkxCarousel: the pause control\'s name contains its visible word', () => {
    render(<TkxCarousel autoPlay slides={[{ id: '1', content: <div>One</div> }, { id: '2', content: <div>Two</div> }]} />, { wrapper: W });
    const toggle = screen.getByRole('button', { name: /slide show/ });
    expect(nameOf(toggle)).toContain(toggle.textContent ?? '');
  });
});
