'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/renderer/renderer-core/src/ecs/components/frustum.ts
 */

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

/**
 * defines the view frustum properties, determining the shape of the visible volumes
 */
@Reflectable()
export class ComponentFrustum extends Component {
   /** near clipping plane distance */
   near: t<f32> = 0.1;

   /** far clipping plane distance */
   far: t<f32> = 1000.0;

   /** aspect ratio (width / height) */
   aspect_ratio: t<f32> = (16 / 9);
}