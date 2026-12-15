import type { t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

/**
 * a validation component that constrains a string argument to a specific length range
 * 
 * attach this to an argument node that uses a string parser
 */
@Reflectable()
export class ComponentStringLength extends Component {
   /** the minimum allowed length (inclusive) */
   min?: t<u32>;

   /** the maximum allowed length (inclusive) */
   max?: t<u32>;
}