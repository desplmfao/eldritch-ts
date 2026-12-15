import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

export interface InferredType {
   type: string;
   source_path?: string;
   //
   is_struct_property?: boolean;
   is_reflectable_struct?: boolean;
   is_guerrero_wrapped?: boolean;
   element_is_guerrero_wrapped?: boolean;
}

export interface Scope {
   variables: Map<string, InferredType>;
   parent?: Scope;
}

export class RewriterContext {
   constructor(
      public readonly registry: IBuildTimeRegistry,
      public readonly resolver: ITypeResolver,
      public readonly file_path: string,
      public readonly source_code: string,
      public readonly code_bytes: Uint8Array,
      public readonly strict: boolean,
      public file_span_start: number = 0,
      public readonly decoder: TextDecoder = new TextDecoder()
   ) {
   }
}