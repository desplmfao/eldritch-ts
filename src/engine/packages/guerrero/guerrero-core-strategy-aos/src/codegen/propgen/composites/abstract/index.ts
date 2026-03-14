'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/abstract/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';
import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';

export class AbstractPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: TypeNode,
      context_file_path?: string
   ): boolean {
      if (node.kind !== 'identifier') {
         return false;
      }

      if (node.name === 'Struct') {
         return false;
      }

      const meta = strategy.registry.get_class_metadata(node.name, undefined, context_file_path ?? strategy.current_file_path);

      return meta?.is_abstract === true;
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      const type_str = stringify_type_node(node);
      const resolved = resolver.resolve(type_str, false, undefined, context_file_path);

      return {
         size: POINTER_SIZE,
         alignment: POINTER_SIZE,
         is_abstract_type: true,
         has_dynamic_data: true,
         is_ptr: true,
         is_dynamic: true,
         element_type: type_str,
         element_schema: resolved.schema_layout
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      const info = property_layout.binary_info;

      if (
         info.is_abstract_type
         && !info.element_type
         && !info.key_type
         && info.element_count == null
      ) {
         return true;
      }

      if (
         info.is_union
         && info.is_optional
         && info.variants?.length === 1
      ) {
         const variant_info = info.variants[0]!.binary_info;

         return variant_info.is_abstract_type === true
            && !variant_info.element_type
            && !variant_info.key_type
            && variant_info.element_count == null;
      }

      return false;
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const abstract_type_name = get_effective_property_type(property_layout);

      const registry_name = strategy.get_abstract_registry_var_name(abstract_type_name);
      const registry_getter_name = `get_${registry_name}`;

      return new Set([
         'NULLPTR',
         'LITTLE_ENDIAN',
         abstract_type_name,
         registry_getter_name
      ]);
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      return `\
   ${private_prop_name}?: ${type_name};
`;
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      const registry_name = strategy.get_abstract_registry_var_name(raw_type_name);
      const registry_getter_name = `get_${registry_name}`;
      const is_optional = property_layout.binary_info.is_optional;

      const return_type = is_optional
         ? `${type_name} | undefined`
         : `${type_name}`;

      strategy.current_file_internal_imports?.add(registry_getter_name);

      const comment_block = property_layout.description
         ? `\
   /**
    * ${property_layout.description.replace(/\n/g, '\n    * ')}
    */\
`
         : '';

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_getter_after_safety_check', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      return `\
${comment_block}
   get ${prop_key_str}(): ${return_type} {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const ptr = this.z_$views.u32[(this.z_$byte_offset + prop_schema.offset) >> 2]!;

      if (ptr === NULLPTR) {
         return;
      }
${mw_asc}

      const type_id = this.z_$allocator!.views.u16[ptr >> 1]!;
      
      const registry = ${registry_getter_name}();
      const entry = registry[type_id];

      const ViewCtor = typeof entry === 'function' 
         ? entry() 
         : entry;
      
      //\/ #if IS_SAFETY_ENABLED
      if (!ViewCtor) {
         throw new Error(\`unknown type id \${type_id} for ${type_name}\`);
      }
      //\/ #endif

      const payload_alignment = ViewCtor.z_$schema.alignment;
      const raw_header_size = 2; // u16 type_id
      const payload_offset = (raw_header_size + (payload_alignment - 1)) & ~(payload_alignment - 1);

      if (!(this.${private_prop_name} instanceof ViewCtor)) {
         this.${private_prop_name} = new ViewCtor(this.z_$allocator!.buffer, ptr + payload_offset, this.z_$allocator!);
      } else {
         this.${private_prop_name}.z_$byte_offset = ptr + payload_offset;
      }

${mw_br}
      return this.${private_prop_name};
   }\
`;
   }

   generate_setter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const raw_type_name = get_effective_property_type(property_layout);
      const type_name = strategy.get_type_name_for_codegen(raw_type_name);

      const registry_name = strategy.get_abstract_registry_var_name(raw_type_name);
      const registry_getter_name = `get_${registry_name}`;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_asc = strategy.generate_middleware_from_type('generate_setter_after_safety_check', property_layout, class_name);
      const mw_ba = strategy.generate_middleware_from_type('generate_setter_before_assignment', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      return `\
   set ${prop_key_str}(value?: ${type_name}) {
${mw_start}
      const prop_schema = ${class_name}.z_$schema.properties[${property_layout.order}]!;
      const old_ptr = this.z_$views.u32[(this.z_$byte_offset + prop_schema.offset) >> 2]!;

      if (old_ptr !== NULLPTR) {
         this.${prop_key_str}?.free?.();

         this.z_$allocator!.free(old_ptr);
         this.z_$views.u32[(this.z_$byte_offset + prop_schema.offset) >> 2] = NULLPTR;
      }

      if (!value) {
         this.${private_prop_name} = undefined;
${mw_asc}
${mw_end}
         return;
      }
      
      const registry = ${registry_getter_name}();
      
      const type_id = registry
         .findIndex(
            (entry) => {
               const ctor = typeof entry === 'function' 
                  ? entry() 
                  : entry;

               return ctor === value.constructor;
            }
         );

      /// #if IS_SAFETY_ENABLED
      if (type_id === -1) {
         throw new Error(\`class \${value.constructor.name} is not a registered subclass of '${type_name}'\`);
      }
      /// #endif
${mw_asc}

      const payload_schema = value.constructor.z_$schema as SchemaLayout;
      const raw_header_size = 2; // u16
      const payload_alignment = payload_schema.alignment;
      
      const payload_offset = (raw_header_size + (payload_alignment - 1)) & ~(payload_alignment - 1);
      const total_size = payload_offset + payload_schema.total_size;

${mw_ba}
      const new_ptr = this.z_$allocator!.allocate(total_size, this.constructor as IViewConstructor, this.z_$owner_allocation_ptr);
      
      this.z_$allocator!.views.u16[new_ptr >> 1] = type_id;

      const ViewCtor = value.constructor;
      const temp_view = new ViewCtor(this.z_$allocator!.buffer, new_ptr + payload_offset, this.z_$allocator!);

      temp_view.z_$copy_from(value);

      this.z_$views.u32[(this.z_$byte_offset + prop_schema.offset) >> 2] = new_ptr;
${mw_end}
   }\
`;
   }

   generate_free_statement(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const prop_offset_expr = `this.z_$byte_offset + ${class_name}.z_$schema.properties[${property_layout.order}]!.offset`;

      return `\
      {
         const ptr = this.z_$views.u32[(${prop_offset_expr}) >> 2]!;

         if (ptr !== NULLPTR) {
            this.${prop_key_str}?.free?.();

            this.z_$allocator!.free(ptr);
            this.z_$views.u32[(${prop_offset_expr}) >> 2] = NULLPTR;
         }
      }\
`;
   }

   generate_schema_property_extension(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined {
      const effective_type = get_effective_property_type(layout);
      const view_info = strategy.get_or_generate_view_and_schema_for_type(effective_type);
      const type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      const registry_name = strategy.get_abstract_registry_var_name(effective_type);
      const registry_getter_name = `get_${registry_name}`;

      strategy.current_file_internal_imports?.add(registry_getter_name);

      return `get_struct_schema: () => ${type_name}.z_$schema,
resolve_abstract_type: (type_id: number) => {
   const registry = ${registry_getter_name}();
   const entry = registry[type_id];

   const ctor = typeof entry === 'function'
      ? entry()
      : entry;

   return ctor?.z_$schema;
},`;
   }
}