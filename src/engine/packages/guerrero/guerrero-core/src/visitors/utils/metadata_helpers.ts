import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

/**
 * checks if a given type string corresponds to a known guerrero marker type
 */
export function is_guerrero_marker_type(
   type_string: string,
   import_map: Map<string, ImportInfo>,
   registry: IBuildTimeRegistry
): boolean {
   const root_type = type_string.split('<')[0]!.trim();
   const import_info = import_map.get(root_type);

   if (!import_info) {
      return false;
   }

   return registry.is_tddi_marker(root_type, import_info, 'z_$guerrero');
}