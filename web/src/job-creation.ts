import type { Identity } from './api/identity';
import type { Mode } from './session';
import { namespaceCatalogKnown } from './workspace';

export function jobCreationNeedsNamespace(mode: Mode, identity?: Identity) {
  return (
    mode === 'live' && namespaceCatalogKnown(identity) && identity?.workload_namespaces.length === 0
  );
}
