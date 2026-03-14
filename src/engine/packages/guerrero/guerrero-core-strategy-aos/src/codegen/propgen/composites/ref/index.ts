'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/propgen/composites/ref/index.ts
 */

import type { PropertyLayout, BinaryTypeInfo, MetadataProperty, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { GenericTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { get_effective_property_type } from '@eldritch-engine/guerrero-core/codegen/utils';
import { generate_schema_layout_code } from '@eldritch-engine/guerrero-core/utils/schema';

import { POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

export class RefPropgen implements IPropertyCodegen {
   can_handle_type_node(
      strategy: ICodegenStrategy,
      //
      node: GenericTypeNode
   ): boolean {
      return node.kind === 'generic'
         && node.name === 'ref';
   }

   calculate_binary_info(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: GenericTypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      if (
         node.kind !== 'generic'
         || node.name !== 'ref'
      ) {
         throw new Error(`${RefPropgen.name} expects generic node 'ref'`);
      }

      const target_node = node.type_arguments[0]!;
      const target_type_str = stringify_type_node(target_node);

      const resolved = resolver.resolve(target_type_str, false, undefined, context_file_path);
      const is_abstract = resolved.binary_type_info.is_abstract_type ?? false;

      const size = is_abstract
         ? POINTER_SIZE + 4
         : POINTER_SIZE;

      return {
         size: size,
         alignment: POINTER_SIZE,
         is_ptr: true,
         is_dynamic: true,
         has_dynamic_data: false, // weak pointers do not own data
         element_type: target_type_str,
         is_abstract_type: is_abstract
      };
   }

   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean {
      const type_to_check = get_effective_property_type(property_layout);
      if (!type_to_check.startsWith('ref<')) {
         return false;
      }

      const info = property_layout.binary_info;

      return !!(
         info.is_ptr
         && !info.has_dynamic_data
      );
   }

   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string> {
      const effective_type = get_effective_property_type(property_layout);
      const resolved = strategy.resolver.resolve(effective_type, false, undefined, strategy.current_file_path);
      const target_type = resolved.binary_type_info.element_type!;

      const imports = new Set([
         'POINTER_SIZE',
         'NULLPTR',
         'IMemoryViews',
         'get_memory_views'
      ]);

      if (property_layout.binary_info.is_abstract_type) {
         const registry_name = strategy.get_abstract_registry_var_name(target_type);
         const registry_getter_name = `get_${registry_name}`;

         imports.add(registry_getter_name);
         imports.add(target_type);

         strategy.current_file_internal_imports?.add(registry_getter_name);
      } else {
         const view_info = strategy.get_or_generate_view_and_schema_for_type(target_type);

         imports.add(view_info.class_name);
      }

      return imports;
   }

   generate_private_view_field(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const effective_type = get_effective_property_type(property_layout);
      const resolved = strategy.resolver.resolve(effective_type, false, undefined, strategy.current_file_path);
      const target_type = resolved.binary_type_info.element_type!;
      const is_abstract = property_layout.binary_info.is_abstract_type;

      let view_type_name: string;

      if (is_abstract) {
         view_type_name = strategy.get_type_name_for_codegen(target_type);
      } else {
         const view_info = strategy.get_or_generate_view_and_schema_for_type(target_type);

         view_type_name = strategy.get_type_name_for_codegen(view_info.class_name);
      }

      return `\
   ${private_prop_name}!: ${view_type_name};\
`;
   }

   generate_constructor_extensions(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): {
      constructor_params?: string;
      this_assignments?: string;
      injected_properties?: string;
   } | undefined {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;

      const effective_type = get_effective_property_type(property_layout);
      const resolved = strategy.resolver.resolve(effective_type, false, undefined, strategy.current_file_path);
      const target_type = resolved.binary_type_info.element_type!;
      const is_abstract = property_layout.binary_info.is_abstract_type;

      if (is_abstract) {
         return;
      }

      const view_info = strategy.get_or_generate_view_and_schema_for_type(target_type);
      const view_type_name = strategy.get_type_name_for_codegen(view_info.class_name);

      return {
         this_assignments: `\
      this.${private_prop_name} = new ${view_type_name}(
         this.z_$buffer,
         0,
         this.z_$allocator
      );
`
      };
   }

   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const private_prop_name = `z_$${prop_key_str}_view`;
      const is_abstract = property_layout.binary_info.is_abstract_type;

      const effective_type = get_effective_property_type(property_layout);
      const resolved = strategy.resolver.resolve(effective_type, false, undefined, strategy.current_file_path);
      const target_type = resolved.binary_type_info.element_type!;

      const mw_start = strategy.generate_middleware_from_type('generate_getter_start', property_layout, class_name);
      const mw_br = strategy.generate_middleware_from_type('generate_getter_before_return', property_layout, class_name);

      if (is_abstract) {
         const type_name = strategy.get_type_name_for_codegen(target_type);
         const registry_name = strategy.get_abstract_registry_var_name(target_type);
         const registry_getter_name = `get_${registry_name}`;

         return `\
   get ${prop_key_str}(): ${type_name} | undefined {
${mw_start}
      const base_offset = this.z_$byte_offset + ${property_layout.offset};
      const ptr = this.z_$views.u32[base_offset >> 2]!;

      if (ptr === NULLPTR) {
         return;
      }

      const type_id = this.z_$views.u32[(base_offset + 4) >> 2]!;
      const registry = ${registry_getter_name}();
      const entry = registry[type_id];

      const ViewCtor = typeof entry === 'function' 
         ? entry() 
         : entry;

      //\/ #if IS_SAFETY_ENABLED
      if (!ViewCtor) {
         throw new Error(\`unknown type id \${type_id} for abstract ref '${target_type}' at offset \${base_offset}\`);
      }
      //\/ #endif

      if (
         this.${private_prop_name} == null
         || this.${private_prop_name}.constructor !== ViewCtor
      ) {
         this.${private_prop_name} = new ViewCtor(
            this.z_$buffer,
            ptr,
            this.z_$allocator
         );
      } else {
         this.${private_prop_name}.z_$byte_offset = ptr;
      }
${mw_br}
      return this.${private_prop_name};
   }\
`;
      } else {
         const view_info = strategy.get_or_generate_view_and_schema_for_type(target_type);
         const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

         return `\
   get ${prop_key_str}(): ${view_type} | undefined {
${mw_start}
      const ptr = this.z_$views.u32[(this.z_$byte_offset + ${property_layout.offset}) >> 2]!;

      if (ptr === NULLPTR) {
         return;
      }

      this.${private_prop_name}.z_$byte_offset = ptr;
${mw_br}
      return this.${private_prop_name};
   }\
`;
      }
   }

   generate_setter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const setter_access = property_layout.read_only
         ? 'private set'
         : 'set';

      const prop_key_str = String(property_layout.property_key);
      const is_abstract = property_layout.binary_info.is_abstract_type;
      const effective_type = get_effective_property_type(property_layout);
      const resolved = strategy.resolver.resolve(effective_type, false, undefined, strategy.current_file_path);
      const target_type = resolved.binary_type_info.element_type!;

      const mw_start = strategy.generate_middleware_from_type('generate_setter_start', property_layout, class_name);
      const mw_end = strategy.generate_middleware_from_type('generate_setter_end', property_layout, class_name);

      if (is_abstract) {
         const type_name = strategy.get_type_name_for_codegen(target_type);
         const registry_name = strategy.get_abstract_registry_var_name(target_type);
         const registry_getter_name = `get_${registry_name}`;

         return `\
   ${setter_access} ${prop_key_str}(value?: ${type_name}) {
${mw_start}
      const base_offset = this.z_$byte_offset + ${property_layout.offset};

      if (value == null) {
         this.z_$views.u32[base_offset >> 2] = NULLPTR;
         this.z_$views.u32[(base_offset + 4) >> 2] = NULLPTR;

         ${mw_end}

         return;
      }

      const ptr = value.z_$byte_offset;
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
      
      //\/ #if IS_SAFETY_ENABLED
      if (type_id === -1) {
         throw new Error(\`class \${value.constructor.name} is not a registered subclass of '${target_type}'\`);
      }
      //\/ #endif

      this.z_$views.u32[base_offset >> 2] = ptr;
      this.z_$views.u32[(base_offset + 4) >> 2] = type_id;
${mw_end}
   }\
`;
      } else {
         const view_info = strategy.get_or_generate_view_and_schema_for_type(target_type);
         const view_type = strategy.get_type_name_for_codegen(view_info.class_name);

         return `\
   ${setter_access} ${prop_key_str}(value?: ${view_type} | number) {
${mw_start}
      let ptr = NULLPTR;

      if (typeof value === 'number') {
         ptr = value;
      } else if (
         value != null
         && typeof value === 'object'
      ) {
         ptr = value.z_$byte_offset;
      }

      this.z_$views.u32[(this.z_$byte_offset + ${property_layout.offset}) >> 2] = ptr;
${mw_end}
   }\
`;
      }
   }

   generate_pointer_accessors(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string {
      const prop_key_str = String(property_layout.property_key);
      const ptr_prop_key = `${prop_key_str}_ptr`;

      return `\
   /** @internal */
   get ${ptr_prop_key}(): Pointer {
      return this.z_$views.u32[(this.z_$byte_offset + ${property_layout.offset}) >> 2]!;
   }

   /** @internal */
   set ${ptr_prop_key}(ptr: Pointer) {
      this.z_$views.u32[(this.z_$byte_offset + ${property_layout.offset}) >> 2] = ptr;
   }\
`;
   }

   can_handle_as_standalone(
      type_node: GenericTypeNode
   ): boolean {
      return type_node.kind === 'generic'
         && type_node.name === 'ref';
   }

   generate_standalone_view_class(
      strategy: ICodegenStrategy,
      //
      type_node: GenericTypeNode,
      class_name: string
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   } {
      const target_node = type_node.type_arguments[0]!;
      const target_type_str = stringify_type_node(target_node);

      const resolved = strategy.resolver.resolve(target_type_str, false, undefined, strategy.current_file_path);
      const is_abstract = resolved.binary_type_info.is_abstract_type ?? false;

      const imports = new Set<string>([
         'SchemaLayout',
         'Pointer',
         'IAllocator',
         'IView',
         'IViewConstructor',
         'NULLPTR',
         'IMemoryViews',
         'get_memory_views'
      ]);

      const internal_dependencies = new Set<string>();

      const schema: SchemaLayout = {
         class_name: class_name,
         total_size: is_abstract
            ? 8
            : 4,
         alignment: 4,
         has_dynamic_data: false,
         properties: []
      };

      const schema_code = generate_schema_layout_code(strategy, schema);

      let value_getter: string;
      let value_setter: string;
      let type_hint: string;

      if (is_abstract) {
         const registry_name = strategy.get_abstract_registry_var_name(target_type_str);
         const registry_getter_name = `get_${registry_name}`;

         strategy.current_file_internal_imports?.add(registry_getter_name);

         type_hint = strategy.get_type_name_for_codegen(target_type_str);

         imports.add(target_type_str);

         value_getter = `
      const ptr = this.z_$views.u32[this.z_$byte_offset >> 2]!;

      if (ptr === NULLPTR) {
         return;
      }

      const type_id = this.z_$views.u32[(this.z_$byte_offset + 4) >> 2]!;

      const registry = ${registry_getter_name}();
      const entry = registry[type_id];

      const ViewCtor = typeof entry === 'function'
         ? entry()
         : entry;

      return new ViewCtor(this.z_$buffer, ptr, this.z_$allocator);
   `;

         value_setter = `
      if (value == null) {
         this.z_$views.u32[this.z_$byte_offset >> 2] = NULLPTR;
         this.z_$views.u32[(this.z_$byte_offset + 4) >> 2] = NULLPTR;

         return;
      }

      const registry = ${registry_getter_name}();
      const type_id = registry
         .findIndex(
            (e) => (
               typeof e === 'function'
               ? e()
               : e
            ) === value.constructor
         );

      this.z_$views.u32[this.z_$byte_offset >> 2] = value.z_$byte_offset;
      this.z_$views.u32[(this.z_$byte_offset + 4) >> 2] = type_id;
   `;
      } else {
         const target_view_info = strategy.get_or_generate_view_and_schema_for_type(target_type_str);

         type_hint = strategy.get_type_name_for_codegen(target_view_info.class_name);

         if (target_view_info.class_name.startsWith('___intr_')) {
            internal_dependencies.add(target_view_info.class_name);
         } else {
            imports.add(target_view_info.class_name);
         }

         value_getter = `
      const ptr = this.z_$views.u32[this.z_$byte_offset >> 2]!;

      if (ptr === NULLPTR) {
         return;
      }

      return new ${type_hint}(this.z_$buffer, ptr, this.z_$allocator);
   `;

         value_setter = `
      const ptr = (value == null)
         ? NULLPTR
         : (
            typeof value === 'number'
            ? value
            : value.z_$byte_offset
         );

      this.z_$views.u32[this.z_$byte_offset >> 2] = ptr;
   `;
      }

      const code = `
export class ${class_name} {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   readonly z_$view: DataView;
   readonly z_$views: IMemoryViews;
   readonly z_$buffer: ArrayBufferLike;
   z_$byte_offset: Pointer;
   readonly z_$allocator?: IAllocator;

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator,
      //
      owner_constructor?: IViewConstructor<IView>,
      owner_allocation_ptr?: Pointer,
      //
      is_new_instance?: boolean
   ) {
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$view = new DataView(buffer);
      this.z_$views = get_memory_views(buffer);
      this.z_$allocator = allocator;
   }

   get value(): ${type_hint} | undefined { ${value_getter} }
   set value(value?: ${type_hint} | number) { ${value_setter} }

   z_$copy_from(source: any) {
      if (source instanceof ${class_name}) {
         this.z_$views.u32[this.z_$byte_offset >> 2] = source.z_$views.u32[source.z_$byte_offset >> 2]!;

         ${is_abstract
            ? `this.z_$views.u32[(this.z_$byte_offset + 4) >> 2] = source.z_$views.u32[(source.z_$byte_offset + 4) >> 2]!;`
            : ''}
      } else {
         this.value = source;
      }
   }
}
`;

      return {
         code,
         imports,
         schema,
         internal_dependencies
      };
   }
}