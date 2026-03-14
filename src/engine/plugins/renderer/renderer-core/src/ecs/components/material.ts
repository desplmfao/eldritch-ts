'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/renderer/renderer-core/src/ecs/components/material.ts
 */

import type { t, bool, f32 } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { Vec3 } from '@eldritch-engine/math/cpu/vec3';
import type { Vec4 } from '@eldritch-engine/math/cpu/vec4';

export enum AlphaMode {
   Opaque,
   Mask,
   Blend,
}

/** defines the visual surface properties of a mesh */
@Reflectable()
export class ComponentMaterial extends Component {
   /** base color or albedo (rgba) */
   @ReflectProperty({ default_value: [1.0, 1.0, 1.0, 1.0] })
   color!: t<Vec4>;

   /** how metallic the surface is (0.0 = dielectric, 1.0 = metal) */
   metallic: t<f32> = 0.5;

   /** how rough the surface is (0.0 = smooth, 1.0 = rough) */
   roughness: t<f32> = 0.5;

   /** color emitted by the material (rgb), independent of lighting */
   @ReflectProperty({ default_value: [1.0, 1.0, 1.0] })
   emissive_color!: t<Vec3>;

   /** how transparency is handled */
   alpha_mode: t<AlphaMode> = AlphaMode.Opaque;

   /** threshold for alpha clipping when alpha_mode is 'Mask' (0.0 to 1.0) */
   alpha_cutoff: t<f32> = 0.5;

   /** whether the material should be rendered on both sides of triangles */
   double_sided: t<bool> = false;
}