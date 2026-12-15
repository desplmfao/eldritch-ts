import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { mat4 } from '@eldritch-engine/math/markers';

/** component holding the calculated world transform matrix for an entity */
@Reflectable()
export class ComponentWorldTransform extends Component {
   /** the final calculated 4x4 world transformation matrix */
   data!: t<mat4>;
}