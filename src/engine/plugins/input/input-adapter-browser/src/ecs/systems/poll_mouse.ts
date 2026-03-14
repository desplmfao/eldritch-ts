'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-adapter-browser/src/ecs/systems/poll_mouse.ts
 */

import { System } from '@eldritch-engine/ecs-core/types/system';
import type { Res } from '@eldritch-engine/ecs-core/types/markers';

import { PhysicalKey } from '@eldritch-engine/plugin-input-core/types/physical_keys';
import { DEVICE_ID_MOUSE } from '@eldritch-engine/plugin-input-core/types/device';

import { ResourceRawInput } from '@eldritch-engine/plugin-input-core/ecs/resources/raw_input';

import { ResourceBrowserInputState } from '@self/ecs/resources/browser_input_state';
import type { IWorld } from '@eldritch-engine/ecs-core/types/world';
import { Schedule } from '@eldritch-engine/ecs-core/types/schedule';

const MAX_SINGLE_MOUSE_DELTA = 1_000;

export class SystemPollMouse extends System {
   override order = -2_000_000_000;

   override initialize(
      world: IWorld,
      browser_state: Res<ResourceBrowserInputState>
   ) {
      if (
         typeof window === 'undefined'
         || typeof document === 'undefined'
      ) {
         return false;
      }

      const canvas = document.querySelector('canvas') as HTMLCanvasElement;

      if (canvas) {
         browser_state.canvas_element = canvas;
      }

      const on_mouse_down = (e: MouseEvent) => {
         browser_state.mouse_button_queue.push({
            button: e.button,
            type: 'down',
            timestamp: e.timeStamp
         });

         if (browser_state.eager_reactive_trigger) {
            world.tick(Schedule.Subtick);
         }
      };

      const on_mouse_up = (e: MouseEvent) => {
         browser_state.mouse_button_queue.push({
            button: e.button,
            type: 'up',
            timestamp: e.timeStamp
         });

         if (browser_state.eager_reactive_trigger) {
            world.tick(Schedule.Subtick);
         }
      };

      const on_mouse_move = (e: MouseEvent) => {
         if (browser_state.is_pointer_locked) {
            let dx = e.movementX;
            let dy = e.movementY;

            if (Math.abs(dx) > MAX_SINGLE_MOUSE_DELTA) {
               dx = Math.sign(dx) * MAX_SINGLE_MOUSE_DELTA;
            }

            if (Math.abs(dy) > MAX_SINGLE_MOUSE_DELTA) {
               dy = Math.sign(dy) * MAX_SINGLE_MOUSE_DELTA;
            }

            browser_state.accumulated_mouse_x = browser_state.accumulated_mouse_x + dx;
            browser_state.accumulated_mouse_y = browser_state.accumulated_mouse_y + dy;

            if (browser_state.eager_reactive_trigger) {
               world.tick(Schedule.Subtick);
            }
         }
      };

      const on_wheel = (e: WheelEvent) => {
         if (browser_state.is_pointer_locked) {
            e.preventDefault();
         }

         const dy = e.deltaY !== 0
            ? -Math.sign(e.deltaY)
            : 0;

         const dx = e.deltaX !== 0
            ? Math.sign(e.deltaX)
            : 0;

         browser_state.accumulated_wheel_x = browser_state.accumulated_wheel_x + dx;
         browser_state.accumulated_wheel_y = browser_state.accumulated_wheel_y + dy;

         if (browser_state.eager_reactive_trigger) {
            world.tick(Schedule.Subtick);
         }
      };

      const on_pointer_lock_change = () => {
         browser_state.is_pointer_locked = (document.pointerLockElement === browser_state.canvas_element);

         if (!browser_state.is_pointer_locked) {
            browser_state.accumulated_mouse_x = 0;
            browser_state.accumulated_mouse_y = 0;
         }
      };

      const on_canvas_click = () => {
         if (
            !browser_state.is_pointer_locked
            && browser_state.canvas_element
         ) {
            browser_state.canvas_element.requestPointerLock();
         }
      };

      document.addEventListener('mousedown', on_mouse_down);
      document.addEventListener('mouseup', on_mouse_up);
      document.addEventListener('mousemove', on_mouse_move);
      document.addEventListener('wheel', on_wheel, { passive: false });
      document.addEventListener('pointerlockchange', on_pointer_lock_change);

      if (browser_state.canvas_element) {
         browser_state.canvas_element.addEventListener('click', on_canvas_click);

         browser_state.dom_listeners.push({
            target: browser_state.canvas_element,
            type: 'click',
            listener: on_canvas_click
         });
      }

      browser_state.dom_listeners.push(
         {
            target: document,
            type: 'mousedown',
            listener: on_mouse_down as EventListener
         },
         {
            target: document,
            type: 'mouseup',
            listener: on_mouse_up as EventListener
         },
         {
            target: document,
            type: 'mousemove',
            listener: on_mouse_move as EventListener
         },
         {
            target: document,
            type: 'wheel',
            listener: on_wheel as EventListener
         },
         {
            target: document,
            type: 'pointerlockchange',
            listener: on_pointer_lock_change as EventListener
         }
      );

      return true;
   }

