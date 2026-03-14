'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-native-legacy/src/codegen/factory.ts
 */

import type { MetadataClassExtracted, PropertyLayout, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IPropertyCodegen, ICodegenMiddleware } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { CodegenStrategyBase } from '@eldritch-engine/guerrero-core/codegen/factory';
import { IMPORT_MAP as CORE_IMPORT_MAP } from '@eldritch-engine/guerrero-core/constants';
import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

import { IMPORT_MAP as NATIVE_IMPORT_MAP } from '@self/codegen/constants';
import { NATIVE_PRIMITIVE_TYPE_DETAILS, NATIVE_PRIMITIVE_TYPES } from '@self/metadata';

import { FixedPrimitivePropgen } from '@self/codegen/propgen/primitives/index';

import { DynamicArrayPropgen } from '@self/codegen/propgen/collections/array/dynamic/index';

import { DynamicStringPropgen } from '@self/codegen/propgen/collections/string/index';
import { DynamicBlobPropgen } from '@self/codegen/propgen/collections/blob/index';
import { DynamicMapPropgen } from '@self/codegen/propgen/collections/map/index';
import { DynamicSetPropgen } from '@self/codegen/propgen/collections/set/index';
import { DynamicSparseSetPropgen } from '@self/codegen/propgen/collections/sparseset/index';

import { StructPropgen } from '@self/codegen/propgen/composites/struct/index';
import { TuplePropgen } from '@self/codegen/propgen/composites/tuple/index';
import { UnionPropgen } from '@self/codegen/propgen/composites/union/index';
import { AbstractPropgen } from '@self/codegen/propgen/composites/abstract/index';
import { IntersectionPropgen } from '@self/codegen/propgen/composites/intersection/index';

import { EnumPropgen } from '@self/codegen/propgen/special/enum/index';

export class CodegenStrategyNative extends CodegenStrategyBase {
   override readonly generates_iview: boolean = false;
   override readonly generates_abstract_registries: boolean = true;

   propgens: IPropertyCodegen[];

   constructor(
      /** */
      external_propgens: IPropertyCodegen[] = [],
      /** */
      external_middlewares: ICodegenMiddleware[] = []
   ) {
      super();

      this.propgens = [
         ...external_propgens,
         new AbstractPropgen(),
         new UnionPropgen(),
         new EnumPropgen(),
         new TuplePropgen(),
         new FixedPrimitivePropgen(),
         new DynamicStringPropgen(),
         new DynamicBlobPropgen(),
         new DynamicArrayPropgen(),
         new DynamicMapPropgen(),
         new DynamicSetPropgen(),
         new DynamicSparseSetPropgen(),
         new StructPropgen(),
         new IntersectionPropgen(),
      ];

      this.middlewares = external_middlewares;
   }

   get_import_map(): ReadonlyMap<string, string> {
      if (!this.combined_import_map) {
         const resolved_map = new Map<string, string>();

         const all_entries = [
            ...CORE_IMPORT_MAP,
            ...NATIVE_IMPORT_MAP
         ];

         for (const [key, import_path] of all_entries) {
            const resolved_path = this.registry.resolve_import_path_to_absolute(import_path);

            resolved_map.set(key, resolved_path);
         }

         this.combined_import_map = resolved_map;
      }

      return this.combined_import_map;
   }

   generate_constructor_code(
      layout: SchemaLayout,
      metadata: MetadataClassExtracted,
      extensions: {
         constructor_params: string;
         this_assignments: string;
         injected_properties: string;
      },
      parent_class_name?: string
   ): string {
      const has_defaults = layout.properties.length > 0;

      const initialization_call = has_defaults
         ? `this.z_$initialize_defaults();${extensions.this_assignments ? '\n\n' : ''}`
         : '';

      return `\
   constructor(${extensions.constructor_params}) {
${parent_class_name ? 'super();' : null}
      ${initialization_call}${extensions.this_assignments}
   }\
`;
   }

   override generate_initialize_defaults_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      const initialization_statements = layout.properties.map(
         (prop) => {
            const prop_key_str = String(prop.property_key);
            const default_value_str = this.z_$get_default_initializer(prop);

            return `\
      this.z_$${prop_key_str} = ${default_value_str};\
`;
         }
      );

