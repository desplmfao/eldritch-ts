'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/ecs-core/src/registries.ts
 */

import { define_abstract_registry } from '@eldritch-engine/guerrero-core/utils/registry';
import { default_logger } from '@eldritch-engine/logger-core/logger';

import { Component, type ComponentConstructor } from '@self/types/component';
import { Resource, type ResourceConstructor } from '@self/types/resource';
import { Event, type EventConstructor } from '@self/types/event';
import { System, type SystemConstructor } from '@self/types/system';
import { Plugin, type PluginConstructor } from '@self/types/plugin';

/**
 * internal storage populated by the build system
 *
 * contains factory functions to resolve circular dependencies
 */
export const INTERNAL_COMPONENTS = define_abstract_registry<ComponentConstructor>(Component);

/**
 * the master registry of all component types in the project
 * 
 * this array is populated by `initialize_registries` at runtime
 */
export const ALL_COMPONENTS: (ComponentConstructor | null)[] = [];

/**
 * internal storage populated by the build system
 *
 * contains factory functions to resolve circular dependencies
 */
export const INTERNAL_RESOURCES = define_abstract_registry<ResourceConstructor>(Resource);

/**
 * the master registry of all resource types in the project
 * 
 * this array is populated by `initialize_registries` at runtime
 */
export const ALL_RESOURCES: (ResourceConstructor | null)[] = [];

/**
 * internal storage populated by the build system
 *
 * contains factory functions to resolve circular dependencies
 */
export const INTERNAL_EVENTS = define_abstract_registry<EventConstructor>(Event);

/**
 * dynamic registry for event types
 * 
 * this array is populated by `initialize_registries` at runtime
 */
export const ALL_EVENT_TYPES: (EventConstructor | null)[] = [];

/**
 * internal storage populated by the build system
 *
 * contains factory functions to resolve circular dependencies
 */
export const INTERNAL_SYSTEMS = define_abstract_registry<SystemConstructor>(System);

/**
 * dynamic registry for system types
 * 
 * this array is populated by `initialize_registries` at runtime
 */
export const ALL_SYSTEM_TYPES: (SystemConstructor | null)[] = [];

/**
 * internal storage populated by the build system
 *
 * contains factory functions to resolve circular dependencies
 */
export const INTERNAL_PLUGINS = define_abstract_registry<PluginConstructor>(Plugin);

/**
 * dynamic registry for plugin types
 * 
 * this array is populated by `initialize_registries` at runtime
 */
export const ALL_PLUGIN_TYPES: (PluginConstructor | null)[] = [];

export let registry_initialized = false;

function populate_registry<T>(
   internal_registry: (null | (() => T) | T)[],
   target_registry: (T | null)[]
) {
   target_registry.length = internal_registry.length;

   for (let i = 0; i < internal_registry.length; i++) {
      const entry = internal_registry[i];

      const is_factory = typeof entry === 'function'
         && !('prototype' in entry);

      const ctor = (is_factory
         ? (entry as () => T)()
         : entry)!;

      if (ctor) {
         target_registry[i] = ctor as T;
      }
   }
}

/**
 * initializes the registries by resolving the factory functions from the build system
 * 
 * this must be called after all modules have been loaded but before the engine starts
 */
export function initialize_registries() {
   if (registry_initialized) {
      return;
   }

   populate_registry(INTERNAL_COMPONENTS, ALL_COMPONENTS);
   populate_registry(INTERNAL_RESOURCES, ALL_RESOURCES);
   populate_registry(INTERNAL_EVENTS, ALL_EVENT_TYPES);
   populate_registry(INTERNAL_SYSTEMS, ALL_SYSTEM_TYPES);
   populate_registry(INTERNAL_PLUGINS, ALL_PLUGIN_TYPES);

   registry_initialized = true;
}

function get_registry_id<T extends { z_$cached_id?: number, z_$ids?: any[], name: string; }>(
   ctor: T,
   registry: (T | null)[],
   base_class: any
): number {
   if (ctor.z_$cached_id != null) {
      return ctor.z_$cached_id;
   }

   if (ctor.z_$ids) {
      const ids = ctor.z_$ids;

      for (let i = 0; i < ids.length; i += 2) {
         if (ids[i] === base_class) {
            const id = ids[i + 1] as number;

            ctor.z_$cached_id = id;

            return id;
         }
      }
   }

   if (!registry_initialized) {
      initialize_registries();
   }

   const id = registry.indexOf(ctor);

   if (id !== -1) {
      ctor.z_$cached_id = id;
   }

   /// #if IS_SAFETY_ENABLED
   if (id === -1) {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      // if this fires it should only be in tests, not real environments
      logger.warn(`${base_class.name} '${ctor.name}' not found in registry`);
   }
   /// #endif

   return id;
}

/**
 * retrieves the numeric type id for a component constructor
 *
 * @param ctor the component class
 */
export function get_component_id(ctor: ComponentConstructor): number {
   return get_registry_id(ctor, ALL_COMPONENTS, Component);
}

/**
 * retrieves the component constructor for a numeric type id
 *
 * @param id the type id
 */
export function get_component_ctor(id: number): ComponentConstructor | undefined {
   if (!registry_initialized) {
      initialize_registries();
   }

   return ALL_COMPONENTS[id]
      || undefined;
}

/**
 * retrieves the numeric type id for a resource constructor
 *
 * @param ctor the resource class
 */
export function get_resource_id(ctor: ResourceConstructor): number {
   return get_registry_id(ctor, ALL_RESOURCES, Resource);
}

/**
 * retrieves the resource constructor for a numeric type id
 *
 * @param id the type id
 */
export function get_resource_ctor(id: number): ResourceConstructor | undefined {
   if (!registry_initialized) {
      initialize_registries();
   }

   return ALL_RESOURCES[id]
      || undefined;
}

/**
 * retrieves or assigns a unique numeric id for an event constructor
 * 
 * @param ctor the event class constructor
 */
export function get_event_id(ctor: EventConstructor): number {
   return get_registry_id(ctor, ALL_EVENT_TYPES, Event);
}

/**
 * retrieves the event constructor for a numeric type id
 *
 * @param id the type id
 */
export function get_event_ctor(id: number): EventConstructor | undefined {
   if (!registry_initialized) {
      initialize_registries();
   }

   return ALL_EVENT_TYPES[id]
      || undefined;
}

/**
 * retrieves or assigns a unique numeric id for a system constructor
 * 
 * @param ctor the system class constructor
 */
export function get_system_id(ctor: SystemConstructor | Function): number {
   return get_registry_id(ctor, ALL_SYSTEM_TYPES, System);
}

/**
 * retrieves or assigns a unique numeric id for a plugin constructor
 * 
 * @param ctor the plugin class constructor
 */
export function get_plugin_id(ctor: PluginConstructor | Function): number {
   return get_registry_id(ctor, ALL_PLUGIN_TYPES, Plugin);
}