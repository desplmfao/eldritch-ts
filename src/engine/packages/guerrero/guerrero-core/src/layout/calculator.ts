'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/layout/calculator.ts
 */

import type { MetadataClassExtracted, PropertyLayout, SchemaLayout, Pointer, InterfaceMetadata, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { ENV } from '@eldritch-engine/utils/env';

import { ALIGN_SIZE } from '@self/runtime/allocator/constants';

export function align_offset(
   offset: Pointer,
   alignment: number
): Pointer {
   return (offset + (alignment - 1)) & ~(alignment - 1);
}

// TODO: make it so specific structs can deoptimize for fine grained user control, not sure who would need that though as it doesn't change the order in the schema, only offsets to stuff so you dont have padding
export class SchemaLayoutCalculator {
   registry: IBuildTimeRegistry;
   resolver: ITypeResolver;

   currently_calculating = new Set<string>();

   constructor(
      registry: IBuildTimeRegistry,
      resolver: ITypeResolver
   ) {
      this.registry = registry;
      this.resolver = resolver;
   }

   async execute_pipeline(): Promise<void> {
      const types: {
         name: string;
         file: string;
         meta: MetadataClassExtracted;
      }[] = [];

      for (const [file, file_meta] of this.registry.metadata) {
         for (const [name, meta] of file_meta) {
            if (
               meta.definition_type === 'struct'
               || meta.definition_type === 'enum'
            ) {
               types.push({
                  name,
                  file,
                  meta
               });
            }
         }
      }

      const sorted_types = this.z_$topological_sort(types);

      if (ENV.VERBOSE_BUILDTIME) {
         console.info(`pre-calculating layouts for ${sorted_types.length} types`);
      }

      for (const type of sorted_types) {
         this.z_$fix_size(type.name, type.meta);
      }

      for (const type of sorted_types) {
         this.calculate_schema_layout(type.name, type.meta);
      }
   }

   z_$topological_sort(types: any[]): any[] {
      const result: any[] = [];
      const visited = new Set<string>();
      const temp = new Set<string>();

      const visit = (type: any) => {
         const id = `${type.file}::${type.name}`;

         if (temp.has(id)) {
            throw new Error(`circular inheritance detected at ${id}`);
         }

         if (visited.has(id)) {
            return;
         }

         temp.add(id);

         const parents = this.z_$get_parents(type.meta);

         for (const p_name of parents) {
            const resolved = this.registry.resolve_canonical_identifier(p_name, type.file);
            const p_meta = this.registry.get_class_metadata(resolved.name, resolved.file_path);

            if (p_meta) {
               visit({
                  name: resolved.name,
                  file: resolved.file_path,
                  meta: p_meta
               });
            }
         }

         temp.delete(id);
         visited.add(id);
         result.push(type);
      };

      for (const t of types) {
         visit(t);
      }
      return result;
   }

   z_$get_parents(meta: MetadataClassExtracted): string[] {
      const parents: string[] = [];

      if (meta.alias_for && meta.alias_mode === 'extend') {
         parents.push(meta.alias_for);
      }

      if (meta.extends_type_names) {
         parents.push(...meta.extends_type_names);
      }

      return parents;
   }

   z_$fix_size(class_name: string, meta: MetadataClassExtracted): void {
      const layout = this.calculate_schema_layout(class_name, meta);

      this.registry.store_layout(class_name, meta.file_path, layout);
   }

   calculate_schema_layout(
      class_name: string,
      class_metadata: MetadataClassExtracted | InterfaceMetadata
   ): SchemaLayout {
      const calc_id = `${class_metadata.file_path}::${class_name}`;

      this.currently_calculating.add(calc_id);

      if (ENV.VERBOSE_BUILDTIME) {
         console.log(`${class_name} (${class_metadata.file_path})`);
      }

      try {
         const property_layouts: PropertyLayout[] = [];

         let current_offset: Pointer = 0;
         let max_alignment: number = 0;
         let has_dynamic_data_overall = false;

         let parents: string[] = [];

         if (
            'extends' in class_metadata
            && class_metadata.extends
         ) {
            parents = class_metadata.extends;
         } else if (
            'extends_type_names' in class_metadata
            && class_metadata.extends_type_names
         ) {
            parents = class_metadata.extends_type_names;
         }

         if (
            'alias_for' in class_metadata
            && class_metadata.alias_for
            && class_metadata.alias_mode === 'extend'
         ) {
            const resolved_base = this.resolver.resolve(class_metadata.alias_for, false, undefined, class_metadata.file_path);
            const base_info = resolved_base.binary_type_info;

            current_offset = base_info.size;
            max_alignment = base_info.alignment;
            has_dynamic_data_overall = base_info.has_dynamic_data ?? false;
         } else if (parents.length > 0) {
            const parent_name = parents[0]!;

            try {
               const resolved_parent = this.resolver.resolve(parent_name, false, undefined, class_metadata.file_path);
               const parent_layout = resolved_parent.schema_layout;

               if (parent_layout) {
                  current_offset = parent_layout.total_size;
                  max_alignment = parent_layout.alignment;
                  has_dynamic_data_overall = parent_layout.has_dynamic_data;

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`${class_name} extends ${parent_name}. parent properties: ${parent_layout.properties.length}`);
                  }

                  for (const prop of parent_layout.properties) {
                     property_layouts.push({
                        ...prop,
                        is_inherited: true
                     });
                  }
               } else {
                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`${class_name} extends ${parent_name} but parent layout is undefined/dummy`);
                  }
               }
            } catch (e) {
               if (class_metadata.validation === 'loose') {
                  if (ENV.VERBOSE_BUILDTIME) {
                     console.warn(`loose validation: skipping parent inheritance for '${class_name}' as '${parent_name}' could not be resolved`);
                  }
               } else {
                  throw e;
               }
            }
         }

         const raw_props = class_metadata.properties;

         const overrides: {
            meta: MetadataProperty,
            index: number;
         }[] = [];

         const new_extensions: MetadataProperty[] = [];

         if (ENV.VERBOSE_BUILDTIME) {
            console.log(`${class_name} has ${raw_props.length} own properties`);
         }

         for (const p of raw_props) {
            const existing_idx = property_layouts.findIndex((pl) => String(pl.property_key) === String(p.property_key));

            if (existing_idx !== -1) {
               overrides.push({
                  meta: p,
                  index: existing_idx
               });
            } else {
               new_extensions.push(p);
            }
         }

         for (const override of overrides) {
            const p = override.meta;
            const existing_layout = property_layouts[override.index]!;

            try {
               const info = this.resolver.resolve(
                  p.type,
                  p.is_optional ?? false,
                  p,
                  class_metadata.file_path
               );

               const existing_fqt = existing_layout.fqt ?? existing_layout.type;
               const new_fqt = info.canonical_string;

               if (existing_fqt !== new_fqt) {
                  if (class_metadata.validation !== 'loose') {
                     throw new Error(`property override mismatch in class '${class_name}': property '${String(p.property_key)}' defines type '${new_fqt}' but parent defines '${existing_fqt}'. types must match exactly when overriding`);
                  }
               }

               property_layouts[override.index] = {
                  ...existing_layout,
                  ...p,

                  fqt: existing_fqt,
                  offset: existing_layout.offset,
                  size: existing_layout.size,
                  alignment: existing_layout.alignment,
                  binary_info: existing_layout.binary_info,
                  variants: existing_layout.variants,

                  is_inherited: false,
                  is_override: true
               };
            } catch (e) {
               const is_wrapped = p.is_guerrero_wrapped === true;

               if (
                  class_metadata.validation !== 'loose'
                  && is_wrapped
               ) {
                  throw e;
               }

               property_layouts[override.index] = {
                  ...existing_layout,
                  ...p,
                  is_inherited: false,
                  is_override: true
               };
            }
         }

         const resolved_new_props = new_extensions
            .map((p) => {
               try {
                  const info = this.resolver.resolve(
                     p.type,
                     p.is_optional ?? false,
                     p,
                     class_metadata.file_path
                  );

                  const is_builtin = info.is_builtin;
                  const is_wrapped = p.is_guerrero_wrapped === true;

                  let is_valid_implicit = is_builtin || info.is_branded;

                  if (info.type_node.kind === 'array') {
                     is_valid_implicit = false;
                  }

                  if (
                     !is_wrapped
                     && info.binary_type_info.is_union
                     && info.binary_type_info.variants
                  ) {
                     is_valid_implicit = info.binary_type_info.variants
                        .every((v) => {
                           const v_res = this.resolver.resolve(v.type_string, false, undefined, class_metadata.file_path);

                           return (v_res.type_node.kind !== 'array')
                              && (
                                 v_res.is_builtin
                                 || !!v_res.schema_layout
                                 || v_res.is_branded
                                 || v_res.type_node.kind === 'null'
                              );
                        });
                  }

                  if (
                     !is_valid_implicit
                     && !is_wrapped
                  ) {
                     if (ENV.VERBOSE_BUILDTIME) {
                        console.log(`skipping property '${String(p.property_key)}' of type '${p.type}'`);
                     }

                     return {
                        meta: p,
                        info: null,
                        fqt: info.canonical_string
                     };
                  }

                  return {
                     meta: p,
                     info: info.binary_type_info,
                     fqt: info.canonical_string
                  };
               } catch (e) {
                  const is_wrapped = p.is_guerrero_wrapped === true;

                  if (!is_wrapped) {
                     if (ENV.VERBOSE_BUILDTIME) {
                        console.log(`skipping unresolvable property '${String(p.property_key)}' of type '${p.type}'`);
                     }

                     return {
                        meta: p,
                        info: null,
                        fqt: p.type
                     };
                  }

                  const is_reflectable = 'is_reflectable' in class_metadata
                     ? class_metadata.is_reflectable
                     : true;

                  if (
                     !is_reflectable
                     || class_metadata.validation === 'loose'
                  ) {
                     return {
                        meta: p,
                        info: null,
                        fqt: p.type
                     };
                  }

                  throw e;
               }
            })
            .filter(p => p.info !== null);

         const has_manual_props = 'has_manual_props' in class_metadata ? class_metadata.has_manual_props : false;

         if (!has_manual_props) {
            resolved_new_props.sort((a, b) => {
               const align_a = a.info!.alignment;
               const align_b = b.info!.alignment;

               if (align_a !== align_b) {
                  return align_b - align_a;
               }

               const size_a = a.info!.size;
               const size_b = b.info!.size;

               if (size_a !== size_b) {
                  return size_b - size_a;
               }

               return a.meta.order - b.meta.order;
            });
         } else {
            resolved_new_props.sort((a, b) => a.meta.order - b.meta.order);
         }

         let is_packing_bits = false;
         let bitfield_container_offset = 0;
         let bits_used_in_container = 0;

         const BITS_IN_CONTAINER = 32;
         const BITFIELD_CONTAINER_SIZE = 4;
         const BITFIELD_CONTAINER_ALIGNMENT = 4;

         const finalize_bitfield = () => {
            if (is_packing_bits) {
               current_offset = bitfield_container_offset + BITFIELD_CONTAINER_SIZE;
               is_packing_bits = false;
            }
         };

         for (const prop_data of resolved_new_props) {
            const prop_meta = prop_data.meta;
            const binary_info = prop_data.info!;
            const fqt = prop_data.fqt;

            const is_packable = prop_meta.type === 'bool'
               || (
                  'bits' in prop_meta
                  && prop_meta.bits != null
               );

            if (is_packable) {
               if (!is_packing_bits) {
                  is_packing_bits = true;
                  max_alignment = Math.max(max_alignment, BITFIELD_CONTAINER_ALIGNMENT);
                  bitfield_container_offset = align_offset(current_offset, BITFIELD_CONTAINER_ALIGNMENT);
                  bits_used_in_container = 0;
               }

               const bit_width = (
                  'bits' in prop_meta
                     ? prop_meta.bits
                     : 1
               ) ?? 1;

               if (bits_used_in_container + bit_width > BITS_IN_CONTAINER) {
                  finalize_bitfield();

                  is_packing_bits = true;
                  max_alignment = Math.max(max_alignment, BITFIELD_CONTAINER_ALIGNMENT);
                  bitfield_container_offset = align_offset(current_offset, BITFIELD_CONTAINER_ALIGNMENT);
                  bits_used_in_container = 0;
               }

               const final_prop_layout: PropertyLayout = {
                  ...prop_meta,
                  fqt: fqt,
                  offset: bitfield_container_offset,
                  size: BITFIELD_CONTAINER_SIZE,
                  alignment: BITFIELD_CONTAINER_ALIGNMENT,
                  binary_info: {
                     ...binary_info,
                     size: BITFIELD_CONTAINER_SIZE,
                     alignment: BITFIELD_CONTAINER_ALIGNMENT,
                     bit_offset: bits_used_in_container,
                     bit_width: bit_width,
                  },
                  bit_offset: bits_used_in_container,
                  bit_width: bit_width,
               };

               bits_used_in_container += bit_width;

               property_layouts.push(final_prop_layout);
            } else {
               finalize_bitfield();

               const actual_prop_alignment = binary_info.alignment;
               current_offset = align_offset(current_offset, actual_prop_alignment);

               const actual_prop_offset = current_offset;
               const actual_prop_size = binary_info.size;
               current_offset += actual_prop_size;

               max_alignment = Math.max(max_alignment, actual_prop_alignment);

               if (binary_info.has_dynamic_data) {
                  has_dynamic_data_overall = true;
               }

               const final_prop_layout: PropertyLayout = {
                  ...prop_meta,
                  fqt: fqt,
                  offset: actual_prop_offset,
                  size: actual_prop_size,
                  alignment: actual_prop_alignment,
                  binary_info: binary_info,
                  variants: binary_info.variants,
               };

               const is_optional_wrapper = binary_info.is_union
                  && binary_info.is_optional
                  && binary_info.variants?.length === 1;

               const effective_info = is_optional_wrapper
                  ? binary_info.variants![0]!.binary_info
                  : binary_info;

               if (effective_info.is_enum) {
                  const enum_type = is_optional_wrapper
                     ? binary_info.variants![0]!.type_string
                     : fqt;

                  const enum_meta = this.registry.get_class_metadata(enum_type, undefined, class_metadata.file_path);

                  final_prop_layout.enum_members = enum_meta?.enum_members;
                  final_prop_layout.is_enum = true;
                  final_prop_layout.binary_info.is_enum = true;

                  if (!final_prop_layout.enum_base_type) {
                     switch (effective_info.size) {
                        case 1: {
                           final_prop_layout.enum_base_type = 'u8';

                           break;
                        }

                        case 2: {
                           final_prop_layout.enum_base_type = 'u16';

                           break;
                        }

                        case 4: {
                           final_prop_layout.enum_base_type = 'u32';

                           break;
                        }
                     }
                  }
               }

               if (effective_info.is_nested_struct) {
                  final_prop_layout.binary_info.is_nested_struct = true;
               }

               if (effective_info.is_abstract_type) {
                  final_prop_layout.binary_info.is_abstract_type = true;
               }

               property_layouts.push(final_prop_layout);
            }
         }

         finalize_bitfield();

         const is_abstract = 'is_abstract' in class_metadata
            ? class_metadata.is_abstract
            : false;

         if (
            max_alignment === 0
            && class_metadata.properties.length > 0
         ) {
            max_alignment = 1;
         } else if (max_alignment === 0) {
            max_alignment = is_abstract
               ? 1
               : ALIGN_SIZE;
         }

         let total_size = align_offset(current_offset, max_alignment);

         if (
            total_size === 0
            && !is_abstract
         ) {
            total_size = max_alignment;
         }

         // FIXME: instead of forced 8 byte alignment couldn't we check every property for the maximum byte alignment to have alignment not actually waste bytes?
         // if (total_size > 0) {
         //    total_size = align_offset(total_size, ALIGN_SIZE);
         // }

         for (let i = 0; i < property_layouts.length; i++) {
            property_layouts[i]!.order = i;
         }

         if (ENV.VERBOSE_BUILDTIME) {
            console.log(`${class_name} -> size=${total_size}, props=${property_layouts.length}`);
         }

         return {
            class_name,
            total_size,
            alignment: max_alignment,
            properties: property_layouts,
            has_dynamic_data: has_dynamic_data_overall,
            is_abstract_type: is_abstract
         };
      } finally {
         this.currently_calculating.delete(calc_id);
      }
   }
}