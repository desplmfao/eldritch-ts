'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/ecs/systems/apply_commands.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { IWorld } from '@self/types/world';
import { System } from '@self/types/system';
import type { Res } from '@self/types/markers';
import type { EntitySpawnDefinition } from '@self/types/entity';
import type { ResourceDefinition } from '@self/types/resource';
import type { ComponentConstructor, Component } from '@self/types/component';

import { ResourceCommandBuffer } from '@self/ecs/resources/command_buffer';
import { get_component_ctor } from '@self/registries';

export class SystemApplyCommands extends System {
   override order = -200_000_000_000;

   async update(
      world: IWorld,
      //
      cmd_buffer_resource: Res<ResourceCommandBuffer>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      for (const cmd_buffer of cmd_buffer_resource.buffers) {
         if (!cmd_buffer) {
            continue;
         }

         const has_commands =
            cmd_buffer.spawn_definitions.length > 0
            || cmd_buffer.delete_entity_commands.size > 0
            || cmd_buffer.component_adds.size > 0
            || cmd_buffer.component_removes.size > 0
            || cmd_buffer.add_resource_commands.length > 0
            || cmd_buffer.remove_resource_commands.size > 0
            || cmd_buffer.state_changes.size > 0;

         if (!has_commands) {
            continue;
         }

         logger.trace(`--- START (thread ${cmd_buffer.id}) ---`);
         logger.trace(`buffer state: spawns: ${cmd_buffer.spawn_definitions.length}, deletes: ${cmd_buffer.delete_entity_commands.size}, adds: ${cmd_buffer.component_adds.size}, removes: ${cmd_buffer.component_removes.size}, resources: ${cmd_buffer.add_resource_commands.length}, states: ${cmd_buffer.state_changes.size}`);

         if (cmd_buffer.state_changes.size > 0) {
            logger.trace(`applying ${cmd_buffer.state_changes.size} state changes...`);

            for (const [state_id, new_value] of cmd_buffer.state_changes) {
               world.state_set_direct(state_id, new_value);
            }
         }

         if (cmd_buffer.add_resource_commands.length > 0) {
            logger.trace(`processing ${cmd_buffer.add_resource_commands.length} resource definitions...`);

            const resources_to_add = [...cmd_buffer.add_resource_commands] as ResourceDefinition[];

            for (const definition of resources_to_add) {
               try {
                  world.resource_add_direct(definition);
               } catch (e) {
                  {
                     const message = `error processing deferred resource add for ${definition[0].name}\n${e.message}`;

                     logger.critical(message);
                     throw new Error(message, { cause: e });
                  }
               }
            }
         }

         if (cmd_buffer.remove_resource_commands.size > 0) {
            logger.trace(`processing ${cmd_buffer.remove_resource_commands.size} resource definitions...`);

            const resources_to_remove = [...cmd_buffer.remove_resource_commands];

            for (const ctor of resources_to_remove) {
               world.resource_remove_direct(ctor);
            }
         }

         if (cmd_buffer.spawn_definitions.length > 0) {
            logger.trace(`processing ${cmd_buffer.spawn_definitions.length} spawn definitions...`);

            const spawns_to_process = [...cmd_buffer.spawn_definitions] as EntitySpawnDefinition<Component[]>[];

            for (const spawn_definition of spawns_to_process) {
               try {
                  await world.entity_spawn_direct(spawn_definition);
               } catch (e) {
                  {
                     const message = `error processing recursive spawn definition\n${e.message}`;

                     logger.critical(message);
                     throw new Error(message, { cause: e });
                  }
               }
            }
         }

         if (cmd_buffer.component_removes.size > 0) {
            const removes_to_process = new Map(cmd_buffer.component_removes);
            const deletes_to_process = cmd_buffer.delete_entity_commands;

            for (const [entity_id, component_ids] of removes_to_process.entries()) {
               if (deletes_to_process.has(entity_id)) {
                  logger.trace(`entity '${entity_id}': skipping mutations, entity pending delete in this batch`);

                  continue;
               } else if (!world.entity_is_alive(entity_id)) {
                  logger.trace(`entity '${entity_id}': skipping mutations, entity is not alive (was it deleted previously or spawn failed?)`);

                  continue;
               }

               const removes: ComponentConstructor[] = [];

               for (const id of component_ids) {
                  const ctor = get_component_ctor(id);

                  if (ctor) {
                     removes.push(ctor);
                  }
               }

               if (removes.length > 0) {
                  logger.trace(`entity '${entity_id}': applying remove components [${removes.map(c => c.name).join(', ')}]...`);

                  try {
                     await world.component_remove_multiple_direct(entity_id, removes);
                  } catch (e) {
                     {
                        const message = `   -> error applying remove components for entity '${entity_id}'\n${e.message}`;

                        logger.critical(message);
                        throw new Error(message, { cause: e });
                     }
                  }
               }
            }
         }

         if (cmd_buffer.component_adds.size > 0) {
            const adds_to_process = new Map(cmd_buffer.component_adds);
            const deletes_to_process = cmd_buffer.delete_entity_commands;

            for (const [entity_id, component_list] of adds_to_process.entries()) {
               if (deletes_to_process.has(entity_id)) {
                  logger.trace(`entity '${entity_id}': skipping mutations, entity pending delete in this batch`);

                  continue;
               } else if (!world.entity_is_alive(entity_id)) {
                  logger.trace(`entity '${entity_id}': skipping mutations, entity is not alive (was it deleted previously or spawn failed?)`);

                  continue;
               }

               if (component_list.length > 0) {
                  logger.trace(`entity '${entity_id}': applying add components [${component_list.map((c) => c[0].name).join(', ')}]...`);

                  try {
                     await world.component_add_multiple_direct(entity_id, component_list);
                  } catch (e) {
                     {
                        const message = `   -> error applying add components for entity '${entity_id}'\n${e.message}`;

                        logger.critical(message);
                        throw new Error(message, { cause: e });
                     }
                  }
               }
            }
         }

         if (cmd_buffer.delete_entity_commands.size > 0) {
            const deletes_to_process = new Set(cmd_buffer.delete_entity_commands);

            logger.trace(`deleting ${deletes_to_process.size} entities: [${[...deletes_to_process].join(', ')}]...`);

            try {
               await world.entity_delete_multiple_direct([...deletes_to_process]);
            } catch (e) {
               {
                  const message = `   -> error applying delete entities command\n${e.message}`;

                  logger.critical(message);
                  throw new Error(message, { cause: e });
               }
            }
         }

         cmd_buffer.clear();

         logger.trace('--- END ---');
      }
   }
}