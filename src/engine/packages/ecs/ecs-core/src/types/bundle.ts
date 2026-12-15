import type { ComponentDefinition } from '@self/types/component';

/** 
 * a collection of component definitions that can be reused across multiple entities
 * 
 * bundles can be nested: a bundle can contain other bundles
 */
export type Bundle = (ComponentDefinition | Bundle)[];

/**
 * recursively flattens a list of bundles and component definitions into a single flat array of component definitions
 * 
 * @param items the mixed list of definitions and bundles
 * @param out the accumulator array (internal use)
 */
export function flatten_bundle(
   items: Bundle,
   out: ComponentDefinition[] = []
): ComponentDefinition[] {
   for (const item of items) {
      if (
         Array.isArray(item)
         && item.length === 2
         && typeof item[0] === 'function'
      ) {
         out.push(item as ComponentDefinition);
      } else {
         flatten_bundle(item as Bundle, out);
      }
   }

   return out;
}