import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, auroraLight } from '../src/themes';
import { TkxAvatar } from '../src/components/TkxAvatar';
import { TkxBadge } from '../src/components/TkxBadge';
import { TkxChat, TkxChatBubble, TkxThinkingIndicator } from '../src/components/TkxChat';
import { TkxOrgChart } from '../src/components/TkxOrgChart';
import { TkxTransferList } from '../src/components/TkxTransferList';
import { TkxMessageThread, type PeerMessage } from '../src/components/TkxMessageThread';
import { TkxStepper } from '../src/components/TkxStepper';

// Regression tests for the serious/critical axe findings recorded by the
// browser accessibility sweep (metrics/a11y-sweep.json). The sweep itself
// re-checks every demo page in Chromium; these pin the component fixes in
// the unit suite so they fail fast.

function W({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={auroraLight}>{children}</ThemeProvider>;
}

describe('aria-prohibited-attr: labelled spans have a role', () => {
  it('TkxAvatar status dot is a named image', () => {
    render(<TkxAvatar name="Ada Lovelace" status="online" />, { wrapper: W });
    expect(screen.getByRole('img', { name: 'Status: online' })).toBeInTheDocument();
  });

  it('TkxBadge dot with a text label is a named image', () => {
    render(<TkxBadge dot variant="success">Success</TkxBadge>, { wrapper: W });
    expect(screen.getByRole('img', { name: 'Success' })).toBeInTheDocument();
  });

  it('TkxThinkingIndicator is a named status', () => {
    render(<TkxThinkingIndicator />, { wrapper: W });
    expect(screen.getByRole('status', { name: 'Assistant is thinking' })).toBeInTheDocument();
  });

  it('TkxMessageThread delivery icons are named images, not hidden', () => {
    const messages: PeerMessage[] = [
      { id: '1', senderId: 'me', text: 'one', timestamp: new Date(), delivery: 'sending' },
      { id: '2', senderId: 'me', text: 'two', timestamp: new Date(), delivery: 'sent' },
      { id: '3', senderId: 'me', text: 'three', timestamp: new Date(), delivery: 'failed' },
      { id: '4', senderId: 'me', text: 'four', timestamp: new Date(), delivery: 'read' },
    ];
    render(
      <TkxMessageThread messages={messages} senders={{ me: { id: 'me', name: 'Me' } }} currentUserId="me" />,
      { wrapper: W },
    );
    for (const name of ['Sending', 'Sent', 'Failed', 'Read']) {
      expect(screen.getByRole('img', { name })).toBeInTheDocument();
    }
  });
});

describe('aria-required-parent / -children', () => {
  it('a standalone TkxChatBubble is not a list item', () => {
    const { container } = render(
      <TkxChatBubble message={{ id: '1', role: 'system', content: 'Conversation started' }} />,
      { wrapper: W },
    );
    expect(container.querySelector('[role="listitem"]')).toBeNull();
  });

  it('TkxChat messages are list items of its list', () => {
    render(
      <TkxChat
        messages={[
          { id: '1', role: 'user', content: 'Hi' },
          { id: '2', role: 'assistant', content: 'Hello' },
        ]}
        onSend={() => {}}
        isLoading
      />,
      { wrapper: W },
    );
    const list = screen.getByRole('list');
    // Two messages plus the thinking row.
    expect(list.querySelectorAll(':scope > [role="listitem"]')).toHaveLength(3);
  });

  it('TkxOrgChart tree owns no buttons outside its treeitems', () => {
    const { container } = render(
      <TkxOrgChart data={{ id: 'a', label: 'CEO', children: [{ id: 'b', label: 'CTO' }] }} />,
      { wrapper: W },
    );
    const tree = container.querySelector('[role="tree"]')!;
    for (const button of tree.querySelectorAll('button')) {
      expect(button.closest('[role="treeitem"]'), button.getAttribute('aria-label') ?? '').not.toBeNull();
    }
    // The zoom controls are still there, beside the tree.
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
  });

  it('an empty TkxTransferList panel is a list, not an optionless listbox', () => {
    render(<TkxTransferList sourceItems={[{ value: 'a', label: 'Apple' }]} targetItems={[]} onTransfer={() => {}} />, { wrapper: W });
    // The source panel keeps its listbox and options.
    expect(screen.getAllByRole('listbox')).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Apple' })).toBeInTheDocument();
    // The empty target panel is a list whose one item says so.
    const list = screen.getByRole('list');
    expect(list).not.toHaveAttribute('aria-multiselectable');
    expect(list.querySelector('li')).toHaveTextContent('No items');
  });
});

describe('layout', () => {
  it('the last horizontal TkxStepper step keeps its own width', () => {
    const { container } = render(
      <TkxStepper steps={[{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }]} activeStep={0} />,
      { wrapper: W },
    );
    const items = container.querySelectorAll<HTMLElement>('[role="listitem"]');
    expect(items[items.length - 1].style.flex).toBe('0 0 auto');
  });
});
