'use client';

import {
  useFormFields,
  type FormFieldValue,
  type UseFormFieldsOptions,
  type UseFormFieldsReturn,
} from './useFormFields';

export type { FormFieldValue, FieldState, ValidateResult } from './useFormFields';

/**
 * @deprecated Renamed to `UseFormFieldsOptions`; this alias is removed in 6.0.
 * See docs/migrations/v5-to-v6.md.
 */
export type UseFormStateOptions<T extends Record<string, FormFieldValue>> = UseFormFieldsOptions<T>;

/**
 * @deprecated Renamed to `UseFormFieldsReturn`; this alias is removed in 6.0.
 * See docs/migrations/v5-to-v6.md.
 */
export type UseFormStateReturn<T extends Record<string, FormFieldValue>> = UseFormFieldsReturn<T>;

let warned = false;

/** Test-only: lets each test observe the one-time warning. */
export function __resetUseFormStateWarning(): void {
  warned = false;
}

/**
 * @deprecated Renamed to `useFormFields`, which takes the same options and
 * returns the same object; `useFormState` is removed in 6.0. The old name
 * clashed with the react-dom hook that React 19 replaced with
 * `useActionState`. See docs/migrations/v5-to-v6.md.
 */
export function useFormState<T extends Record<string, FormFieldValue>>(
  options: UseFormFieldsOptions<T>,
): UseFormFieldsReturn<T> {
  // One warning per session, development builds only (bundlers replace
  // process.env.NODE_ENV; the globalThis cast avoids needing @types/node).
  const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process;
  if (!warned && proc?.env?.NODE_ENV !== 'production') {
    warned = true;
    // eslint-disable-next-line no-console
    console.warn(
      '[tekivex-ui] `useFormState` is deprecated and will be removed in 6.0. ' +
        'Use `useFormFields` from tekivex-ui/headless instead: same options, same return value. ' +
        'See docs/migrations/v5-to-v6.md.',
    );
  }
  return useFormFields(options);
}
