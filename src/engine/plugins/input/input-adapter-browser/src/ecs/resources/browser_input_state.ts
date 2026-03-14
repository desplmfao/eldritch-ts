'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/input/input-adapter-browser/src/ecs/resources/browser_input_state.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t, bool, str, arr, u32, i32, f64 } from '@eldritch-engine/type-utils/guerrero/markers';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';

@Reflectable()
export class BrowserKeyboardEvent {
   /** */
   key: t<str> = '';
   /** */
   type: t<str> = ''; // 'down' | 'up'

   /** browser event timestamp */
   timestamp: t<f64> = 0;
}

@Reflectable()
export class BrowserMouseButtonEvent {
   /** */
   button: t<u32> = 0;
   /** */
   type: t<str> = ''; // 'down' | 'up'

   /** browser event timestamp */
   timestamp: t<f64> = 0;
}

/**
 * holds intermediate state for the browser input adapter
 *
 * pushed to by dom event listeners, drained by ecs systems
 */
@Reflectable()
export class ResourceBrowserInputState extends Resource {
   /** is the pointer currently locked via requestPointerLock? */
   is_pointer_locked: t<bool> = false;

   /** accumulated mouse movement x since last drain */
   accumulated_mouse_x: t<i32> = 0;
   /** accumulated mouse movement y since last drain */
   accumulated_mouse_y: t<i32> = 0;
   /** accumulated scroll x since last drain */
   accumulated_wheel_x: t<u32> = 0;
   /** accumulated scroll y since last drain */
   accumulated_wheel_y: t<u32> = 0;

   /** queue of raw keyboard events captured from dom */
   keyboard_queue!: t<BrowserKeyboardEvent[]>;

   /** queue of raw mouse button events captured from dom */
   mouse_button_queue!: t<BrowserMouseButtonEvent[]>;

   /** if true, adapter will manually trigger subticks on dom events */
   eager_reactive_trigger: t<bool> = false;

   canvas_element?: HTMLCanvasElement;
   dom_listeners: { target: EventTarget, type: string, listener: EventListenerOrEventListenerObject }[] = [];
   previous_gamepad_state: Map<number, { buttons: readonly GamepadButton[], axes: readonly number[] }> = new Map();
}