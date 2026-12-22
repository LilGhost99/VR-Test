// The mirror on the back wall. A kind of cabin event, see events.js (KINDS) and HANDOFF.md.
export function create(ctx) {
  return { when: 'ride', ok: () => false, ready: () => false, begin() {}, update: () => true, end() {} };
}
