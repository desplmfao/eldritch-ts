import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

@Reflectable()
export class ComponentDescription extends Component {
   /** a human-readable description for the command or argument */
   text!: t<str>;
}