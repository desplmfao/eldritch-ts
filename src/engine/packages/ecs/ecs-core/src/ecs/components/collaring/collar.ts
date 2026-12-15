import type { u32, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@self/types/component';

@Reflectable()
export class ComponentCollar extends Component {
   /** list of component ids considered as tags for this collar */
   associated_tag_ids!: t<u32[]>;
}