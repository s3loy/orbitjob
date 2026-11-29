import { publicDemo } from './deployment';
export type AccountCapability = {
  kind: 'setup' | 'invite' | 'reset' | 'password-setup';
  token: string;
};
let capability: AccountCapability | undefined;

export function openAccountLink(value: string, kinds: AccountCapability['kind'][]) {
  if (publicDemo) return;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return;
  }
  if (
    url.origin !== location.origin ||
    url.username ||
    url.password ||
    url.search ||
    !/^\/console\/connection\/?$/.test(url.pathname)
  )
    return;
  const entries = [...new URLSearchParams(url.hash.slice(1))];
  if (entries.length !== 1) return;
  const allowed = kinds.find((kind) => kind === entries[0][0]);
  if (!allowed || !entries[0][1]) return;
  capability = { kind: allowed, token: entries[0][1] };
  return capability;
}
export function takeAccountCapability() {
  if (publicDemo) return;
  const values = new URLSearchParams(location.hash.slice(1));
  for (const kind of ['setup', 'invite', 'reset', 'password-setup'] as const) {
    const token = values.get(kind);
    if (token) {
      capability = { kind, token };
      history.replaceState(history.state, '', location.pathname + location.search);
      break;
    }
  }
  return capability;
}
export function clearAccountCapability() {
  capability = undefined;
}
