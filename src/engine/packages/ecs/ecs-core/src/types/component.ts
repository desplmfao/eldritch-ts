import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';

import type { SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

/** maximum number of component types allowed in the engine. used for sizing static arrays */
export const MAX_COMPONENT_TYPES = 4096;

export type ComponentConstructorParameters<C> =
   (C extends new (
      ...args: infer P
   ) => unknown
      ? P
      : never);

/** an object containing initial values for a component's properties */
export type ComponentInitializer<T extends Component> = t<Omit<Partial<T>, 'dependencies' | 'z_$copy_from'>>;

/** constructor type for component classes */
export type ComponentConstructor<C extends Component = Component> =
   (new (...args: any[]) => C)
   & {
      /** optional default values for the component */
      default?: ComponentInitializer<C>;

      /** injected by build system: [AbstractBaseConstructor, NumericId, ...] */
      z_$ids?: (ComponentConstructor | number)[];
      /** runtime cache for the resolved component id */
      z_$cached_id?: number;
   };

/** a tuple representing a component to be added, containing its constructor and an initializer object */
export type ComponentDefinition<C extends Component = Component> = [
   ctor: ComponentConstructor<C>,
   initializer: ComponentInitializer<C>
];

/** defines dependencies for components or systems */
export interface ComponentDependencies {
   /** */
   systems?: string[];
   /** */
   components?: ComponentConstructor[];
}

/** base class for all components */
@Reflectable()
export abstract class Component extends Struct {
   readonly z_$schema!: SchemaLayout;

   /** optional dependencies required by this component */
   readonly dependencies?: ComponentDependencies = {};
}