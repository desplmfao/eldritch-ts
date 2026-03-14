'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/entity.ts
 */

import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';
import type { Component, ComponentDefinition } from '@self/types/component';
import type { Bundle } from '@self/types/bundle';

/** */
export type EntityId = t<u32>;

/** 20 bits for the index = 1,048,576 max entities */
export const ENTITY_INDEX_BITS = 20;
/** 12 bits for the generation = 4096 generations */
export const ENTITY_GEN_BITS = 12;

/** */
export const ENTITY_INDEX_MASK = (1 << ENTITY_INDEX_BITS) - 1;
/** */
export const ENTITY_GEN_MASK = (1 << ENTITY_GEN_BITS) - 1;

/** */
export const ENTITY_MAX_INDEX = ENTITY_INDEX_MASK;

/** */
export const entity_id_none: EntityId = 0;

/** extracts the index part of an entity id */
export function entity_index(id: EntityId): number {
   return id & ENTITY_INDEX_MASK;
}

/** extracts the generation part of an entity id */
export function entity_generation(id: EntityId): number {
   return (id >>> ENTITY_INDEX_BITS) & ENTITY_GEN_MASK;
}

/** creates an entity id from an index and generation */
export function entity_id_create(index: number, generation: number): EntityId {
   return (index | (generation << ENTITY_INDEX_BITS)) >>> 0;
}

/** describes a recursive structure for spawning an entity and its children */
export interface EntitySpawnDefinition<T extends Component[] = Component[]> {
   /** an array of component definitions for this entity */
   components?: { [K in keyof T]: ComponentDefinition<T[K]> };
   /** an optional array of bundles to include. these are processed before `components` */
   bundles?: Bundle[];
   /** an optional array of child entity definitions, doesnt have type safety, im too lazy to figure it out */
   children?: readonly EntitySpawnDefinition<any>[];
}