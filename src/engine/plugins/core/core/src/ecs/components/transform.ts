import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { vec3 } from '@eldritch-engine/math/markers';

@Reflectable()
export class ComponentScale extends Component {
   /** scale factors */
   data!: t<vec3>;
}