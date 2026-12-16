'use client';

/**
 * React bindings for the agent-tool registry.
 *
 *   useAgentTool(def)            — register for the lifetime of a component
 *   useFormAgentTool(form, opts) — expose a TkxForm as fill / validate / submit tools
 *   <TkxAgentConfirm />          — human-in-the-loop gate rendered with TkxModal
 *   useAgentToolManifest()       — live manifest for devtools / status badges
 */
import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react';
import { TkxModal } from '../components/TkxModal';
import { TkxButton } from '../components/TkxButton';
import type { FormInstance } from '../components/TkxForm';
import {
  registerAgentTool,
  setAgentConfirmHook,
  getAgentToolManifest,
  onAgentToolsChange,
  type AgentToolDefinition,
  type AgentToolEffect,
  type AgentToolManifest,
  type AgentToolManifestEntry,
  type AgentToolSchemaProperty,
  type ConfirmRequestOptions,
} from './registry';

// ── useAgentTool ─────────────────────────────────────────────────────────────

/**
 * Register a tool while the component is mounted. The latest `handler` is
 * always used (stored in a ref), as are the latest `authorize` and
 * `describeCall`, so callers do not need to memoise them; the tool is
 * re-registered only when its *shape* (name, description, schema,
 * confirmation, effect, scopes, limits) changes.
 */
