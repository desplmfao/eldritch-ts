'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/renderer/renderer-core/src/ecs/components/world_transform.ts
 */

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { Mat4 } from '@eldritch-engine/math/cpu/mat4';

/** component holding the calculated world transform matrix for an entity. */
@Reflectable()
export class ComponentWorldTransform extends Component {
   /** the final calculated 4x4 world transformation matrix */
   data!: t<Mat4>;
}