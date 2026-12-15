import type { sparseset, t } from '@eldritch-engine/type-utils/guerrero/markers';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

@Reflectable()
export class ComponentAliasedBy extends Component {
   source_entities!: t<sparseset>;
}