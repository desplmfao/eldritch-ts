import type { map, str, t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Resource } from '@eldritch-engine/ecs-core/types/resource';
import { entity_id_none, type EntityId } from '@eldritch-engine/ecs-core/types/entity';

@Reflectable()
export class CommandTrieNode {
   /** children nodes, keyed by the next word in a command path */
   children!: t<map<str, CommandTrieNode>>;

   /** the entity id of the command if this node represents the end of a valid command path */
   entity_id?: t<EntityId> = entity_id_none;
}

/** a resource holding the root of a Trie for fast command matching */
@Reflectable()
export class ResourceCommandTrie extends Resource {
   /** */
   root!: t<CommandTrieNode>;
}