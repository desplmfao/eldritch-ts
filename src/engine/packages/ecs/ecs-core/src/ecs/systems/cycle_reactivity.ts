import { System } from '@self/types/system';
import type { Res } from '@self/types/markers';

import { ResourceReactiveRegistry } from '@self/ecs/resources/reactivity';

export class SystemCycleReactivity extends System {
   override order = -1_000_000_000_000;

   update(registry: Res<ResourceReactiveRegistry>): void {
      if (registry.components_added) {
         for (const bitset of registry.components_added.values()) {
            if (bitset) {
               bitset.clear();
            }
         }
      }

      if (registry.components_mutated) {
         for (const bitset of registry.components_mutated.values()) {
            if (bitset) {
               bitset.clear();
            }
         }
      }

      if (registry.components_removed) {
         for (const bitset of registry.components_removed.values()) {
            if (bitset) {
               bitset.clear();
            }
         }
      }

      registry.entities_removed.clear();
   }
}