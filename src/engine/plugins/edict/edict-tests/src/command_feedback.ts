'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/edict/edict-tests/src/command_feedback.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { World } from '@eldritch-engine/ecs-core/world';
import type { IWorldStorageBackend } from '@eldritch-engine/ecs-core/types/world_storage_backend';

import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';

import { DefaultPlugins } from '@eldritch-engine/ecs-core/ecs/default_plugins';

import { get_component_id } from '@eldritch-engine/ecs-core/registries';

import { ComponentName } from '@eldritch-engine/plugin-edict/ecs/components/name';
import { CommandNodeType } from '@eldritch-engine/plugin-edict/ecs/components/command_node';
import { ComponentCompiledCommand } from '@eldritch-engine/plugin-edict/ecs/components/runtime/compiled_command';
import { ComponentPermission } from '@eldritch-engine/plugin-edict/ecs/components/markers/permission';

import { ResourceRawCommandInput } from '@eldritch-engine/plugin-edict/ecs/resources/command_input';
import { ResourceCommandFeedback, FeedbackLevel } from '@eldritch-engine/plugin-edict/ecs/resources/command_feedback';

import { PluginEdict } from '@eldritch-engine/plugin-edict/ecs/plugin'

@Reflectable()
export class PermissionAdmin extends ComponentPermission {
}

export async function make_test(
   storage_backend: IWorldStorageBackend
) {
   describe('edict - command feedback system', () => {
      let world: World;

      let command_input: ResourceRawCommandInput;
      let feedback_resource: ResourceCommandFeedback;

      let sender_id: EntityId;

      before_each(async () => {
         world = new World({
            storage_backend,
            logger_options: {
               log_level: 2
            }
         });

         const edict_plugin = new PluginEdict();

         await world.add_plugins([
            new DefaultPlugins(),
            //
            edict_plugin
         ]);

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'heal' }],
               [ComponentCompiledCommand, {
                  full_path: ['heal'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 1n,
                  argument_parser_names: ['string', 'integer'],
                  permission_tag_ids: []
               }],
            ]
         });

         await world.entity_spawn_direct({
            components: [
               [ComponentName, { value: 'ban' }],
               [ComponentCompiledCommand, {
                  full_path: ['ban'],
                  path_node_types: [CommandNodeType.Literal],
                  full_path_hash: 2n,
                  argument_parser_names: ['string'],
                  permission_tag_ids: [get_component_id(PermissionAdmin)]
               }],
            ]
         });

         command_input = world.storage.get(ResourceRawCommandInput)!;
         feedback_resource = world.storage.get(ResourceCommandFeedback)!;
         sender_id = await world.entity_create_direct();

         await world.initialize();

         await world.tick();
      });

      it('should generate feedback for an unknown command', async () => {
         command_input.queue.push({
            raw_string: 'fly',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(feedback_resource.queue.length).to_be(1, 'one feedback message');
         const feedback = feedback_resource.queue[0]!;
         expect(feedback.recipient_entity_id).to_be(sender_id, 'recipient match');
         expect(feedback.level).to_be(FeedbackLevel.Error, 'level match');
         expect(feedback.message).to_be(`unknown command: 'fly'`, 'message content match');
      });

      it('should generate feedback for a command with incorrect argument types', async () => {
         command_input.queue.push({
            raw_string: 'heal notch hamburger',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(feedback_resource.queue.length).to_be(1, 'feedback generated');
         const feedback = feedback_resource.queue[0]!;
         expect(feedback.recipient_entity_id).to_be(sender_id, 'recipient match');
         expect(feedback.level).to_be(FeedbackLevel.Error, 'level match');
         expect(feedback.message).to_contain(`invalid integer format: 'hamburger'`, 'error content match');
      });

      it('should generate feedback for a command with too many arguments', async () => {
         command_input.queue.push({
            raw_string: 'heal notch 100 extra',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(feedback_resource.queue.length).to_be(1, 'feedback generated');
         const feedback = feedback_resource.queue[0]!;
         expect(feedback.recipient_entity_id).to_be(sender_id, 'recipient match');
         expect(feedback.level).to_be(FeedbackLevel.Error, 'level match');
         expect(feedback.message).to_contain('too many arguments provided', 'error content match');
      });

      it('should generate feedback for insufficient permissions', async () => {
         command_input.queue.push({
            raw_string: 'ban evil_user',
            sender_entity_id: sender_id
         });

         await world.tick();

         expect(feedback_resource.queue.length).to_be(1, 'feedback generated');
         const feedback = feedback_resource.queue[0]!;
         expect(feedback.recipient_entity_id).to_be(sender_id, 'recipient match');
         expect(feedback.level).to_be(FeedbackLevel.Error, 'level match');
         expect(feedback.message).to_contain(`you do not have permission to use the command 'ban'`, 'error content match');
      });

      it('should NOT generate feedback for a successful command', async () => {
         const admin_id = await world.entity_spawn_direct({
            components: [
               [PermissionAdmin, {}]
            ]
         });

         command_input.queue.push({
            raw_string: 'ban successful_ban',
            sender_entity_id: admin_id
         });

         await world.tick();

         expect(feedback_resource.queue.length).to_be(0, 'no error feedback');
      });
   });
}