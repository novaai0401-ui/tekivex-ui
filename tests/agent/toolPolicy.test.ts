import { describe, expect, it, vi } from 'vitest';
import { Agent } from '../../src/agent/core/Agent';
import { defineTool, ToolDeniedError } from '../../src/agent/core/Tool';
import {
  ToolInputValidationError,
  validateToolInput,
} from '../../src/agent/core/validateInput';
import { cancellable } from '../../src/agent/tools/cancellable';
import { delta, scriptedProvider, stop, toolCall } from './_helpers';

const schema = {
  type: 'object',
  properties: {
    id: { type: 'string', minLength: 1 },
    count: { type: 'integer', minimum: 1, maximum: 10 },
    mode: { enum: ['soft', 'hard'] },
  },
  required: ['id'],
  additionalProperties: false,
};

async function runWith(input: unknown, opts: Partial<ConstructorParameters<typeof Agent>[0]> = {}, extra: Record<string, unknown> = {}) {
  const execute = vi.fn(async () => 'done');
  const tool = defineTool({ name: 'del', description: 'd', inputSchema: schema, execute, ...extra });
  const provider = scriptedProvider([
    [...toolCall('c1', 'del', input), stop('tool_use')],
    [delta('ok'), stop()],
  ]);
  const agent = new Agent({ provider, model: 'm', tools: [tool], ...opts });
  const errors: Error[] = [];
  for await (const evt of agent.run({ message: 'go' })) {
    if (evt.type === 'tool_error') errors.push(evt.error);
  }
  return { execute, errors };
}

describe('validateToolInput', () => {
  it('accepts valid input', () => {
    expect(validateToolInput(schema, { id: 'a', count: 2, mode: 'soft' })).toEqual({ ok: true, errors: [] });
  });
  it('reports type, required, enum, range and extra-key errors', () => {
    const r = validateToolInput(schema, { count: 2.5, mode: 'x', evil: 1 });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/\$\.id: is required/);
    expect(r.errors.join('\n')).toMatch(/\$\.count: expected integer/);
    expect(r.errors.join('\n')).toMatch(/\$\.mode: must be one of/);
    expect(r.errors.join('\n')).toMatch(/\$\.evil: is not allowed/);
  });
  it('validates array items', () => {
    const r = validateToolInput({ type: 'array', items: { type: 'number' } }, [1, 'two']);
    expect(r.errors).toEqual(['$[1]: expected number, got string']);
  });
});

describe('Agent tool policy', () => {
  it('rejects schema-invalid input before execute', async () => {
    const { execute, errors } = await runWith({ id: 42 });
    expect(execute).not.toHaveBeenCalled();
    expect(errors[0]).toBeInstanceOf(ToolInputValidationError);
  });

  it('allows validation to be disabled', async () => {
    const { execute } = await runWith({ id: 42 }, { validateToolInput: false });
    expect(execute).toHaveBeenCalled();
  });

  it('skips built-in validation when the tool supplies parse', async () => {
    const { execute } = await runWith({ id: 42 }, {}, { parse: (raw: unknown) => raw });
    expect(execute).toHaveBeenCalled();
  });

  it('refuses requiresApproval tools when no policy is configured', async () => {
    const { execute, errors } = await runWith({ id: 'a' }, {}, { requiresApproval: true });
    expect(execute).not.toHaveBeenCalled();
    expect(errors[0]).toBeInstanceOf(ToolDeniedError);
  });

  it('runs approval tools only when the policy allows', async () => {
    const authorize = vi.fn(async () => ({ allowed: true }));
    const { execute } = await runWith({ id: 'a' }, { authorize }, { requiresApproval: true });
    expect(authorize).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', input: { id: 'a' } }));
    expect(execute).toHaveBeenCalledWith({ id: 'a' }, expect.objectContaining({ toolCallId: 'c1' }));
  });

  it('treats a denial or a throwing policy as refusal', async () => {
    const denied = await runWith({ id: 'a' }, { authorize: () => ({ allowed: false, reason: 'nope' }) });
    expect(denied.execute).not.toHaveBeenCalled();
    expect(denied.errors[0].message).toBe('nope');
    const thrown = await runWith({ id: 'a' }, { authorize: () => { throw new Error('down'); } });
    expect(thrown.execute).not.toHaveBeenCalled();
    expect(thrown.errors[0]).toBeInstanceOf(ToolDeniedError);
  });

  it('cancellable() keeps requiresApproval', () => {
    const t = defineTool({ name: 'x', description: '', inputSchema: {}, requiresApproval: true, execute: async () => 1 });
    expect(cancellable(t).requiresApproval).toBe(true);
  });
});
