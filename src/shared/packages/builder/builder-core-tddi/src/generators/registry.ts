import type * as swc from '@swc/core/index';

import type { IInjectionGenerator, IInjectionGeneratorRegistry } from '@eldritch-engine/type-utils/tddi/generator';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

export class InjectionGeneratorRegistry implements IInjectionGeneratorRegistry {
   z_$generators: Map<string, IInjectionGenerator> = new Map();

   readonly import_map: Map<string, string>;
   readonly build_registry?: IBuildTimeRegistry;

   constructor(
      generators?: IInjectionGenerator[],
      build_registry?: IBuildTimeRegistry,
      import_map?: Map<string, string>
   ) {
      if (generators) {
         for (const generator of generators) {
            this.register(generator);
         }
      }

      this.build_registry = build_registry;
      this.import_map = import_map ?? new Map();
   }

   register(generator: IInjectionGenerator): void {
      this.z_$generators.set(generator.marker_name, generator);
   }

   get(marker_name: string): IInjectionGenerator | undefined {
      return this.z_$generators.get(marker_name);
   }

   resolve_type_definition(
      name: string,
      context_file_path: string
   ): swc.TsType | undefined {
      return this.build_registry?.resolve_type_definition(name, context_file_path);
   }
}