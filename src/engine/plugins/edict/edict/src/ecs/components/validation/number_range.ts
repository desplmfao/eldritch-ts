import type { f64, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

/**
 * a validation component that constrains a numeric argument to a specific range
 * 
 * attach this to an argument node that uses a numeric parser
 */
@Reflectable()
export class ComponentNumberRange extends Component {
   /** the minimum allowed value */
   min?: t<f64>;

   /** the maximum allowed value */
   max?: t<f64>;
}