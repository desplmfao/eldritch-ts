'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/cycle_reactivity.ts
 */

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