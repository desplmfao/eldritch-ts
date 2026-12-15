import { Component } from '@eldritch-engine/ecs-core/types/component';

import { Reflectable, ReflectProperty } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

export enum PrimitiveType {
   Cube,
   Sphere,
   Plane,
   // quad, and other stuff later
}

@Reflectable()
export class ComponentRenderable extends Component {
}

@Reflectable()
export class ComponentMesh extends Component {
   /** type of primitive mesh to render, only used if its a primitive type and not a custom mesh */
   @ReflectProperty({ enum_base_type: 'u8' })
   primitive_type?: t<PrimitiveType>;
}