import { version } from 'react';

// React 19 treats `inert` as a boolean attribute (`inert={true}`), but React 18
// does not know it: it drops boolean values with a warning and only renders the
// string form (`inert=""`) — which React 19 in turn treats as false. Spreading
// this helper renders the attribute correctly on both majors, so hidden content
// leaves the tab order and accessibility tree for React 18 consumers too.
const BOOLEAN_INERT = Number.parseInt(version, 10) >= 19;

export function inertProps(isInert: boolean): { inert?: boolean } {
  if (!isInert) return {};
  return { inert: (BOOLEAN_INERT ? true : '') as unknown as boolean };
}