   update(
      browser_state: Res<ResourceBrowserInputState>,
      raw_input: Res<ResourceRawInput>
   ) {
      for (const evt of browser_state.mouse_button_queue) {
         const physical_btn = this.z_$get_mouse_button_physical(evt.button);

         if (physical_btn != null) {
            raw_input.events.push({
               physical_input: physical_btn,
               pressed: evt.type === 'down',
               value: evt.type === 'down' ? 1.0 : 0.0,
               timestamp: evt.timestamp,
               device_id: DEVICE_ID_MOUSE
            });
         }
      }

      // @ts-expect-error
      browser_state.mouse_button_queue.length = 0

      if (browser_state.accumulated_mouse_x !== 0) {
         raw_input.events.push({
            physical_input: PhysicalKey.MouseMoveX,
            pressed: true,
            value: browser_state.accumulated_mouse_x,
            timestamp: performance.now(),
            device_id: DEVICE_ID_MOUSE
         });
      }

      if (browser_state.accumulated_mouse_y !== 0) {
         raw_input.events.push({
            physical_input: PhysicalKey.MouseMoveY,
            pressed: true,
            value: browser_state.accumulated_mouse_y,
            timestamp: performance.now(),
            device_id: DEVICE_ID_MOUSE
         });
      }

      if (browser_state.accumulated_wheel_x !== 0) {
         raw_input.events.push({
            physical_input: PhysicalKey.MouseWheelX,
            pressed: true,
            value: browser_state.accumulated_wheel_x,
            timestamp: performance.now(),
            device_id: DEVICE_ID_MOUSE
         });
      }

      if (browser_state.accumulated_wheel_y !== 0) {
         raw_input.events.push({
            physical_input: PhysicalKey.MouseWheelY,
            pressed: true,
            value: browser_state.accumulated_wheel_y,
            timestamp: performance.now(),
            device_id: DEVICE_ID_MOUSE
         });
      }

      browser_state.accumulated_mouse_x = 0;
      browser_state.accumulated_mouse_y = 0;
      browser_state.accumulated_wheel_x = 0;
      browser_state.accumulated_wheel_y = 0;
   }


   z_$get_mouse_button_physical(btn: number): PhysicalKey | undefined {
      switch (btn) {
         case 0: {
            return PhysicalKey.MouseButtonLeft;
         }

         case 1: {
            return PhysicalKey.MouseButtonMiddle;
         }

         case 2: {
            return PhysicalKey.MouseButtonRight;
         }

         case 3: {
            return PhysicalKey.MouseButtonBack;
         }

         case 4: {
            return PhysicalKey.MouseButtonForward;
         }

         default: {
            return;
         }
      }
   }

   override cleanup(
      browser_state: Res<ResourceBrowserInputState>
   ) {
      if (!browser_state) {
         return true;
      }

      const mouse_types = [
         'mousedown',
         'mouseup',
         'mousemove',
         'wheel',
         'pointerlockchange',
         'click'
      ];

      browser_state.dom_listeners = browser_state.dom_listeners
         .filter((l) => {
            if (mouse_types.includes(l.type)) {
               l.target.removeEventListener(l.type, l.listener);

               return false;
            }

            return true;
         });

      return true;
   }
}