import type { bool, f64, map, str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';
import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity'

/** @internal component holding pre-calculated alias resolution data */
@Reflectable()
export class ComponentResolvedAliasData extends Component {
   /** */
   target_entity_id: t<EntityId> = entity_id_none;

   /** maps this alias's argument name to the target's argument name */
   argument_map!: t<map<str, str>>;

   /** maps a target argument name to a literal value to inject */
   literal_values!: t<map<str, str | f64 | bool>>;
}