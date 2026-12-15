import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

/** a marker component to be extended off of */
@Reflectable()
export class ComponentPermission extends ComponentTag {
}