export function useAgentTool<TInput extends Record<string, unknown>>(
  def: AgentToolDefinition<TInput>,
  enabled = true,
): void {
  const handlerRef = useRef(def.handler);
  handlerRef.current = def.handler;
  const authorizeRef = useRef(def.authorize);
  authorizeRef.current = def.authorize;
  const describeRef = useRef(def.describeCall);
  describeRef.current = def.describeCall;
  const shapeKey = JSON.stringify([
    def.name,
    def.description,
    def.inputSchema,
    def.requiresConfirmation ?? null,
    def.rateLimit ?? null,
    def.tags ?? [],
    def.effect ?? null,
    def.scopes ?? [],
    def.limits ?? null,
    typeof def.authorize === 'function',
    typeof def.describeCall === 'function',
  ]);

  useEffect(() => {
    if (!enabled) return;
    const unregister = registerAgentTool<TInput>({
      ...def,
      handler: (input, ctx) => handlerRef.current(input, ctx),
      ...(def.authorize
        ? { authorize: (tool, input, ctx) => (authorizeRef.current ? authorizeRef.current(tool, input, ctx) : false) }
        : {}),
      ...(def.describeCall ? { describeCall: (input) => describeRef.current?.(input) ?? '' } : {}),
    });
    return unregister;
    // `def` is intentionally represented by shapeKey — the handler is read
    // through the ref so identity churn on every render does not re-register.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapeKey, enabled]);
}

// ── useFormAgentTool ─────────────────────────────────────────────────────────

export interface AgentFormField {
  /** Field name as passed to <TkxFormField name="…"> */
  name: string;
  /** What the field means, in words an agent can match to user intent. */
  description: string;
  type?: 'string' | 'number' | 'integer' | 'boolean';
  enum?: readonly (string | number)[];
  required?: boolean;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  /**
   * Whether `<ns>.describe` returns this field's value. Default true. Set it
   * to false for anything the agent and its model provider should not read
   * (passwords, card numbers, internal IDs): `describe` then reports only
   * whether the field is filled.
   */
  readable?: boolean;
  /** Whether `<ns>.fill` may set this field. Default true. */
  writable?: boolean;
}

export interface FormAgentToolOptions {
  /** Namespace for the generated tools, e.g. `checkout` → `checkout.fill`, `checkout.submit`. */
  namespace: string;
  /** What this form is for. Prefixed to every generated description. */
  purpose: string;
  fields: readonly AgentFormField[];
  /**
   * Called by the `submit` tool after validation passes. Return a summary the
   * agent can relay. Omit to make the form fill-only (no submit tool).
   */
  onSubmit?: (values: Record<string, unknown>) => void | string | Promise<void | string>;
  /** Submit is side-effecting, so it asks for confirmation by default. */
  confirmSubmit?: boolean;
  /**
   * Effect class of the submit tool. Default `'write'`. Use `'destructive'`
   * for a form whose submission cannot be undone (payment, deletion): it
   * then always asks for confirmation, whatever `confirmSubmit` says.
   */
  submitEffect?: Exclude<AgentToolEffect, 'read'>;
  /** Scopes required by the `fill` and `submit` tools (see `setAgentGrantedScopes`). */
  scopes?: readonly string[];
  /**
   * One plain sentence for the submit confirmation, built from the current
   * form values, e.g. `(v) => 'Send ' + v.amount + ' EUR to ' + v.payee`.
   */
  describeSubmit?: (values: Readonly<Record<string, unknown>>) => string;
  enabled?: boolean;
}

const nextTick = () => new Promise<void>((r) => setTimeout(r, 0));

function fieldSchema(f: AgentFormField): AgentToolSchemaProperty {
  const s: AgentToolSchemaProperty = { type: f.type ?? 'string', description: f.description };
  if (f.enum) s.enum = f.enum;
  if (f.pattern) s.pattern = f.pattern;
  if (f.minLength !== undefined) s.minLength = f.minLength;
  if (f.maxLength !== undefined) s.maxLength = f.maxLength;
  if (f.minimum !== undefined) s.minimum = f.minimum;
  if (f.maximum !== undefined) s.maximum = f.maximum;
  return s;
}

/**
 * Expose a TkxForm to agents as three tools:
 *
 *   `<ns>.describe` — read-only: current values + validation errors
 *   `<ns>.fill`     — set one or more fields (partial updates allowed)
 *   `<ns>.submit`   — validate, then run `onSubmit` (confirmation-gated)
 *
 * The form's own `rules` still run — the agent cannot bypass validation.
 *
 * Only the fields listed in `fields` are visible to the agent. Values of
 * other fields in the same form are never returned, and a field marked
 * `readable: false` is reported as filled or empty, never by value.
 */
export function useFormAgentTool(form: FormInstance, opts: FormAgentToolOptions): void {
  const {
    namespace,
    purpose,
    fields,
    onSubmit,
    confirmSubmit = true,
    submitEffect = 'write',
    scopes,
    describeSubmit,
    enabled = true,
  } = opts;
  const formRef = useRef(form);
  formRef.current = form;
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const describeSubmitRef = useRef(describeSubmit);
  describeSubmitRef.current = describeSubmit;

  const properties: Record<string, AgentToolSchemaProperty> = {};
  for (const f of fields) if (f.writable !== false) properties[f.name] = fieldSchema(f);
  const requiredNames = fields.filter((f) => f.required).map((f) => f.name);
  const fieldNames = fields.map((f) => f.name);
  const readableNames = fields.filter((f) => f.readable !== false).map((f) => f.name);
  const hiddenNames = fields.filter((f) => f.readable === false).map((f) => f.name);

  useAgentTool(
    {
      name: `${namespace}.describe`,
      description: `${purpose} Read-only: returns the form's current field values and any validation errors. Call this before filling to see what is already entered.`,
      inputSchema: { type: 'object', properties: {} },
      effect: 'read',
      tags: ['read-only', 'form'],
      handler: () => {
        const f = formRef.current;
        // Read only the declared fields. getFieldsValue() returns the whole
        // form, which may hold values the app never exposed to the agent.
        const all = f.getFieldsValue();
        const isSet = (v: unknown) => v !== undefined && v !== null && v !== '';
        const values: Record<string, unknown> = {};
        for (const name of readableNames) if (isSet(all[name])) values[name] = all[name];
        const hidden: Record<string, 'filled' | 'empty'> = {};
        for (const name of hiddenNames) hidden[name] = isSet(all[name]) ? 'filled' : 'empty';
        const errors: Record<string, string> = {};
        for (const name of fieldNames) {
          const e = f.getFieldError(name);
          if (e) errors[name] = e;
        }
        const filled = fieldNames.filter((n) => isSet(all[n])).length;
        return {
          summary: `${filled} of ${fieldNames.length} field(s) have values; ${Object.keys(errors).length} error(s).`,
          data: { values, ...(hiddenNames.length ? { hidden } : {}), errors, required: requiredNames },
        };
      },
    },
    enabled,
  );

  useAgentTool(
    {
      name: `${namespace}.fill`,
      description: `${purpose} Sets one or more fields. Partial updates are fine; omitted fields keep their current value. Does not submit.`,
      inputSchema: { type: 'object', properties },
      effect: 'write',
      ...(scopes ? { scopes } : {}),
      tags: ['form'],
      handler: async (input) => {
        const f = formRef.current;
        f.setFieldsValue(input);
        // TkxForm stores values in React state; give React a tick to commit
        // before validating, otherwise rules see the previous values.
        await nextTick();
        const failed: string[] = [];
        for (const name of Object.keys(input)) {
          if (!fieldNames.includes(name)) continue;
          const ok = await f.validateField(name);
          if (!ok) failed.push(`${name}: ${f.getFieldError(name) ?? 'invalid'}`);
        }
        return {
          summary: failed.length
            ? `Filled ${Object.keys(input).length} field(s); ${failed.length} failed validation.`
            : `Filled ${Object.keys(input).length} field(s); all valid.`,
          data: { errors: failed },
        };
      },
    },
    enabled && Object.keys(properties).length > 0,
  );

  useAgentTool(
    {
      name: `${namespace}.submit`,
      description: `${purpose} Validates every field and submits the form. Side-effecting — ask the user before calling unless they explicitly requested submission.`,
      inputSchema: { type: 'object', properties: {} },
      // A destructive submit always confirms; the registry refuses
      // requiresConfirmation: false on it, so leave the flag out.
      ...(submitEffect === 'destructive' ? {} : { requiresConfirmation: confirmSubmit }),
      effect: submitEffect,
      ...(scopes ? { scopes } : {}),
      ...(describeSubmit
        ? {
            describeCall: () => {
              const all = formRef.current.getFieldsValue();
              const visible: Record<string, unknown> = {};
              for (const name of fieldNames) visible[name] = all[name];
              return describeSubmitRef.current?.(Object.freeze(visible)) ?? '';
            },
          }
        : {}),
      tags: ['form', 'side-effect'],
      handler: async () => {
        const f = formRef.current;
        let values: Record<string, unknown>;
        try {
          values = await f.validateFields();
        } catch {
          const errors: Record<string, string> = {};
          for (const name of fieldNames) {
            const e = f.getFieldError(name);
            if (e) errors[name] = e;
          }
          return { summary: 'Validation failed; the form was not submitted.', data: { errors } };
        }
        const out = await onSubmitRef.current?.(values);
        return { summary: typeof out === 'string' ? out : 'Form submitted.' };
      },
    },
    enabled && typeof onSubmit === 'function',
  );
}

// ── useAgentToolManifest ─────────────────────────────────────────────────────

/** Live view of the registered tools — re-renders on every change. */
export function useAgentToolManifest(): AgentToolManifest {
  const [manifest, setManifest] = useState<AgentToolManifest>(() => getAgentToolManifest());
  useEffect(() => onAgentToolsChange(setManifest), []);
  return manifest;
}

// ── TkxAgentConfirm ──────────────────────────────────────────────────────────

export interface TkxAgentConfirmProps {
  /** Dialog title. Default: "An AI agent wants to act on this page". */
  title?: string;
  /**
   * Render the body. Default: the call's description (from `describeCall`)
   * when there is one, a warning for destructive tools, the tool name and
   * description, and the input.
   */
  renderDetails?: (
    tool: AgentToolManifestEntry,
    input: Record<string, unknown>,
    details: { description?: string; idempotencyKey: string },
  ) => ReactNode;
  approveLabel?: string;
  denyLabel?: string;
}

interface PendingConfirm {
  tool: AgentToolManifestEntry;
  input: Readonly<Record<string, unknown>>;
  options: ConfirmRequestOptions;
  resolve: (approved: boolean) => void;
}

/**
 * Mount once near the root. Installs the registry's confirm hook and renders
 * a TkxModal whenever a `requiresConfirmation` tool is invoked. The user sees
 * exactly what the agent is about to do — tool, description, and the
 * sanitised input — and chooses. Unmounting removes the hook, which makes
 * confirmation-gated tools fail closed again.
 */
export function TkxAgentConfirm({
  title = 'An AI agent wants to act on this page',
  renderDetails,
  approveLabel = 'Allow',
  denyLabel = 'Deny',
}: TkxAgentConfirmProps) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);
  pendingRef.current = pending;
  const queue = useRef<PendingConfirm[]>([]);

  const next = useCallback(() => {
    setPending(queue.current.shift() ?? null);
  }, []);

  useEffect(() => {
    const dispose = setAgentConfirmHook(
      (tool, input, options) =>
        new Promise<boolean>((resolve) => {
          const item: PendingConfirm = { tool, input, options, resolve };
          // The registry has already refused an expired request; withdraw it
          // so the user is not asked about something that will not run.
          options.signal.addEventListener('abort', () => {
            queue.current = queue.current.filter((p) => p !== item);
            resolve(false);
            setPending((cur) => (cur === item ? queue.current.shift() ?? null : cur));
          });
          queue.current.push(item);
          setPending((cur) => cur ?? queue.current.shift() ?? null);
        }),
    );
    return () => {
      // Removes our hook only: another TkxAgentConfirm mounted later keeps its own.
      dispose();
      // Anything still waiting — shown or queued — is denied. Never leave an
      // agent hanging on a promise nobody can answer.
      pendingRef.current?.resolve(false);
      for (const p of queue.current) p.resolve(false);
      queue.current = [];
    };
  }, []);

  const decide = (approved: boolean) => {
    pending?.resolve(approved);
    next();
  };

  return (
    <TkxModal
      isOpen={pending !== null}
      onClose={() => decide(false)}
      title={title}
      size="sm"
      footer={
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <TkxButton variant="outline" colorScheme="secondary" onClick={() => decide(false)} data-testid="tkx-agent-deny">
            {denyLabel}
          </TkxButton>
          <TkxButton onClick={() => decide(true)} data-testid="tkx-agent-approve">
            {approveLabel}
          </TkxButton>
        </div>
      }
    >
      {pending &&
        (renderDetails ? (
          renderDetails(pending.tool, pending.input, {
            ...(pending.options.description ? { description: pending.options.description } : {}),
            idempotencyKey: pending.options.idempotencyKey,
          })
        ) : (
          <ConfirmDetails pending={pending} />
        ))}
    </TkxModal>
  );
}

