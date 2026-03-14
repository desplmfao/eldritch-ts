'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/core/core/src/ecs/systems/update_world_transforms.ts
 */

import { default_logger } from '@eldritch-engine/logger-core/logger';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, map, u32, sparseset } from '@eldritch-engine/type-utils/guerrero/markers';

import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { System } from '@eldritch-engine/ecs-core/types/system';
import type { EntityId } from '@eldritch-engine/ecs-core/types/entity';
import type { Query, Local } from '@eldritch-engine/ecs-core/types/markers';

import { ComponentChildOf } from '@eldritch-engine/ecs-core/ecs/components/relationship/child_of';

import { ComponentPosition } from '@self/ecs/components/position';
import { ComponentRotation } from '@self/ecs/components/rotation';
import { ComponentScale } from '@self/ecs/components/transform';
import { ComponentWorldTransform } from '@self/ecs/components/world_transform';

import type { mat4, quat, vec3 } from '@eldritch-engine/math/markers';

import { Mat4 } from '@eldritch-engine/math/cpu/mat4';
import { Quat } from '@eldritch-engine/math/cpu/quat';

import { degrees_to_radians } from '@eldritch-engine/math/cpu/lib/utils';

@Reflectable()
export class TransformSystemState {
   local_matrix_cache!: t<map<u32, mat4>>;
   processed_this_frame!: t<sparseset>;

   scratch_mat_t!: t<mat4>;
   scratch_mat_r!: t<mat4>;
   scratch_mat_s!: t<mat4>;
   scratch_quat!: t<quat>;
   scratch_vec_scale_default!: t<vec3>;
}

// TODO: is this positionsible using Relation and not using component_get? lol, i ported old code
export class SystemUpdateWorldTransforms extends System {
   override order = -90;

   state!: Local<TransformSystemState>;

   async update(
      world: IWorld,
      //
      transformable_entities_query: Query<ComponentPosition>
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      this.state.local_matrix_cache.clear();
      this.state.processed_this_frame.clear();

      this.state.scratch_vec_scale_default.x = 1;
      this.state.scratch_vec_scale_default.y = 1;
      this.state.scratch_vec_scale_default.z = 1;

      logger.trace(`updating world transforms for ${transformable_entities_query.length} potentially transformable entities`);

      for (const [entity_id] of transformable_entities_query) {
         if (!this.state.processed_this_frame.has(entity_id)) {
            await this.z_$calculate_and_set_world_transform(world, entity_id);
         }
      }
   }

   async z_$calculate_and_set_world_transform(
      world: IWorld,
      //
      entity_id: EntityId,
   ): Promise<t<mat4>> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      if (this.state.processed_this_frame.has(entity_id)) {
         const existing_transform = world.component_get(entity_id, ComponentWorldTransform);

         if (!existing_transform) {
            Mat4.identity(this.state.scratch_mat_t);

            return this.state.scratch_mat_t;
         }

         return existing_transform.data;
      }

      const [position, rotation, scale, child_of] = world.component_get_multiple(
         entity_id,
         [
            ComponentPosition,
            ComponentRotation,
            ComponentScale,
            //
            ComponentChildOf,
         ]
      );

      if (!position) {
         logger.trace(`entity '${entity_id}': missing component '${ComponentPosition.name}' during recursive transform calculation. skipping`);

         this.state.processed_this_frame.add(entity_id);

         Mat4.identity(this.state.scratch_mat_t);

         return this.state.scratch_mat_t;
      }

      let local_matrix = this.state.local_matrix_cache.get(entity_id);

      if (!local_matrix) {
         local_matrix = this.state.local_matrix_cache.emplace(entity_id);
      }

      Mat4.from_translation(this.state.scratch_mat_t, position.data);

      if (rotation) {
         Quat.from_euler(
            this.state.scratch_quat,
            degrees_to_radians(rotation.data[0]!),
            degrees_to_radians(rotation.data[1]!),
            degrees_to_radians(rotation.data[2]!)
         );

         Mat4.from_quat(this.state.scratch_mat_r, this.state.scratch_quat);
      } else {
         Mat4.identity(this.state.scratch_mat_r);
      }

      if (scale) {
         Mat4.from_scaling(this.state.scratch_mat_s, scale.data);
      } else {
         Mat4.from_scaling(this.state.scratch_mat_s, this.state.scratch_vec_scale_default);
      }

      Mat4.multiply(this.state.scratch_mat_t, this.state.scratch_mat_t, this.state.scratch_mat_r);
      Mat4.multiply(local_matrix, this.state.scratch_mat_t, this.state.scratch_mat_s);

      let final_world_matrix: t<mat4>;

      const existing_transform_comp = world.component_get(entity_id, ComponentWorldTransform);

      if (existing_transform_comp) {
         final_world_matrix = existing_transform_comp.data;
      } else {
         final_world_matrix = this.state.scratch_mat_t;
      }

      if (
         child_of
         && world.entity_is_alive(child_of.target_entity_id)
      ) {
         const parent_id = child_of.target_entity_id;

         const parent_world_matrix = await this.z_$calculate_and_set_world_transform(
            world,
            //
            parent_id,
         );

         Mat4.multiply(final_world_matrix, parent_world_matrix, local_matrix);
      } else {
         Mat4.copy(final_world_matrix, local_matrix);
      }

      if (!existing_transform_comp) {
         logger.trace(`entity '${entity_id}': adding new '${ComponentWorldTransform.name}'`);

         await world.component_add_multiple_direct(
            entity_id,
            [
               [ComponentWorldTransform, { data: final_world_matrix }]
            ]
         );
      }

      this.state.processed_this_frame.add(entity_id);

      logger.trace(`entity '${entity_id}': calculated and set world transform component`);

      return final_world_matrix;
   }
}