      if (initialization_statements.length === 0) {
         return;
      }

      const initialization_code = `\
${initialization_statements.join('\n')}\
`;

      return `\
   z_$initialize_defaults(): void {
${initialization_code}
   }\
`;
   }


   generate_free_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      return;
   }

   generate_copy_from_method_code(
      layout: SchemaLayout
   ): string {
      this.file_local_imports?.add('deep_clone');

      const copy_statements = Array.from(layout.properties.values())
         .map(
            (p) => `\
      this.${String(p.property_key)} = deep_clone(source.${String(p.property_key)});\
`)
         .join('\n');

      return `\
{
      if (source == null) {
         return;
      }

${copy_statements}
   }`;
   }

   generate_hash_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      let hash_statements_code = '';
      let needs_method = false;

      for (const prop_layout of layout.properties.values()) {
         const handler = this.propgens.find(gen => gen.can_handle(this, prop_layout));

         if (handler?.generate_hash_statement) {
            const hash_stmt = handler.generate_hash_statement(this, prop_layout, class_name);

            if (hash_stmt?.trim()) {
               hash_statements_code += hash_stmt + '\n';
               needs_method = true;
            }
         }
      }

      if (!needs_method) {
         return;
      }

      return `\
{
      let hash = 17;

${hash_statements_code.trimEnd()}

      return hash;
   }\
`;
   }

   generate_equals_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      let equals_statements_code = '';
      let needs_method = false;

      for (const prop_layout of layout.properties.values()) {
         const handler = this.propgens.find(gen => gen.can_handle(this, prop_layout));

         if (handler?.generate_equals_statement) {
            const equals_stmt = handler.generate_equals_statement(this, prop_layout, class_name);

            if (equals_stmt?.trim()) {
               equals_statements_code += equals_stmt + '\n';
               needs_method = true;
            }
         }
      }

      if (!needs_method) {
         return;
      }

      return `\
{
      if (this === other) {
         return true;
      }

${equals_statements_code.trimEnd()}

      return true;
   }\
`;
   }

   z_$should_use_deep_equality_for_set(prop: PropertyLayout): boolean {
      if (prop.use_deep_equality != null) {
         return prop.use_deep_equality;
      }

      const el_type = prop.binary_info.element_type;

      if (!el_type) {
         return false;
      }

      if (
         el_type === 'str'
         || el_type === 'string'
      ) {
         return false;
      }

      if (NATIVE_PRIMITIVE_TYPES.has(el_type)) {
         return false;
      }

      try {
         this.get_or_generate_view_and_schema_for_type(el_type, this.current_file_path);
         const meta = this.registry.get_class_metadata(el_type, undefined, this.current_file_path);

         if (meta?.definition_type === 'enum') {
            return false;
         }
      } catch (e) {
         // ignore
      }

      return true;
   }

   // TODO: i hate this
   z_$get_default_initializer(
      prop: PropertyLayout
   ): string {
      if (prop.default_value != null) {
         return this.generate_default_value_string(prop.default_value, prop);
      }

      if (prop.binary_info.is_optional) {
         return 'undefined';
      }

      const type_node = new TypeParser(prop.type).parse();

      const generate_for_node = (node: TypeNode): string => {
         if (!node) return 'undefined';

         switch (node.kind) {
            case 'identifier': {
               if (node.name === 'str') {
                  return `''`;
               }

               if (node.name === 'blob') {
                  return 'new Uint8Array(0)';
               }

               if (NATIVE_PRIMITIVE_TYPE_DETAILS.has(node.name)) {
                  const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(node.name);

                  switch (details?.ts_type ?? '') {
                     case 'bigint': {
                        return '0n';
                     }

                     case 'boolean': {
                        return 'false';
                     }

                     default: {
                        return '0';
                     }
                  }
               }

               if (node.name === 'sparseset') {
                  const type_str = 'sparseset';
                  const view_info = this.get_or_generate_view_and_schema_for_type(type_str);
                  const type_name = this.get_type_name_for_codegen(view_info.class_name);

                  if (type_name.startsWith('___intr_')) {
                     this.current_file_internal_imports?.add(type_name);
                  }

                  return `new ${type_name}()`;
               }

               const resolved_name = this.get_type_name_for_codegen(node.name);

               if (resolved_name.startsWith('___intr_')) {
                  this.current_file_internal_imports?.add(resolved_name);

                  return `new ${resolved_name}()`;
               }

               if (resolved_name !== node.name) {
                  return `new ${resolved_name}()`;
               }

               const meta = this.registry.get_class_metadata(node.name, undefined, this.current_file_path);

               if (meta?.definition_type === 'enum') {
                  const first_member = meta.enum_members?.[0];

                  return first_member ? `${first_member.value}` : `0`;
               }

               if (meta?.is_abstract) {
                  return 'undefined';
               }

               if (meta) {
                  return `new ${node.name}()`;
               }

               return 'undefined';
            }

            case 'generic': {
               if (
                  node.name === 't'
                  || node.name === 'OmitGuerreroBrand'
               ) {
                  if (node.type_arguments.length > 0) {
                     return generate_for_node(node.type_arguments[0]!);
                  }
               }

               if (node.name === 'blob') {
                  const type_arg = node.type_arguments[0];
                  const type_str = type_arg ? stringify_type_node(type_arg) : 'u8';

                  const details = NATIVE_PRIMITIVE_TYPE_DETAILS.get(type_str);

                  if (details) {
                     switch (type_str) {
                        case 'u8': {
                           return 'new Uint8Array(0)';
                        }

                        case 'u16': {
                           return 'new Uint16Array(0)';
                        }

                        case 'u32': {
                           return 'new Uint32Array(0)';
                        }

                        case 'u64': {
                           return 'new BigUint64Array(0)';
                        }

                        case 'i8': {
                           return 'new Int8Array(0)';
                        }

                        case 'i16': {
                           return 'new Int16Array(0)';
                        }

                        case 'i32': {
                           return 'new Int32Array(0)';
                        }

                        case 'i64': {
                           return 'new BigInt64Array(0)';
                        }

                        case 'f32': {
                           return 'new Float32Array(0)';
                        }

                        case 'f64': {
                           return 'new Float64Array(0)';
                        }
                     }
                  }

                  return 'new Uint8Array(0)';
               }

               if (['map', 'set', 'arr', 'fixed_arr'].includes(node.name)) {
                  const type_str = stringify_type_node(node);

                  let use_deep = prop.use_deep_equality ?? false;

                  if (
                     node.name === 'set'
                     && !use_deep
                  ) {
                     use_deep = this.z_$should_use_deep_equality_for_set(prop);
                  }

                  const options = use_deep
                     ? { use_deep_equality: true }
                     : undefined;

                  const view_info = this.get_or_generate_view_and_schema_for_type(type_str, undefined, options);
                  const type_name = this.get_type_name_for_codegen(view_info.class_name);

                  if (type_name.startsWith('___intr_')) {
                     this.current_file_internal_imports?.add(type_name);
                  }

                  return `new ${type_name}()`;
               }

               return 'undefined';
            }

            case 'array':
            case 'tuple': {
               const type_str = stringify_type_node(node);

               const options = prop.use_deep_equality
                  ? { use_deep_equality: true }
                  : undefined;

               const view_info = this.get_or_generate_view_and_schema_for_type(type_str, undefined, options);
               const type_name = this.get_type_name_for_codegen(view_info.class_name);

               if (type_name.startsWith('___intr_')) {
                  this.current_file_internal_imports?.add(type_name);
               }

               return `new ${type_name}()`;
            }

            /*
            case 'intersection': {
               const type_str = stringify_type_node(node);

               const view_info = this.get_or_generate_view_and_schema_for_type(type_str);
               const type_name = this.get_type_name_for_codegen(view_info.class_name);

               if (type_name.startsWith('___intr_')) {
                  this.current_file_internal_imports?.add(type_name);
               }

               return `new ${type_name}()`;
            }
            */

            case 'union': {
               return 'null';
            }

            case 'null': {
               return 'null';
            }

            default: {
               return 'undefined';
            }
         }
      };

      return generate_for_node(type_node);
   }
}