const preStyle = {
  margin: 0,
  padding: 10,
  fontSize: 12,
  overflowX: 'auto',
  borderRadius: 6,
  background: 'rgba(127,127,127,0.12)',
} as const;

function ConfirmDetails({ pending }: { pending: PendingConfirm }) {
  const { tool, input, options } = pending;
  const hasInput = Object.keys(input).length > 0;
  const json = hasInput ? <pre style={preStyle}>{JSON.stringify(input, null, 2)}</pre> : null;
  return (
    <div style={{ display: 'grid', gap: 10, fontSize: 14, lineHeight: 1.5 }}>
      {options.description && (
        <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }} data-testid="tkx-agent-call-description">
          {options.description}
        </p>
      )}
      {tool.effect === 'destructive' && (
        <p style={{ margin: 0, fontWeight: 600 }} data-testid="tkx-agent-destructive">
          This action cannot be undone.
        </p>
      )}
      <div>
        <strong>Action:</strong> <code>{tool.name}</code>
      </div>
      <div>{tool.description}</div>
      {/* With a plain-language description, the raw input is a detail the
          user can still open; without one it is the only record of what
          will run, so it stays visible. */}
      {json &&
        (options.description ? (
          <details>
            <summary>Technical details</summary>
            {json}
          </details>
        ) : (
          json
        ))}
    </div>
  );
}
