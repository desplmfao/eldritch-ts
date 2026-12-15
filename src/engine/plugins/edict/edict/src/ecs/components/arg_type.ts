import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

@Reflectable()
export class ComponentArgType extends Component {
   /** name of the parser to use for this argument */
   type_name: t<str> = 'unknown';
}