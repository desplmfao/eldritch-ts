import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { f64, bool, str, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';
import { RelationshipBase } from '@eldritch-engine/ecs-core/types/relationship';

/** a transient component indicating a command's arguments have been successfully parsed */
@Reflectable()
export class ComponentParsedCommand extends RelationshipBase {
   /** the entity that initiated the command */
   sender_entity_id: EntityId = entity_id_none;

   /** the entity id of the command definition node */
   target_entity_id: EntityId = entity_id_none;

   /** the final, typed arguments, ready for execution */
   parsed_args!: t<(str | f64 | bool)[]>;

   /** intermediate state: the raw string arguments to be parsed */
   remaining_args?: t<str[]>;
}