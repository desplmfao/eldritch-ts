import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

@Reflectable()
export class ComponentName extends Component {
   /** the name of the command node */
   value: t<str> = 'unknown';
}