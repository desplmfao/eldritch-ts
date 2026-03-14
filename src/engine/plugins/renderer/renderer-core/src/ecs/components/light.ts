'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/plugins/renderer/renderer-core/src/ecs/components/light.ts
 */

import type { t, f32 } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import { ComponentPosition } from '@eldritch-engine/plugin-core/ecs/components/position';
import { ComponentRotation } from '@eldritch-engine/plugin-core/ecs/components/rotation';

import type { Vec3 } from '@eldritch-engine/math/cpu/vec3';

/** component holding properties for a directional light source */
@Reflectable()
export class ComponentDirectionalLight extends Component {
   override dependencies = {
      components: [
         ComponentRotation
      ],
   };

   /** color of the light (rgb) */
   @ReflectProperty({ default_value: [1.0, 1.0, 1.0] })
   color!: t<Vec3>;

   /** brightness multiplier */
   intensity: t<f32> = 1.0;
}

/** component for a point light source emitting light in all directions */
@Reflectable()
export class ComponentPointLight extends Component {
   override dependencies = {
      components: [
         ComponentPosition
      ],
   };

   /** color of the light (rgb) */
   @ReflectProperty({ default_value: [1.0, 1.0, 1.0] })
   color!: t<Vec3>;

   /** brightness multiplier */
   intensity: t<f32> = 1.0;

   /** maximum distance the light affects */
   range: t<f32> = 10.0;
}

/** component for a spot light source emitting light in a cone */
@Reflectable()
export class ComponentSpotLight extends Component {
   override dependencies = {
      components: [
         ComponentPosition,
         ComponentRotation
      ],
   };

   /** color of the light (rgb) */
   @ReflectProperty({ default_value: [1.0, 1.0, 1.0] })
   color!: t<Vec3>;

   /** brightness multiplier */
   intensity: t<f32> = 1.0;

   /** maximum distance the light affects */
   range: t<f32> = 20.0;

   /**
    * inner angle of the spotlight cone (degrees)
    *
    * intensity is constant within this angle
    */
   inner_cone_angle: t<f32> = 12.5;

   /**
    * outer angle of the spotlight cone (degrees)
    *
    * intensity falls off to zero at this angle
    */
   outer_cone_angle: t<f32> = 17.5;
}