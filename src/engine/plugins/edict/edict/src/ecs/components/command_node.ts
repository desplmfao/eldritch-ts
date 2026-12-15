import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import { Component } from '@eldritch-engine/ecs-core/types/component';

export enum CommandNodeType {
   Literal,
   Argument,
   Alias,
}

@Reflectable()
export class ComponentCommandNode extends Component {
   /** the type of node this command entity represents */
   type: CommandNodeType = CommandNodeType.Literal;
}