# Migrating from tekivex-ui 5.x to 6.0

> **Status: planned.** 6.0 is targeted for March 2027 and has not shipped. This
> guide lists what is already decided, so you can prepare during 5.x. It is
> completed before 6.0 is released.

6.0 requires **React 19**. Everything below already works on 5.x, so you can make
each change ahead of time and upgrade to 6.0 with nothing left to do.

## Support timeline

| Version | React | Status |
|---|---|---|
| 5.x | 18 and 19 | Active until 6.0 ships; then security fixes for 6 months (to about September 2027) |
| 6.0 | 19 only | Planned for March 2027 |

## 1. React 18 is no longer supported

**Now (5.x):** the `react` and `react-dom` peer range is `>=18.0.0`, and CI tests
every change on React 18 and 19.

**Since 5.1:** on React 18, tekivex-ui logs one warning per session in development
builds: `[tekivex-ui] React 18 support ends in 6.0 …`. Production builds don't warn.

**In 6.0:** the peer range becomes `>=19.0.0`.

**What to do:** upgrade your app to React 19 ([React's upgrade
guide](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)). tekivex-ui
5.x already runs on React 19, so you can upgrade React first and tekivex-ui later.
If you can't move off React 18 yet, stay on 5.x, which keeps security fixes for
6 months after 6.0.

## 2. `useFormState` is renamed `useFormFields`

**Since 5.1:** the headless form hook is `useFormFields`. `useFormState` still
works as a deprecated alias and logs a one-time warning in development builds.

**In 6.0:** `useFormState` is removed.

**Why:** the old name is the same as the react-dom hook that React 19 replaced with
`useActionState`, which made docs, search results and auto-imports easy to confuse.

**What to do:** rename the import and the call. Options and return value are
unchanged.

```diff
- import { useFormState } from 'tekivex-ui/headless';
+ import { useFormFields } from 'tekivex-ui/headless';

- const form = useFormState({ initialValues: { email: '' } });
+ const form = useFormFields({ initialValues: { email: '' } });
```

If you imported the option or return types from the source path, they are now
`UseFormFieldsOptions` and `UseFormFieldsReturn`, exported from
`tekivex-ui/headless`.

## Still to come

These are planned for 6.0 and will be documented here, with a codemod where
possible, before 6.0 ships:

- Components take `ref` as a regular prop instead of through `forwardRef`. This
  changes the exported component types, for example for code that wraps tekivex
  components in its own `forwardRef`.
