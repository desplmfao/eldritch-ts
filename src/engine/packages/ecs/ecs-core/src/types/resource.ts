import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import type { SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';

import type { t } from '@eldritch-engine/type-utils/guerrero/markers';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

export type ResourceConstructorParameters<R> =
   (R extends new (
      ...args: infer P
   ) => unknown
      ? P
      : never);

export type ResourceConstructor<R extends Resource = Resource> =
   (new (...args: ResourceConstructorParameters<R>) => R)
   & {
      /** injected by build system: [AbstractBaseConstructor, NumericId, ...] */
      z_$ids?: (ResourceConstructor | number)[];
      /** runtime cache for the resolved resource id */
      z_$cached_id?: number;
   };

@Reflectable()
export abstract class Resource extends Struct {
   readonly z_$schema!: SchemaLayout;
}

/** an object containing initial values for a resource's properties */
export type ResourceInitializer<R extends ResourceConstructor> = t<Partial<InstanceType<R>>>;

/** a tuple representing a resource to be added, containing its constructor and an initializer object */
export type ResourceDefinition = [
   ResourceConstructor,
   (ResourceInitializer<ResourceConstructor>)
];