'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/types/markers.ts
 */

import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { Component } from '@self/types/component';
import type { ResourceConstructor } from '@self/types/resource';
import type { EntityId } from '@self/types/entity';
import type { RelationshipBase } from '@self/types/relationship';
import type { System } from '@self/types/system';

/**
 * a marker type used in system method parameters to request a mutable reference to a specific resource
 *
 * @template R - the resource class constructor
 *
 * @example
 * ```ts
 * // to get a mutable reference:
 * update(config: Res<GameConfig>) {
 *    config.difficulty = 10;
 * }
 *
 * // to get a readonly reference:
 * update(config: Res<Readonly<GameConfig>>) {
 *    console.log(config.difficulty);
 * }
 * ```
 */
export type Res<R extends (
   InstanceType<ResourceConstructor>
)> =
   R
   & { z_$tddi: true; };

/**
 * a filter for a `Query` that specifies components an entity **must have**
 *
 * @template T - a tuple of component types
 *
 * @example
 * ```ts
 * // query for entities that have Position AND a Player tag
 * update(query: Query<[Position], [With<Player>]>) {
 *   // ...
 * }
 * ```
 */
export type With<T extends (
   Readonly<(Component | Readonly<Component> | undefined)[]> |
   (Component | Readonly<Component> | undefined)
)> =
   T
   & { z_$tddi: true; };

/**
 * a filter for a `Query` that specifies components an entity **must NOT have**
 *
 * @template T - a tuple of component types
 *
 * @example
 * ```ts
 * // query for entities that have Position but NOT a Dead tag
 * update(query: Query<[Position], [Without<Dead>]>) {
 *   // ...
 * }
 * ```
 * 
 * @example
 * ```ts
 * // query for entities that have Position that are NOT `Dead` and also NOT `Player`
 * update(query: Query<[Position], [Without<[Dead, Player]>]>) {
 *   // ...
 * }
 * ```
 */
export type Without<T extends (
   Readonly<(Component | Readonly<Component> | undefined)[]>
   | (Component | Readonly<Component> | undefined)
)> =
   T
   & { z_$tddi: true; };

/**
 * a filter for a `Query` that matches entities where the specified component(s) have been modified since the last time this system ran
 * 
 * @template T - a component type or tuple of component types
 * 
 * @example
 * ```ts
 * // query for entities with Position where the Position component has changed
 * update(query: Query<[Position], [Mutated<Position>]>) {
 *    // ...
 * }
 * ```
 */
export type Mutated<T extends (
   Readonly<(Component | Readonly<Component> | undefined)[]>
   | (Component | Readonly<Component> | undefined)
)> =
   T
   & { z_$tddi: true; };

/**
 * a filter for a `Query` that matches entities where the specified component(s) 
 * were **added** to the entity during the current tick
 * 
 * @template T - a component type or tuple of component types
 * 
 * @example
 * ```ts
 * // query for entities that just had a Sprite component added
 * update(query: Query<[Sprite], [Added<Sprite>]>) {
 *    // ...
 * }
 * ```
 */
export type Added<T extends (
   Readonly<(Component | Readonly<Component> | undefined)[]>
   | (Component | Readonly<Component> | undefined)
)> =
   T
   & { z_$tddi: true; };

/**
 * a filter for a `Query` that matches entities where the specified component(s)
 * were **removed** from the entity during the current tick
 *
 * note: the component data is no longer available on the entity. this filter is strictly for identifying the entity
 *
 * @template T - a component type or tuple of component types
 *
 * @example
 * ```ts
 * // query for entities that just lost the Buff component
 * update(query: Query<[EntityId], [Removed<Buff>]>) {
 *    // ...
 * }
 * ```
 */
export type Removed<T extends (
   Readonly<(Component | Readonly<Component> | undefined)[]>
   | (Component | Readonly<Component> | undefined)
)> =
   T
   & { z_$tddi: true; };

/** @internal */
export type QueryFilter =
   (
      With<any>
      | Without<any>
      | Mutated<any>
      | Added<any>
      | Removed<any>
      | undefined
   )
   & { z_$tddi: true; };

/**
 * a marker type used in `Query` components list to fetch a component from a related entity
 * 
 * @template ComponentType - the component to fetch from the target entity
 * @template RelationshipType - the relationship component on the *current* entity that points to the target
 * 
 * @example
 * ```ts
 * // get the current entity's position, and the position of its parent (via ChildOf relation)
 * update(query: Query<[Position, Related<Position, ChildOf>]>) {
 *    for (const [id, [pos, parent_pos]] of query) {
 *       // parent_pos comes from the entity id stored in ChildOf.target_entity_id on the current entity
 *       // if parent_pos is undefined, either the relationship doesn't exist or the target doesn't have the component
 *    }
 * }
 * ```
 */
