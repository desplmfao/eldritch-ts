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