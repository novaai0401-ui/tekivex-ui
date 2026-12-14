import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Agent } from '../../../src/agent/core/Agent';
import { defineTool } from '../../../src/agent/core/Tool';
import type { AgentEvent } from '../../../src/agent/core/events';
import { createApprovalQueue } from '../../../src/agent/interaction/approvalQueue';
import { createUndoStack } from '../../../src/agent/interaction/undoStack';
import { TkxAgentApproval } from '../../../src/agent/components/TkxAgentApproval';
import { TkxAgentPermissions } from '../../../src/agent/components/TkxAgentPermissions';
import { TkxAgentTimeline } from '../../../src/agent/components/TkxAgentTimeline';
import { TkxAgentSources } from '../../../src/agent/components/TkxAgentSources';
import { TkxAgentArtifact } from '../../../src/agent/components/TkxAgentArtifact';
import { TkxAgentDiff } from '../../../src/agent/components/TkxAgentDiff';
import { TkxAgentStatus } from '../../../src/agent/components/TkxAgentStatus';
import { TkxAgentHandoff } from '../../../src/agent/components/TkxAgentHandoff';
import { TkxAgentError } from '../../../src/agent/components/TkxAgentError';
import { TkxAgentUndo } from '../../../src/agent/components/TkxAgentUndo';
import { useAgent } from '../../../src/agent/react/useAgent';
import { delta, scriptedProvider, stop, toolCall } from '../_helpers';

const sendEmail = defineTool<{ to: string }, string>({
  name: 'send_email',
  description: 'Send an email on your behalf',
  inputSchema: { type: 'object', properties: { to: { type: 'string' } }, required: ['to'] },
  requiresApproval: true,
  execute: async ({ to }) => `sent to ${to}`,
});
const search = defineTool<{ q: string }, string>({
  name: 'search',
  description: 'Search the web',
  inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
  execute: async () => 'results',
});

describe('TkxAgentApproval', () => {
  it('approves a waiting call from the UI and the agent run finishes', async () => {
    const queue = createApprovalQueue();
    const agent = new Agent({
      provider: scriptedProvider([[...toolCall('c1', 'send_email', { to: 'sam@example.com' }), stop('tool_use')], [delta('Sent.'), stop()]]),
      model: 't',
      tools: [sendEmail],
      authorize: queue.authorize,
    });
    const { container } = render(<TkxAgentApproval queue={queue} empty={<p>Nothing to approve</p>} />);
    expect(screen.getByText('Nothing to approve')).toBeInTheDocument();

    const events: AgentEvent[] = [];
    const run = (async () => {
      for await (const e of agent.run({ message: 'email sam' })) events.push(e);
    })();
    const item = await screen.findByRole('article', { name: /Allow send_email/ });
    expect(item).toHaveAccessibleDescription('Send an email on your behalf');
    expect(within(item).getByText(/sam@example.com/)).toBeInTheDocument();
    fireEvent.change(within(item).getByLabelText(/Note for the agent/), { target: { value: 'fine' } });
    fireEvent.click(within(item).getByRole('button', { name: 'Approve' }));
    await act(() => run);
    expect(events.find((e) => e.type === 'tool_result')).toMatchObject({ output: 'sent to sam@example.com' });
    expect(container.querySelector('[data-role="approval"]')).toBeNull();
  });

  it('deny sends the note as the reason', async () => {
    const queue = createApprovalQueue();
    const decision = queue.authorize({ id: 'x', tool: sendEmail, input: { to: 'a' }, messages: [] });
    render(<TkxAgentApproval queue={queue} />);
    const item = await screen.findByRole('article');
    fireEvent.change(within(item).getByRole('textbox'), { target: { value: 'wrong person' } });
    fireEvent.click(within(item).getByRole('button', { name: 'Deny' }));
    expect(await decision).toEqual({ allowed: false, reason: 'wrong person' });
  });
});

