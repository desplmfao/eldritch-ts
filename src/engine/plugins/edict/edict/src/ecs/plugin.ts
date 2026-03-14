'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/plugin.ts
 */

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';

import { Plugin } from '@eldritch-engine/ecs-core/types/plugin';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { EntityId, EntitySpawnDefinition } from '@eldritch-engine/ecs-core/types/entity';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { ResourceCommandBuffer as CoreResourceCommandBuffer } from '@eldritch-engine/ecs-core/ecs/resources/command_buffer';
import { ResourceRelationshipRegistry } from '@eldritch-engine/ecs-core/ecs/resources/relationship';
import { register_in_all_logic_schedules } from '@eldritch-engine/ecs-core/ecs/default_plugins';
import { relationship_register } from '@eldritch-engine/ecs-core/operations/relationship';

import { ComponentParentCommand } from '@self/ecs/components/relationship/subcommand/parent_command';
import { ComponentSubcommands } from '@self/ecs/components/relationship/subcommand/subcommands';
import { ComponentAliasOf } from '@self/ecs/components/relationship/alias/alias_of';
import { ComponentAliasedBy } from '@self/ecs/components/relationship/alias/aliased_by';

import { ComponentMatchedCommand } from '@self/ecs/components/runtime/matched_command';
import { ComponentParsedCommand } from '@self/ecs/components/runtime/parsed_command';
import { ComponentCommandInvocation } from '@self/ecs/components/runtime/command_invocation';
import { ComponentCommandMatches, ComponentCommandParses, ComponentCommandInvocations } from '@self/ecs/components/runtime/targets';

import { SystemRelationshipParentCommandAdded } from '@self/ecs/systems/events/relationship/subcommand/parent_command_added';
import { SystemRelationshipParentCommandRemoved } from '@self/ecs/systems/events/relationship/subcommand/parent_command_removed';
import { SystemOnAliasedByRemoved } from '@self/ecs/systems/events/relationship/alias/aliased_by_removed';
import { SystemCompileOnNodeAdded } from '@self/ecs/systems/events/compile_on_node_added';
import { SystemCompileOnSubcommandRemoved } from '@self/ecs/systems/events/compile_on_subcommand_removed';
import { SystemRecompileOnGraphChange } from '@self/ecs/systems/events/recompile_on_graph_change';
import { SystemCommandLinker } from '@self/ecs/systems/events/system_command_linker';

import { ResourceRawCommandInput } from '@self/ecs/resources/command_input';
import { ResourceArgumentParserRegistry } from '@self/ecs/resources/argument_parser_registry';
import { ResourceCommandTrie } from '@self/ecs/resources/command_trie';
import { ResourceCommandFeedback } from '@self/ecs/resources/command_feedback';
import { ResourceSystemCommandRegistry } from '@self/ecs/resources/system_command_registry';
import { ResourceRecompileQueue } from '@self/ecs/resources/recompile_queue';

import { SystemApplyCommandSpawns } from '@self/ecs/systems/apply_command_spawns';
import { SystemBuildCommandTrie } from '@self/ecs/systems/build_command_trie';
import { SystemMatchCommands } from '@self/ecs/systems/match_commands';
import { SystemResolveAlias } from '@self/ecs/systems/resolve_alias';
import { SystemParseArguments } from '@self/ecs/systems/parse_arguments';
import { SystemCheckPermissions } from '@self/ecs/systems/check_permissions';
import { SystemExecuteCommands } from '@self/ecs/systems/execute_commands';
import { SystemExecutedCommandsCleanup } from '@self/ecs/systems/executed_commands_cleanup';
import { SystemProcessRecompileQueue } from '@self/ecs/systems/process_recompile_queue';

import { boolean_parser, parse_float, parse_greedy_string_array, parse_integer, parse_string, parse_string_quotable } from '@self/ecs/parsers';
import { world_command_spawn_direct } from '@self/ecs/compile_command_helper';

import type { IResourceCommandBuffer, IWorldMixin } from '@self/types/world_mixin';

