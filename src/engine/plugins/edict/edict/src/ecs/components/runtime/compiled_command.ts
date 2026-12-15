import type { i64, str, t, u32 } from '@eldritch-engine/type-utils/guerrero/markers';
import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

import type { CommandNodeType } from '@self/ecs/components/command_node';

/** runtime component added by SystemCompileCommands, holding optimized data for parsing */
@Reflectable()
export class ComponentCompiledCommand extends Component {
   /** full command path from root */
   full_path!: t<str[]>;

   /** the node type for each corresponding segment in the full_path */
   path_node_types!: t<CommandNodeType[]>;

   /** a hash of the full command path for lookups */
   full_path_hash: t<i64> = -1n;

   /** ordered list of argument parser type names */
   argument_parser_names!: t<str[]>;

   /** list of all permission component ids found on this path */
   permission_tag_ids!: t<u32[]>;
}