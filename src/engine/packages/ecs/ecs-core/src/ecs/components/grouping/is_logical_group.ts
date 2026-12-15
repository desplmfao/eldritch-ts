import type { str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@self/types/component';

@Reflectable()
export class ComponentIsLogicalGroup extends Component {
   /** the display name of this logical group */
   group_name: t<str> = 'unknown group';
}