declare module '@eldritch-engine/ecs-core/types/world' {
   interface IWorld extends IWorldMixin { }
}

// @ts-expect-error
declare module '@eldritch-engine/ecs-core/world' {
   interface World extends IWorldMixin { }
}

declare module '@eldritch-engine/ecs-core/ecs/resources/command_buffer' {
   interface ResourceCommandBuffer extends IResourceCommandBuffer { }
}


export class PluginEdict extends Plugin {
   async build(
      world: IWorld,
      relationship_registry: Res<ResourceRelationshipRegistry>
   ): Promise<boolean> {
      // TODO: move this into its own class, like i do for the ecs history
      {
         const r_command_buffer = world.storage.get(CoreResourceCommandBuffer)!;
         r_command_buffer.command_spawn_commands = [];

         world.command_spawn_defer = function (
            this: IWorld,
            definition: EntitySpawnDefinition
         ): void {
            r_command_buffer.command_spawn_commands.push(definition);
         };

         world.command_spawn_direct = async function (
            this: IWorld,
            definition: EntitySpawnDefinition
         ): Promise<EntityId> {
            return await world_command_spawn_direct(this, definition, null);
         }
      }

      relationship_register(
         relationship_registry,
         ComponentParentCommand,
         ComponentSubcommands,
         { linked_spawn: true }
      );

      relationship_register(
         relationship_registry,
         ComponentAliasOf,
         ComponentAliasedBy,
         { linked_spawn: false }
      );

      relationship_register(
         relationship_registry,
         ComponentMatchedCommand,
         ComponentCommandMatches,
         { linked_spawn: false }
      );

      relationship_register(
         relationship_registry,
         ComponentParsedCommand,
         ComponentCommandParses,
         { linked_spawn: false }
      );

      relationship_register(
         relationship_registry,
         ComponentCommandInvocation,
         ComponentCommandInvocations,
         { linked_spawn: false }
      );

      world.resource_add_direct([ResourceArgumentParserRegistry, {}]);
      world.resource_add_direct([ResourceRawCommandInput, {}]);
      world.resource_add_direct([ResourceCommandTrie, {}]);
      world.resource_add_direct([ResourceCommandFeedback, {}]);
      world.resource_add_direct([ResourceSystemCommandRegistry, {}]);
      world.resource_add_direct([ResourceRecompileQueue, {}]);

      const arg_parsers = world.storage.get(ResourceArgumentParserRegistry)!;
      arg_parsers.parsers.set('boolean', boolean_parser);
      arg_parsers.parsers.set('string', parse_string_quotable);
      arg_parsers.parsers.set('word', parse_string);
      arg_parsers.parsers.set('greedy_words', parse_greedy_string_array);
      arg_parsers.parsers.set('integer', parse_integer);
      arg_parsers.parsers.set('float', parse_float);

      await register_in_all_logic_schedules(
         this.scheduler,
         [
            new SystemRelationshipParentCommandAdded(),
            new SystemRelationshipParentCommandRemoved(),
            //
            new SystemCompileOnNodeAdded(),
            new SystemCompileOnSubcommandRemoved(),
            //
            new SystemRecompileOnGraphChange(),
            //
            new SystemCommandLinker(),
            //
            new SystemOnAliasedByRemoved()
         ]
      );

      await this.scheduler.system_add_multiple([
         [Schedule.FixedUpdate, new SystemMatchCommands()],
         [Schedule.FixedUpdate, new SystemResolveAlias()],
         [Schedule.FixedUpdate, new SystemCheckPermissions()],
         [Schedule.FixedUpdate, new SystemParseArguments()],
         //
         [Schedule.FixedLastUpdate, new SystemProcessRecompileQueue()],
         [Schedule.FixedLastUpdate, new SystemBuildCommandTrie()],
         [Schedule.FixedLastUpdate, new SystemExecuteCommands()],
         [Schedule.FixedLastUpdate, new SystemExecutedCommandsCleanup()],
         //
         [Schedule.FixedUpdateFlush, new SystemApplyCommandSpawns()]
      ]);

      return true;
   }
}