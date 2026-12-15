import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@self/types/resource';
import type { RelationshipMetadata } from '@self/types/relationship';

/** registry to link Relationship types with their targets and metadata */
@Reflectable()
export class ResourceRelationshipRegistry extends Resource {
   /** maps relationship component id -> metadata */
   by_relationship_type = new Map<number, RelationshipMetadata>();

   /** maps target component id -> metadata */
   by_target_type = new Map<number, RelationshipMetadata>();

   override free(): void {
      this.by_relationship_type.clear();
      this.by_target_type.clear();
   }
}