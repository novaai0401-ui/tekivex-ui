import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import * as headless from '../src/headless';
import { useFormState, __resetUseFormStateWarning } from '../src/headless/useFormState';

describe('useFormState (deprecated alias of useFormFields)', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    __resetUseFormStateWarning();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
    vi.unstubAllEnvs();
  });

  it('is still exported from tekivex-ui/headless next to useFormFields', () => {
    expect(typeof headless.useFormFields).toBe('function');
    expect(typeof headless.useFormState).toBe('function');
  });

  it('behaves exactly like useFormFields', () => {
    const options = {
      initialValues: { email: '' as string },
      validate: (v: { email: string }) => ({ email: v.email ? undefined : 'Required' }),
    };
    const legacy = renderHook(() => useFormState(options));
    const current = renderHook(() => headless.useFormFields(options));
    expect(Object.keys(legacy.result.current).sort()).toEqual(Object.keys(current.result.current).sort());

    act(() => {
      legacy.result.current.validate();
      current.result.current.validate();
    });
    expect(legacy.result.current.errors).toEqual({ email: 'Required' });
    expect(legacy.result.current.errors).toEqual(current.result.current.errors);

    act(() => legacy.result.current.setValue('email', 'a@b.co'));
    expect(legacy.result.current.values.email).toBe('a@b.co');
    expect(legacy.result.current.dirty).toBe(true);
  });

  it('warns once per session, naming the replacement', () => {
    const a = renderHook(() => useFormState({ initialValues: { a: '' } }));
    a.rerender();
    renderHook(() => useFormState({ initialValues: { b: '' } }));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/useFormState.*deprecated.*removed in 6\.0.*useFormFields/s);
  });

  it('does not warn when useFormFields is used', () => {
    renderHook(() => headless.useFormFields({ initialValues: { a: '' } }));
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not warn in production builds', () => {
    vi.stubEnv('NODE_ENV', 'production');
    renderHook(() => useFormState({ initialValues: { a: '' } }));
    expect(warn).not.toHaveBeenCalled();
  });
});
