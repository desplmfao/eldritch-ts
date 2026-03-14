'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/resources/system_command_registry.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IGuerreroArray } from '@eldritch-engine/type-utils/guerrero/interfaces';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { entity_id_none } from '@eldritch-engine/ecs-core/types/entity';

import { ResourceCommandTrie } from '@self/ecs/resources/command_trie';
import { SystemCommand } from '@self/types/system';

/** 
 * a resource that tracks all active SystemCommand instances
 */
@Reflectable()
export class ResourceSystemCommandRegistry extends Resource {
   z_$registry = new Map<string, Set<SystemCommand>>();

   register(
      system: SystemCommand
   ) {
      const path_key = system.z_$get_command_path().join(' ');

      if (!this.z_$registry.has(path_key)) {
         this.z_$registry.set(path_key, new Set());
      }

      this.z_$registry.get(path_key)!.add(system);
   }

   unregister(
      system: SystemCommand
   ) {
      const path_key = system.z_$get_command_path().join(' ');

      if (this.z_$registry.has(path_key)) {
         this.z_$registry.get(path_key)!.delete(system);

         if (this.z_$registry.get(path_key)!.size === 0) {
            this.z_$registry.delete(path_key);
         }
      }
   }

   get_systems_for_path(
      path: IGuerreroArray<string> | string[]
   ) {
      const key = Array.isArray(path)
         ? path.join(' ')
         : [...path].join(' ');

      return this.z_$registry.get(key);
   }

   link_single_system(
      world: IWorld,
      //
      system: SystemCommand
   ) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const trie = world.storage.get(ResourceCommandTrie);
      const path = system.z_$get_command_path();

      if (!trie) {
         logger.error('ResourceCommandTrie not found. cannot perform initial link');

         return;
      }

      let node = trie.root;

      for (const part of path) {
         const child = node.children.get(part);

         if (!child) {
            // @ts-expect-error - probably is fine
            node = undefined;

            break;
         }

         node = child;
      }

      if (
         node
         && node.entity_id != null
         && node.entity_id !== entity_id_none
      ) {
         system.z_$update_target_id(node.entity_id);
      } else {
         system.z_$update_target_id(entity_id_none);
      }
   }
}