describe('TkxAgentPermissions', () => {
  it('lists tools with their access and toggles them as switches', () => {
    const onToggle = vi.fn();
    render(<TkxAgentPermissions tools={[sendEmail, search]} enabled={['search']} onToggle={onToggle} />);
    expect(screen.getByText('Asks before running')).toBeInTheDocument();
    expect(screen.getByText('Runs without asking')).toBeInTheDocument();
    const sw = screen.getByRole('switch', { name: 'Allow send_email' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: 'Allow search' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(sw);
    expect(onToggle).toHaveBeenCalledWith('send_email', true);
  });

  it('says so when there are no tools', () => {
    render(<TkxAgentPermissions tools={[]} />);
    expect(screen.getByText(/no tools/)).toBeInTheDocument();
  });
});

describe('TkxAgentTimeline', () => {
  const events: AgentEvent[] = [
    { type: 'step_start', step: 0 },
    delta('Checking'),
    ...(toolCall('t1', 'search', { q: 'x' }) as AgentEvent[]),
    { type: 'tool_result', id: 't1', name: 'search', output: { hits: 2 } },
    ...(toolCall('t2', 'send_email', { to: 'a' }) as AgentEvent[]),
    { type: 'tool_error', id: 't2', name: 'send_email', error: Object.assign(new Error('Denied by the user.'), { name: 'ToolDeniedError' }) },
    { type: 'done', reason: 'end_turn' },
  ];

  it('renders steps, text and tool calls with status', () => {
    render(<TkxAgentTimeline events={events} />);
    const list = screen.getByRole('list', { name: 'Agent activity' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((i) => i.dataset.kind)).toEqual(['step', 'text', 'tool', 'tool', 'done']);
    expect(items[2]).toHaveAttribute('data-status', 'success');
    expect(items[3]).toHaveAttribute('data-status', 'denied');
    expect(within(items[3]).getByText('Not allowed')).toBeInTheDocument();
    expect(within(items[2]).getByText(/"hits": 2/)).toBeInTheDocument();
  });

  it('actionsOnly hides text', () => {
    render(<TkxAgentTimeline events={events} actionsOnly />);
    expect(screen.queryByText('Checking')).toBeNull();
  });
});

describe('TkxAgentSources', () => {
  it('links safe URLs only and anchors each source', () => {
    const { container } = render(
      <TkxAgentSources
        citations={[
          { id: '1', text: 'Evidence one', source: 'Paper A', url: 'https://a.example/p', score: 0.91 },
          { id: '2', text: 'Evidence two', source: 'Bad', url: 'javascript:alert(1)' },
        ]}
      />,
    );
    const link = screen.getByRole('link', { name: 'Paper A' });
    expect(link).toHaveAttribute('href', 'https://a.example/p');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'Bad' })).toBeNull();
    expect(container.querySelector('[href^="javascript"]')).toBeNull();
    expect(container.querySelector('#source-2')).not.toBeNull();
    expect(screen.getByLabelText('Relevance 91 percent')).toBeInTheDocument();
  });

  it('renders nothing for no citations', () => {
    const { container } = render(<TkxAgentSources citations={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('TkxAgentArtifact', () => {
  it('shows HTML as source, never as markup', () => {
    const { container } = render(<TkxAgentArtifact title="Page" kind="html" content={'<img src=x onerror="alert(1)"><script>x()</script>'} />);
    expect(container.querySelector('img, script')).toBeNull();
    expect(screen.getByText(/<script>x\(\)<\/script>/)).toBeInTheDocument();
  });

  it('pretty-prints JSON and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<TkxAgentArtifact title="Report data" kind="json" content='{"a":1}' />);
    expect(screen.getByText(/"a": 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('{\n  "a": 1\n}');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('downloads under a sanitised filename', () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<TkxAgentArtifact title="Notes" kind="markdown" content="# hi" filename="../../.bashrc" />);
    fireEvent.click(screen.getByRole('button', { name: 'Download bashrc' }));
    expect(click).toHaveBeenCalled();
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('bashrc');
    click.mockRestore();
  });

  it('images follow the image policy', () => {
    render(<TkxAgentArtifact title="Chart" kind="image" image={{ kind: 'url', data: 'https://cdn.example/c.png' }} />);
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Load image from cdn.example' }));
    expect(screen.getByRole('img', { name: 'Chart' })).toHaveAttribute('src', 'https://cdn.example/c.png');
  });
});

describe('TkxAgentDiff', () => {
  it('labels changes for screen readers, folds context, and accepts', () => {
    const before = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n');
    const after = before.replace('line 10', 'line ten');
    const onAccept = vi.fn();
    render(<TkxAgentDiff title="notes.txt" before={before} after={after} onAccept={onAccept} onReject={() => {}} />);
    expect(screen.getByLabelText('1 lines added, 1 removed')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Changes to notes.txt' })).toBeInTheDocument();
    expect(screen.getByText('removed:', { exact: false })).toBeInTheDocument();
    const folds = screen.getAllByRole('button', { name: /Show \d+ unchanged lines/ });
    expect(folds).toHaveLength(2);
    expect(screen.queryByText('line 1')).toBeNull();
    fireEvent.click(folds[0]);
    expect(screen.getByText('line 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept change' }));
    expect(onAccept).toHaveBeenCalled();
  });

  it('disables actions once decided, and says when nothing changed', () => {
    const { rerender } = render(<TkxAgentDiff before="a" after="b" onAccept={() => {}} decided="accepted" />);
    expect(screen.getByRole('button', { name: 'Accepted' })).toBeDisabled();
    rerender(<TkxAgentDiff before="a" after="a" />);
    expect(screen.getByText('No changes.')).toBeInTheDocument();
  });
});

describe('TkxAgentStatus', () => {
  it('is a polite status region driven by status or events', () => {
    const { rerender } = render(<TkxAgentStatus status="queued" />);
    expect(screen.getByRole('status')).toHaveTextContent('Queued');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    rerender(<TkxAgentStatus events={[{ type: 'step_start', step: 0 }]} pendingApprovals={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for your approval');
    rerender(<TkxAgentStatus status="completed" labels={{ completed: 'All set' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('All set');
  });
});

describe('TkxAgentHandoff', () => {
  it('asks to confirm a proposed handoff', () => {
    const onAccept = vi.fn();
    render(<TkxAgentHandoff from="Planner" to={{ name: 'Researcher' }} task="Find sources" onAccept={onAccept} onDecline={() => {}} />);
    expect(screen.getByRole('region', { name: 'Handoff from Planner to Researcher' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hand over to Researcher' }));
    expect(onAccept).toHaveBeenCalled();
  });

  it('shows the result of a completed handoff without actions', () => {
    render(<TkxAgentHandoff from="Planner" to="Researcher" status="completed" result="3 papers" onAccept={() => {}} />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TkxAgentError', () => {
  it('explains the error and offers retry only when it can help', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<TkxAgentError error={Object.assign(new Error('x'), { status: 429 })} onRetry={onRetry} onDismiss={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The model is busy');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
    rerender(<TkxAgentError error={Object.assign(new Error('no'), { name: 'ToolDeniedError' })} onRetry={onRetry} onDismiss={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });
});

describe('TkxAgentUndo', () => {
  it('undoes an entry and reflects its status', async () => {
    const stack = createUndoStack();
    const undo = vi.fn();
    render(<TkxAgentUndo stack={stack} empty={<p>Nothing to undo</p>} />);
    expect(screen.getByText('Nothing to undo')).toBeInTheDocument();
    act(() => {
      stack.push({ label: 'Archived 3 emails', undo });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo: Archived 3 emails' }));
    await waitFor(() => expect(screen.getByText('Undone')).toBeInTheDocument());
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Undo/ })).toBeNull();
  });
});

describe('useAgent events and status', () => {
  it('collects the run events (text deltas merged) and reports status', async () => {
    const provider = scriptedProvider([[delta('hel'), delta('lo'), stop()]]);
    const { result } = renderHook(() => useAgent({ provider, model: 't' }));
    expect(result.current.status).toBe('idle');
    await act(async () => {
      await result.current.send('hi');
    });
    const texts = result.current.events.filter((e) => e.type === 'text_delta');
    expect(texts).toEqual([{ type: 'text_delta', text: 'hello' }]);
    expect(result.current.status).toBe('completed');
    act(() => result.current.reset());
    expect(result.current.events).toEqual([]);
  });
});

describe('server rendering', () => {
  it('every component renders to a string', () => {
    const html = renderToString(
      <>
        <TkxAgentApproval queue={createApprovalQueue()} />
        <TkxAgentPermissions tools={[search]} />
        <TkxAgentTimeline events={[]} />
        <TkxAgentSources citations={[{ id: '1', text: 't' }]} />
        <TkxAgentArtifact title="a" kind="text" content="x" />
        <TkxAgentDiff before="a" after="b" />
        <TkxAgentStatus status="running" />
        <TkxAgentHandoff from="a" to="b" />
        <TkxAgentError error={new Error('x')} />
        <TkxAgentUndo stack={createUndoStack()} />
      </>,
    );
    expect(html).toContain('data-tkx="agent-diff"');
  });
});
