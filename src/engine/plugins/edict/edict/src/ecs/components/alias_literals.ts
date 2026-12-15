import type { bool, f64, map, str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

/** provides a map of hardcoded, literal values for an alias's target command's arguments */
@Reflectable()
export class ComponentAliasLiterals extends Component {
   /** a map of target argument names to their literal values */
   values!: t<map<str, str | f64 | bool>>;
}