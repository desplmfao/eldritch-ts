'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/renderer/renderer-core/src/ecs/components/mesh.ts
 */

import { Component } from '@eldritch-engine/ecs-core/types/component';

import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

export enum PrimitiveType {
   Cube,
   Sphere,
   Plane,
   // quad, and other stuff later
}

@Reflectable()
export class ComponentRenderable extends Component {
}

@Reflectable()
export class ComponentMesh extends Component {
   /** type of primitive mesh to render, only used if its a primitive type and not a custom mesh */
   @ReflectProperty({ enum_base_type: 'u8' })
   primitive_type?: t<PrimitiveType>;
}