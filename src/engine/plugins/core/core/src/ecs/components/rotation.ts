import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { vec3 } from '@eldritch-engine/math/markers';

@Reflectable()
export class ComponentRotation extends Component {
   /** euler angles in degrees */
   data!: t<vec3>;
}