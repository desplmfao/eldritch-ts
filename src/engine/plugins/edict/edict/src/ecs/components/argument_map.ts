import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

/** maps an alias's argument to a specific argument on the target command */
@Reflectable()
export class ComponentArgumentMap extends Component {
   /** the name of the argument on the target command to map to */
   target_argument_name: t<str> = 'unknown';
}