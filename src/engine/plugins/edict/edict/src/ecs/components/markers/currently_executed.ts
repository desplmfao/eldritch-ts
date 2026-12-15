import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { ComponentTag } from '@eldritch-engine/ecs-core/ecs/components/collaring/tag';

/** a marker component added to a command node entity to indicate it is a runnable/executable command */
@Reflectable()
export class ComponentCurrentlyExecuted extends ComponentTag {
}