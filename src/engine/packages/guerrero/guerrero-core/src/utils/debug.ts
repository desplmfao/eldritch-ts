'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/utils/debug.ts
 */

import type { NonFunctionProperties } from '@eldritch-engine/type-utils/index';
import type { SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

export interface DumpViewOptions {
   /** maximum depth to recurse into nested structs and collections (default: 10) */
   max_depth?: number;
   /** maximum number of elements to dump from a collection (default: 50) */
   max_elements?: number;
   /** whether to expand arrays and tuples (default: true) */
   expand_arrays?: boolean;
   /** whether to expand maps (default: false) */
   expand_maps?: boolean;
   /** whether to expand sets and sparsesets (default: false) */
   expand_sets?: boolean;
   /** whether to expand binary blobs (default: false) */
   expand_blobs?: boolean;
   /** whether to include raw pointer/offset properties (default: false) */
   include_pointers?: boolean;
}

export interface DumpState {
   /** */
   depth: number;
   /** */
   seen_objects: Set<any>;
   /** Tracks offset + constructor name to prevent false positives on first-property overlap */
   seen_memory: Map<ArrayBufferLike, Set<string>>;
}

/**
 * generates a plain, human readable javascript object from a guerrero view
 * 
 * useful for console.log debugging without dumping the entire typed array hierarchy
 */
export function dump_view<T>(
   view: T,
   //
   options: DumpViewOptions = {}
): NonFunctionProperties<T> {
   const state: DumpState = {
      depth: 0,
      seen_objects: new Set(),
      seen_memory: new Map()
   };

   return z_$dump_internal(view, options, state);
}

export function z_$dump_internal<T>(
   view: any,
   //
   options: DumpViewOptions,
   state: DumpState
): any {
   const max_depth = options.max_depth ?? 10;
   const max_elements = options.max_elements ?? 50;
   const expand_arrays = options.expand_arrays ?? true;
   const expand_maps = options.expand_maps ?? false;
   const expand_sets = options.expand_sets ?? false;
   const expand_blobs = options.expand_blobs ?? false;
   const include_pointers = options.include_pointers ?? false;

   if (view == null) {
      return view;
   }

   if (state.depth >= max_depth) {
      return `[max depth reached]`;
   }

   if (typeof view !== 'object') {
      if (typeof view === 'bigint') {
         return `${view}n`;
      }

      return view;
   }

   if (state.seen_objects.has(view)) {
      return `[circular Object]`;
   }

   state.seen_objects.add(view);

   const is_view = 'z_$byte_offset' in view
      && 'z_$buffer' in view
      && view.constructor != null
      && 'z_$schema' in view.constructor;

   let schema: SchemaLayout | undefined;

   if (is_view) {
      schema = view.constructor.z_$schema as SchemaLayout;
      const buffer = view.z_$buffer as ArrayBufferLike;
      const offset = view.z_$byte_offset as number;
      const ctor_name = view.constructor.name || 'unknown_view';

      let typed_offsets = state.seen_memory.get(buffer);

      if (!typed_offsets) {
         typed_offsets = new Set<string>();
         state.seen_memory.set(buffer, typed_offsets);
      }

      // Append constructor name to distinguish parent structs from their first properties
      const memory_key = `${offset}:${ctor_name}`;

      if (
         typed_offsets.has(memory_key)
         && schema?.total_size > 0
      ) {
         return `[circular Memory @${offset} (${ctor_name})]`;
      }

      typed_offsets.add(memory_key);
   }

   const next_state: DumpState = {
      ...state,
      depth: state.depth + 1
   };

   if (Array.isArray(view)) {
      if (!expand_arrays) {
         return `[Array length=${view.length}]`;
      }

      const count = Math.min(view.length, max_elements);
      const arr = [];

      for (let i = 0; i < count; i++) {
         arr.push(z_$dump_internal(view[i], options, next_state));
      }

      if (view.length > max_elements) {
         arr.push(`... ${view.length - max_elements} more items`);
      }

      return arr;
   }

   if (view instanceof Map) {
      if (!expand_maps) {
         return `[Map size=${view.size}]`;
      }

      const obj: Record<string, any> = {};
      let i = 0;

      for (const [k, v] of view.entries()) {
         if (i++ >= max_elements) {
            obj['...'] = `${view.size - max_elements} more items`;

            break;
         }

         const str_k = typeof k === 'object'
            ? JSON.stringify(z_$dump_internal(k, { max_depth: 1 }, next_state))
            : String(k);

         obj[str_k] = z_$dump_internal(v, options, next_state);
      }

      return obj;
   }

   if (view instanceof Set) {
      if (!expand_sets) {
         return `[Set size=${view.size}]`;
      }

      const arr = [];
      let i = 0;

      for (const v of view.values()) {
         if (i++ >= max_elements) {
            arr.push(`... ${view.size - max_elements} more items`);

            break;
         }

         arr.push(z_$dump_internal(v, options, next_state));
      }

      return arr;
   }

   if (
      ArrayBuffer.isView(view)
      && !is_view
   ) {
      if (!expand_blobs) {
         return `[TypedArray length=${(view as any).length}]`;
      }

      const arr = [];
      const length = (view as any).length;
      const count = Math.min(length, max_elements);

      for (let i = 0; i < count; i++) {
         arr.push((view as any)[i]);
      }

      if (length > max_elements) {
         arr.push(`... ${length - max_elements} more items`);
      }

      return arr;
   }

   if (is_view && schema) {
      if (
         'bytes' in view
         && typeof view.subarray === 'function'
      ) {
         if (!expand_blobs) {
            return `[Blob length=${view.length}]`;
         }

         const bytes = view.bytes;
         const count = Math.min(bytes.length, max_elements);
         const arr = [];

         for (let i = 0; i < count; i++) {
            arr.push(bytes[i]);
         }

         if (bytes.length > max_elements) {
            arr.push(`... ${bytes.length - max_elements} more items`);
         }

         return arr;
      }

      if (
         'size' in view
         && 'set' in view
         && 'entries' in view
         && typeof view.entries === 'function'
      ) {
         if (!expand_maps) {
            return `[Map size=${view.size}]`;
         }

         const obj: Record<string, any> = {};
         let i = 0;

         for (const [k, v] of view.entries()) {
            if (i++ >= max_elements) {
               obj['...'] = `${view.size - max_elements} more items`;

               break;
            }

            const dump_k = typeof k === 'object'
               ? JSON.stringify(z_$dump_internal(k, { max_depth: 1 }, next_state))
               : String(k);

            obj[dump_k] = z_$dump_internal(v, options, next_state);
         }

         return obj;
      }

      if (
         'size' in view
         && 'has' in view
         && typeof view.values === 'function'
         && !('set' in view)
      ) {
         const type_name = 'z_$dense' in view
            ? 'SparseSet'
            : 'Set';

         if (!expand_sets) {
            return `[${type_name} size=${view.size}]`;
         }

         const arr = [];
         let i = 0;

         for (const v of view.values()) {
            if (i++ >= max_elements) {
               arr.push(`... ${view.size - max_elements} more items`);

               break;
            }

            arr.push(z_$dump_internal(v, options, next_state));
         }

         return arr;
      }

      if (
         'length' in view
         && Symbol.iterator in view
      ) {
         if (!expand_arrays) {
            return `[Array length=${view.length}]`;
         }

         const arr = [];
         const count = Math.min(view.length, max_elements);

         for (let i = 0; i < count; i++) {
            const val = (
               'get' in view
               && typeof view.get === 'function'
            )
               ? view.get(i)
               : view[i as keyof typeof view];

            arr.push(z_$dump_internal(val, options, next_state));
         }

         if (view.length > max_elements) {
            arr.push(`... ${view.length - max_elements} more items`);
         }

         return arr;
      }

      if (schema.properties) {
         if (
            schema.properties.length > 0
            && !schema.properties?.[0]?.property_key
         ) {
            return {
               $error: 'RUNTIME_GUERRERO_DEBUG_SCHEMA must be enabled to dump structs',
               offset: view.z_$byte_offset
            };
         }

         const obj: Record<string, any> = {};

         for (const prop of schema.properties) {
            const key = prop.property_key as string;

            if (!key) {
               continue;
            }

            const val = view[key as keyof typeof view];

            obj[key] = z_$dump_internal(val, options, next_state);

            if (include_pointers) {
               if (
                  prop.binary_info?.is_dynamic
                  || prop.binary_info?.is_ptr
               ) {
                  const ptr_key = `${key}_ptr`;

                  if (ptr_key in view) {
                     obj[ptr_key] = view[ptr_key as keyof typeof view];
                  }
               }
            }
         }

         return obj;
      }

      return `[unknown View: ${view.constructor?.name || 'Anonymous'}]`;
   }

   const plain_obj: Record<string, any> = {};

   for (const key in view) {
      if (Object.prototype.hasOwnProperty.call(view, key)) {
         plain_obj[key] = z_$dump_internal(view[key], options, next_state);
      }
   }

   return plain_obj;
}