'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/mock.ts
 */

// this is only for the unit tests, its not a fully fledged mock implementation
import type { PropertyLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { IdentifierTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { TypeParser, stringify_type_node } from '@self/layout/parser';
import { CodegenStrategyBase } from '@self/codegen/factory';
import { POINTER_SIZE } from '@self/runtime/allocator/constants';

const PRIMITIVE_SIZES: Record<string, number> = {
   'u8': 1,
   'i8': 1,
   'bool': 1,
   //
   'u16': 2,
   'i16': 2,
   //
   'u32': 4,
   'i32': 4,
   'f32': 4,
   //
   'u64': 8,
   'i64': 8,
   'f64': 8,
};

const MOCK_INTEGER_LIMITS: Record<string, { min: number, max: number; }> = {
   'u8': { min: 0, max: 255 },
   'u16': { min: 0, max: 65535 },
   'u32': { min: 0, max: 4294967295 },
};

export class MockCodegenStrategy extends CodegenStrategyBase {
   propgens: IPropertyCodegen[] = [
      {
         can_handle: () => false,
         can_handle_type_node: (_s, node) => {
            return node.kind === 'identifier'
               && (node.name in PRIMITIVE_SIZES);
         },
         calculate_binary_info: (_s, _r, node) => {
            if (node.kind !== 'identifier') {
               throw new Error('expected identifier');
            }

            const size = PRIMITIVE_SIZES[node.name]!;

            return {
               size,
               alignment: size
            };
         },
         generate_getter: () => '',
         generate_setter: () => '',
         get_required_imports: () => new Set()
      },
      {
         can_handle: () => false,
         can_handle_type_node: (strategy, node, context_path) => {
            if (node.kind !== 'identifier') {
               return false;
            }

            const meta = strategy.registry.get_class_metadata(node.name, undefined, context_path);

            return meta?.definition_type === 'enum';
         },
         calculate_binary_info: (strategy, resolver, node, prop_metadata, context_path) => {
            if (node.kind !== 'identifier') {
               throw new Error('expected identifier for enum');
            }

            const base_type = prop_metadata?.enum_base_type ?? 'u8';
            const size = PRIMITIVE_SIZES[base_type]!;

            const meta = strategy.registry.get_class_metadata(node.name, undefined, context_path);
            const limits = MOCK_INTEGER_LIMITS[base_type];

            if (
               meta?.enum_members
               && limits
            ) {
               for (const member of meta.enum_members) {
                  if (
                     member.value < limits.min
                     || member.value > limits.max
                  ) {
                     throw new Error(`enum member '${node.name}.${member.name}' value (${member.value}) exceeds the maximum value for its base type '${base_type}' (${limits.max})`);
                  }
               }
            }

            return {
               size,
               alignment: size,
               is_enum: true
            };
         },
         generate_getter: () => '',
         generate_setter: () => '',
         get_required_imports: () => new Set()
      },
      {
         can_handle: () => false,
         can_handle_type_node: (_s, node) => {
            return node.kind === 'identifier'
               && node.name === 'str';
         },
         calculate_binary_info: () => ({
            size: POINTER_SIZE,
            alignment: POINTER_SIZE,
            is_dynamic: true,
            has_dynamic_data: true,
            is_ptr: true
         }),
         generate_getter: () => '',
         generate_setter: () => '',
         get_required_imports: () => new Set()
      },
      {
         can_handle: () => false,
         can_handle_type_node: (_s, node) => {
            if (node.kind === 'array') {
               return true;
            }

            if (node.kind === 'generic') {
               return ['arr', 'map', 'set', 'sparseset', 'blob'].includes(node.name);
            }

            if (
               node.kind === 'identifier'
               && ['sparseset', 'blob'].includes(node.name)
            ) {
               return true;
            }

            return false;
         },
         can_handle_as_standalone: (node) => {
            if (node.kind === 'array') {
               return true;
            }

            if (node.kind === 'generic') {
               return ['arr', 'map', 'set', 'sparseset', 'blob'].includes(node.name);
            }

            if (
               node.kind === 'identifier'
               && ['sparseset', 'blob'].includes(node.name)
            ) {
               return true;
            }

            return false;
         },
         calculate_binary_info: () => ({
            size: POINTER_SIZE,
            alignment: POINTER_SIZE,
            is_dynamic: true,
            has_dynamic_data: true,
            is_ptr: true
         }),
         generate_getter: () => '',
         generate_setter: () => '',
         get_required_imports: () => new Set()
      },
      {
         can_handle: () => false,
         can_handle_type_node: (_s, node) => {
            return node.kind === 'tuple'
               || (
                  node.kind === 'generic'
                  && node.name === 'fixed_arr'
               );
         },
         can_handle_as_standalone: (node) => {
            return node.kind === 'tuple'
               || (
                  node.kind === 'generic'
                  && node.name === 'fixed_arr'
               );
         },
         calculate_binary_info: (strategy, resolver, node) => {
            if (
               node.kind === 'generic'
               && node.name === 'fixed_arr'
            ) {
               const type_str = stringify_type_node(node.type_arguments[0]!);
               const count_node = node.type_arguments[1]!;

               const count = Number.parseInt((count_node as IdentifierTypeNode).name, 10);
               const info = resolver.resolve(type_str).binary_type_info;

               return {
                  size: info.size * count,
                  alignment: info.alignment,
                  element_count: count,
                  element_type: type_str,
                  has_dynamic_data: info.has_dynamic_data,
                  is_nested_struct: info.is_nested_struct
               };
            }

            if (node.kind === 'tuple') {
               let size = 0;
               let align = 1;
               let has_dynamic_data = false;

               if (
                  node.element_types.length === 2
                  && node.element_types[1]!.kind === 'identifier'
                  && !Number.isNaN(Number(node.element_types[1]!.name))
                  && !PRIMITIVE_SIZES[node.element_types[1]!.name]
               ) {
                  const count = Number(node.element_types[1]!.name);
                  const type_str = stringify_type_node(node.element_types[0]!);
                  const info = resolver.resolve(type_str).binary_type_info;

                  return {
                     size: info.size * count,
                     alignment: info.alignment,
                     element_count: count,
                     element_type: type_str,
                     has_dynamic_data: info.has_dynamic_data,
                     is_nested_struct: info.is_nested_struct
                  };
               }

               for (const el of node.element_types) {
                  const type_str = stringify_type_node(el);
                  const info = resolver.resolve(type_str).binary_type_info;

                  const padding = (info.alignment - (size % info.alignment)) % info.alignment;

                  size += padding + info.size;
                  align = Math.max(align, info.alignment);
                  if (info.has_dynamic_data) {
                     has_dynamic_data = true;
                  }
               }

               size += (align - (size % align)) % align;

               return {
                  size,
                  alignment: align,
                  is_tuple: true,
                  has_dynamic_data
               };
            }

            return {
               size: 0,
               alignment: 1
            };
         },
         generate_getter: () => '',
         generate_setter: () => '',
         get_required_imports: () => new Set()
      }
   ];

   get_import_map(): ReadonlyMap<string, string> {
      return new Map();
   }

   generate_constructor_code(): string {
      return '';
   }

   generate_initialize_defaults_method_code(): string | undefined {
      return;
   }

   generate_free_method_code(): string | undefined {
      return;
   }

   generate_copy_from_method_code(): string {
      return '';
   }

   generate_hash_method_code(): string | undefined {
      return;
   }

   generate_equals_method_code(): string | undefined {
      return;
   }

   // this is purely for the mock
   override get_or_generate_view_and_schema_for_type(
      type_string: string,
      context_path?: string,
      options?: {
         use_deep_equality?: boolean;
      }
   ) {
      const existing = this.registry.get_schema_layout(type_string, undefined, context_path);

      if (
         existing
         && existing.total_size !== -1
      ) {
         return {
            class_name: type_string,
            schema: existing
         };
      }

      const node = new TypeParser(type_string).parse();

      const bin_info = this.get_binary_info_for_node(
         this.resolver,
         //
         node,
         undefined,
         context_path
      );

      if (bin_info) {
         return {
            class_name: type_string,
            schema: {
               class_name: type_string,
               total_size: bin_info.size,
               alignment: bin_info.alignment,
               properties: [],
               has_dynamic_data: bin_info.has_dynamic_data ?? false
            }
         };
      }

      return {
         class_name: type_string,
         schema: {
            class_name: type_string,
            total_size: 0,
            alignment: 1,
            properties: [],
            has_dynamic_data: false
         }
      };
   }

   override generate_default_value_string(
      value: any,
      layout: PropertyLayout,
      collected_imports?: Set<string>
   ): string {
      return JSON.stringify(value);
   }
}