export type Related<
   ComponentType extends (
      Component
      | Readonly<Component>
      | undefined
   ),
   RelationshipType extends RelationshipBase
> =
   ComponentType
   & { z_$tddi: true; };

/**
 * a marker type for system parameters that injects an async iterator over entities matching a set of criteria
 * 
 * this is the primary way systems access and mutate component data
 *
 * @template ComponentsTuple - a tuple specifying the component types to access for each entity. by default, components are mutable. wrap a component type with `Readonly<T>` for immutable access
 * @template FilterTuple - an optional tuple of `With<...>` or `Without<...>` filters to further refine the query
 *
 * @example
 * ```ts
 * // query for entities with a mutable Position and a read-only Velocity, that also have a Player tag and do not have a Dead tag
 * update(
 *    query: Query<[Position, Readonly<Velocity>], [With<Player>, Without<Dead>]>
 * ) {
 *    for await (const [entity_id, [pos, vel]] of query) {
 *       // pos is mutable, vel is readonly
 *       pos.x += vel.x;
 *    }
 * }
 * ```
 */
export type Query<
   Components extends (
      Component
      | Readonly<Component>
      | undefined
      | readonly (
         Component
         | Readonly<Component>
         | undefined
      )[]
   ),
   Filters extends (
      Readonly<(QueryFilter | undefined)[]>
   ) = readonly (QueryFilter | undefined)[]
> =
   (
      [
         entity_id: EntityId,
         components: Components extends readonly any[]
         ? { -readonly [K in keyof Components]: Components[K] }
         : [Components]
      ][]
   )
   & { z_$tddi: true; };

/**
 * a marker type for injecting system-local state
 *
 * the state is initialized to an empty object `{}` when the system is created
 * and persists across all updates for that specific system instance
 *
 * @template T - the type of the local state object
 *
 * @example
 * ```ts
 * interface MySystemState { click_count: number; }
 *
 * class MySystem extends System {
 *    update(local: Local<MySystemState>) {
 *       local.click_count++;
 *    }
 * }
 * ```
 */
export type Local<T extends (
   object
)> =
   T
   & { z_$tddi: true; };

/**
 * helper type to define the input object for an event
 *
 * it makes all properties optional and unwraps guerrero markers
 */
export type EventInput<T> = {
   [K in keyof T]?:
   NonNullable<T[K]> extends Component ? T[K] :
   NonNullable<T[K]> extends readonly Component[] ? T[K] :
   t<T[K]>
};

/**
 * a marker type for injecting an event writer
 * 
 * allows systems to send events to the engine's event bus
 *
 * the engine automatically routes events to the correct channel based on the system's schedule
 * 
 * @template T - the event type (class) to send
 */
export type EventWriter<T extends object> =
   {
      send(event: EventInput<T>): void;
   }
   & { z_$tddi: true; };

/**
 * a marker type for injecting an event reader
 * 
 * allows systems to receive events from the engine's event bus
 *
 * the reader is automatically configured to read from the appropriate cache populated by previous stages
 * 
 * @template T - the event type (class) to read
 */
export type EventReader<T extends object = any> =
   Iterable<T>
   & {
      length(): number;
      is_empty(): boolean;
   }
   & { z_$tddi: true; };

/**
 * a marker type to indicate that a dependency is optional
 *
 * if the dependency cannot be resolved, the parameter will be `undefined` instead of throwing an error
 *
 * @template T - the injection type to wrap
 *
 * @example
 * ```ts
 * update(opt_config: Option<Res<GameConfig>>) {
 *    if (opt_config) {
 *       // use config
 *    }
 * }
 * ```
 */
export type Option<T> =
   (T & { z_$tddi: true; })
   | undefined;

/**
 * a marker type to attempt injecting the first dependency, and if it fails, try the second
 *
 * useful for fallback resources or configuration overrides
 *
 * @template A - the primary injection type
 * @template B - the fallback injection type
 *
 * @example
 * ```ts
 * update(config: Or<Res<LevelConfig>, Res<DefaultConfig>>) {
 *    // config will be LevelConfig if it exists, otherwise DefaultConfig.
 *    // if neither exists, this throws (unless wrapped in Option)
 * }
 * ```
 */
export type Or<A, B> =
   (A & { z_$tddi: true; })
   | (B & { z_$tddi: true; });