'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/ecs/backends/ecs-storage-backend-archetype/src/ecs/resources/event.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, ref } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { Event } from '@eldritch-engine/ecs-core/types/event';

import { LITTLE_ENDIAN, NULLPTR } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

@Reflectable()
export class EventBuffer {
   /** array of references to event instances in the current frame */
   current!: t<ref<Event>[]>;

   /** array of references to event instances from the previous frame */
   prev!: t<ref<Event>[]>;
}

/** caches fixed-update events for reading */
@Reflectable()
export class ResourceEventFrameCacheFixed extends Resource {
   /** array of double-buffered event lists, indexed by event id */
   data!: t<EventBuffer[]>;

   get<T extends Event>(event_id: number): EventBuffer {
      let buffer = this.data[event_id];

      if (!buffer) {
         buffer = this.data.emplace(event_id);
      }

      return buffer;
   }

   append<T extends Event>(
      event_id: number,
      events: Readonly<T>[]
   ): void {
      const buffer = this.get(event_id);

      // .each?
      for (const e of events) {
         buffer.current.push(e);
      }
   }

   cycle(): void {
      const allocator = this.z_$allocator!;

      for (const buffer of this.data) {
         if (!buffer) {
            continue;
         }

         const prev_view = buffer.prev;
         const current_view = buffer.current;

         for (let i = 0; i < prev_view.length; i++) {
            const concrete_event = prev_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         // @ts-expect-error
         const old_prev_ptr = prev_view.z_$control_block_ptr;
         // @ts-expect-error
         const old_current_ptr = current_view.z_$control_block_ptr;

         // @ts-expect-error
         buffer.prev.z_$control_block_ptr = old_current_ptr;
         // @ts-expect-error
         buffer.current.z_$control_block_ptr = old_prev_ptr;

         buffer.current.clear();
      }
   }

   clear(): void {
      const allocator = this.z_$allocator!;

      for (const buffer of this.data) {
         if (!buffer) {
            continue;
         }

         const prev_view = buffer.prev;

         for (let i = 0; i < prev_view.length; i++) {
            const concrete_event = prev_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         prev_view.clear();

         const current_view = buffer.current;

         for (let i = 0; i < current_view.length; i++) {
            const concrete_event = current_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         current_view.clear();
      }

      this.data.clear();
   }
}

/** caches render-update events for reading (backend-specific implementation) */
@Reflectable()
export class ResourceEventFrameCacheRender extends Resource {
   /** array of double-buffered event lists, indexed by event id */
   data!: t<EventBuffer[]>;

   get<T extends Event>(event_id: number): EventBuffer {
      let buffer = this.data[event_id];

      if (!buffer) {
         buffer = this.data.emplace(event_id);
      }

      return buffer;
   }

   append<T extends Event>(
      event_id: number,
      events: Readonly<T>[]
   ): void {
      const buffer = this.get(event_id);

      for (const e of events) {
         buffer.current.push(e);
      }
   }

   cycle(): void {
      const allocator = this.z_$allocator!;

      for (const buffer of this.data) {
         if (!buffer) {
            continue;
         }

         const prev_view = buffer.prev;
         const current_view = buffer.current;

         for (let i = 0; i < prev_view.length; i++) {
            const concrete_event = prev_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         // @ts-expect-error
         const old_prev_ptr = prev_view.z_$control_block_ptr;
         // @ts-expect-error
         const old_current_ptr = current_view.z_$control_block_ptr;

         // @ts-expect-error
         buffer.prev.z_$control_block_ptr = old_current_ptr;
         // @ts-expect-error
         buffer.current.z_$control_block_ptr = old_prev_ptr;

         buffer.current.clear();
      }
   }

   clear(): void {
      const allocator = this.z_$allocator!;

      for (const buffer of this.data) {
         if (!buffer) {
            continue;
         }

         const prev_view = buffer.prev;

         for (let i = 0; i < prev_view.length; i++) {
            const concrete_event = prev_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         prev_view.clear();

         const current_view = buffer.current;

         for (let i = 0; i < current_view.length; i++) {
            const concrete_event = current_view[i];

            if (concrete_event) {
               concrete_event.free();
               allocator.free(concrete_event.z_$byte_offset);
            }
         }

         current_view.clear();
      }

      this.data.clear();
   }
}