'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict/src/ecs/suggesters.ts
 */

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import type { ResourceArgumentParserRegistry } from '@self/ecs/resources/argument_parser_registry';

import { CommandNodeType, ComponentCommandNode } from '@self/ecs/components/command_node';
import { ComponentArgType } from '@self/ecs/components/arg_type';
import { ComponentName } from '@self/ecs/components/name';

import { ComponentParentCommand } from '@self/ecs/components/relationship/subcommand/parent_command';
import { ComponentSubcommands } from '@self/ecs/components/relationship/subcommand/subcommands';

import type { CommandSuggestion } from '@self/types/command_suggestion';

export async function get_children_suggestions(
   world: IWorld,
   //
   parent_id: EntityId | undefined,
   //
   parsers: ResourceArgumentParserRegistry,
   //
   partial_word: string
): Promise<CommandSuggestion[]> {
   const suggestions: CommandSuggestion[] = [];
   const children_ids: EntityId[] = [];

   if (parent_id == null) {
      const roots = world.entity_find_multiple_direct([ComponentCommandNode, ComponentName]);

      for (const root_id of roots) {
         if (!world.component_has(root_id, ComponentParentCommand)) {
            children_ids.push(root_id);
         }
      }
   } else {
      const subcommands = world.component_get(parent_id, ComponentSubcommands);

      if (subcommands) {
         for (const child_id of subcommands.source_entities.values()) {
            children_ids.push(child_id);
         }
      }
   }

   for (const child_id of children_ids) {
      const node_comp = world.component_get(child_id, ComponentCommandNode);

      if (!node_comp) {
         continue;
      }

      if (node_comp.type === CommandNodeType.Argument) {
         const arg_type = world.component_get(child_id, ComponentArgType);

         if (arg_type) {
            const parser = parsers.parsers.get(arg_type.type_name);

            if (parser?.get_suggestions) {
               const arg_suggestions = await parser.get_suggestions(world, partial_word);

               suggestions.push(...arg_suggestions);
            }
         }
      } else {
         const name_comp = world.component_get(child_id, ComponentName);

         if (
            name_comp
            && name_comp.value.toLowerCase().startsWith(partial_word.toLowerCase())
         ) {
            suggestions.push({
               text: name_comp.value
            });
         }
      }
   }

   return suggestions;
}

export async function get_command_suggestions(
   world: IWorld,
   parsers: ResourceArgumentParserRegistry,
   partial_input: string
): Promise<CommandSuggestion[]> {
   const is_trailing_space = partial_input.endsWith(' ');

   const words = partial_input
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);

   if (partial_input.trim() === '') {
      return get_children_suggestions(world, undefined, parsers, '');
   }

   let current_parent_id: EntityId | undefined;

   for (
      let i = 0; i < words.length - 1
      || (
         is_trailing_space
         && i < words.length
      ); i++
   ) {
      const word = words[i]!;

      const children = await get_children_suggestions(world, current_parent_id, parsers, word);

      let next_parent_id: EntityId | null = null;

      const literal_match = children
         .find((c) => c.text === word);

      if (literal_match) {
         const all_nodes = world.entity_find_multiple_direct([ComponentName]);

         for (const node_id of all_nodes) {
            const name = world.component_get(node_id, ComponentName);
            const parent = world.component_get(node_id, ComponentParentCommand);

            if (
               name?.value === word
               && parent?.target_entity_id == current_parent_id
            ) {
               next_parent_id = node_id;

               break;
            }
         }
      } else {
         const subcommands = current_parent_id
            ? world.component_get(current_parent_id, ComponentSubcommands)
            : undefined;

         const potential_children: EntityId[] = subcommands
            ? [...subcommands.source_entities.values()]
            : [...world.entity_find_multiple_direct([ComponentCommandNode, ComponentName])]
               .filter((id) => !world.component_has(id, ComponentParentCommand));

         for (const child_id of potential_children) {
            if (world.component_get(child_id, ComponentCommandNode)?.type === CommandNodeType.Argument) {
               next_parent_id = child_id;

               break;
            }
         }
      }

      if (next_parent_id == null) {
         return [];
      }

      current_parent_id = next_parent_id;
   }

   const partial_word = is_trailing_space
      ? ''
      : words[words.length - 1]!;

   return get_children_suggestions(world, current_parent_id, parsers, partial_word);
}