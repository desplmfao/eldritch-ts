'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/resources/command_buffer.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import type { EntityId, EntitySpawnDefinition } from '@self/types/entity';
import type { ComponentDefinition } from '@self/types/component';
import type { ResourceConstructor, ResourceDefinition } from '@self/types/resource';
import { Resource } from '@self/types/resource';

import { THREAD_ID } from '@self/thread';

// TODO: rewrite this to support guerrero structs
// does this have false sharing issues?
export class CommandBuffer {
   /** tied to the thread id, 0 is main */
   id!: number;

   /** */
   spawn_definitions: EntitySpawnDefinition[] = [];

   /** */
   delete_entity_commands: Set<EntityId> = new Set();

   /** map of entity_id -> array of component definitions */
   component_adds: Map<EntityId, ComponentDefinition[]> = new Map();

   /** map of entity_id -> array of component ids */
   component_removes: Map<EntityId, number[]> = new Map();

   /** */
   add_resource_commands: ResourceDefinition[] = [];

   /** */
   remove_resource_commands: Set<ResourceConstructor> = new Set();

   /** map of state_id -> new_value */
   state_changes: Map<number, number> = new Map();

   clear(): void {
      this.spawn_definitions = [];
      this.delete_entity_commands.clear();
      this.component_adds.clear();
      this.component_removes.clear();
      this.add_resource_commands = [];
      this.remove_resource_commands.clear();
      this.state_changes.clear();
   }
}

@Reflectable()
export class ResourceCommandBuffer extends Resource {
   /** */
   buffers: CommandBuffer[] = [];

   get_buffer(id: number): CommandBuffer {
      if (!this.buffers[id]) {
         const buffer = new CommandBuffer();
         buffer.id = id;

         this.buffers[id] = buffer;
      }

      return this.buffers[id]!;
   }

   get_current_buffer(): CommandBuffer {
      return this.get_buffer(THREAD_ID);
   }

   clear_all(): void {
      for (const buffer of this.buffers) {
         if (buffer) {
            buffer.clear();
         }
      }
   }

   override free(): void {
      this.buffers = [];
   }
}