'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-adapter-browser/src/ecs/systems/poll_keyboard.ts
 */

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { DEVICE_ID_KEYBOARD } from '@eldritch-engine/plugin-input-core/types/device';

import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';

import { ResourceBrowserInputState } from '@self/ecs/resources/browser_input_state';
import { KEY_MAP } from '@self/key_map';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';
import type { IWorld } from '@eldritch-engine/ecs-core/types/world';

export class SystemPollKeyboard extends System {
   override order = -2_000_000_000;

   override initialize(
      world: IWorld,
      //
      browser_state: Res<ResourceBrowserInputState>
   ) {
      if (
         typeof window === 'undefined'
         || typeof document === 'undefined'
      ) {
         return false;
      }

      if (browser_state.dom_listeners.some(l => l.type === 'keydown')) {
         return true;
      }

      const handle_key = (event: KeyboardEvent, type: 'down' | 'up') => {
         if (event.repeat) {
            return;
         }

         // TODO: make this keybindable
         if (
            event.code === 'Escape'
            && type === 'down'
            && browser_state.is_pointer_locked
         ) {
            document.exitPointerLock();
         }

         browser_state.keyboard_queue.push({
            key: event.code,
            type: type,
            timestamp: event.timeStamp
         });

         if (browser_state.eager_reactive_trigger) {
            world.tick(Schedule.Subtick);
         }
      };

      const on_down = (e: KeyboardEvent) => handle_key(e, 'down');
      const on_up = (e: KeyboardEvent) => handle_key(e, 'up');

      document.addEventListener('keydown', on_down);
      document.addEventListener('keyup', on_up);

      browser_state.dom_listeners.push(
         {
            target: document,
            type: 'keydown',
            listener: on_down as EventListener
         },
         {
            target: document,
            type: 'keyup',
            listener: on_up as EventListener
         }
      );

      return true;
   }

   update(
      browser_state: Res<ResourceBrowserInputState>,
      raw_input: Res<ResourceRawInput>
   ) {
      for (const evt of browser_state.keyboard_queue) {
         const physical_key = KEY_MAP.get(evt.key);

         if (physical_key != null) {
            const event_data = {
               physical_input: physical_key,
               pressed: evt.type === 'down',
               value: evt.type === 'down' ? 1.0 : 0.0,
               timestamp: evt.timestamp,
               device_id: DEVICE_ID_KEYBOARD
            };

            raw_input.events.push(event_data);
         }
      }

      // @ts-expect-error
      browser_state.keyboard_queue.length = 0;
   }

   override cleanup(
      browser_state: Res<ResourceBrowserInputState>
   ) {
      if (!browser_state) {
         return true;
      }

      browser_state.dom_listeners = browser_state.dom_listeners
         .filter((l) => {
            if (
               l.type === 'keydown'
               || l.type === 'keyup'
            ) {
               l.target.removeEventListener(l.type, l.listener);

               return false;
            }

            return true;
         });

      return true;
   }
}