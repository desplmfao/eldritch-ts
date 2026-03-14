'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/factory.ts
 */

import type { MetadataClassExtracted, PropertyLayout, SchemaLayout, MetadataProperty, BinaryTypeInfo } from '@eldritch-engine/type-utils/guerrero/index';
import type { CodegenMiddlewareTypes, ICodegenMiddleware, ICodegenStrategy, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';
import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import { generate_schema_layout_code, sanitize_type_for_name } from '@self/utils/schema';
import { stringify_type_node, TypeParser } from '@self/layout/parser';

import { generate_import_statements } from '@self/codegen/handlers/imports';
import { get_user_type_name_map_for_sanitization, get_alias_for_user_type, get_type_name_for_codegen, resolve_fully_qualified_type } from '@self/codegen/handlers/resolution';
import { transform_source_code } from '@self/codegen/handlers/transform';
import { get_or_generate_view_and_schema_for_type, add_internal_imports_recursively } from '@self/codegen/handlers/view';

export { CodegenError } from '@self/codegen/error';

export abstract class CodegenStrategyBase implements ICodegenStrategy {
   readonly generates_iview: boolean = true;
   readonly generates_abstract_registries: boolean = true;

   abstract propgens: IPropertyCodegen[];
   middlewares: ICodegenMiddleware[] = [];

   project_root_path: string = '';
   guerrero_internal_views_path!: string;
   combined_import_map?: ReadonlyMap<string, string>;

   registry!: IBuildTimeRegistry;
   resolver!: ITypeResolver;

   alias_cache = new Map<string, string>();
   explicit_import_resolutions = new Map<string, string>();

   current_file_internal_imports?: Set<string>;
   current_file_origin?: FileOrigin;
   current_file_path?: string;

   transformation_context_path?: string;

   file_local_imports = new Set<string>([
      'IView',
      'SchemaLayout',
      'Pointer',
      'IViewConstructor',
      'PropertyLayout',
      'TlsfAllocator',
      'LITTLE_ENDIAN',
      'NULLPTR',
      'IMemoryViews',
      'get_memory_views'
   ]);

   abstract generate_constructor_code(
      layout: SchemaLayout,
      metadata: MetadataClassExtracted,
      extensions: {
         constructor_params: string;
         this_assignments: string;
         injected_properties: string;
      },
      parent_class_name?: string
   ): string;

   abstract generate_initialize_defaults_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   abstract generate_free_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   abstract generate_copy_from_method_code(
      layout: SchemaLayout
   ): string;

   abstract generate_hash_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   abstract generate_equals_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   abstract get_import_map(): ReadonlyMap<string, string>;

   get_binary_info_for_node(
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo | undefined {
      for (const propgen of this.propgens) {
         if (!propgen.can_handle_type_node?.(this, node, context_file_path)) {
            continue;
         }

         if (!propgen.calculate_binary_info) {
            throw new Error(`propgen ${propgen.constructor.name} claims to handle type node ${node.kind} but has no calculate_binary_info method`);
         }

         return propgen.calculate_binary_info(this, resolver, node, prop_metadata, context_file_path);
      }

      return;
   }

   get_user_type_name_map_for_sanitization(
      type_string: string
   ): Map<string, string> {
      return get_user_type_name_map_for_sanitization(this, type_string);
   }

   get_alias_for_user_type(
      type_name: string,
      context_path?: string
   ): string | undefined {
      return get_alias_for_user_type(this, type_name, context_path);
   }

   get_abstract_registry_var_name(
      type_string: string
   ): string {
      const fqt = this.resolve_fully_qualified_type(type_string, this.current_file_path);
      let node: TypeNode = new TypeParser(fqt).parse();

      while (
         node.kind === 'array'
         || (
            node.kind === 'generic'
            && ['arr', 'fixed_arr', 'abstract_indexed_arr', 'ref'].includes(node.name)
         )
      ) {
         if (node.kind === 'array') {
            node = node.element_type;
         } else {
            node = node.type_arguments[0]!;
         }
      }

      const base_fqt = stringify_type_node(node);
      const alias = this.get_alias_for_user_type(base_fqt, this.current_file_path);

      return `ABSTRACT_${alias ?? sanitize_type_for_name(base_fqt)}`;
   }

   get_type_name_for_codegen(
      type_name: string,
      context_path?: string
   ): string {
      return get_type_name_for_codegen(this, type_name, context_path);
   }

   resolve_fully_qualified_type(
      type_string: string,
      context_path?: string
   ): string {
      return resolve_fully_qualified_type(this, type_string, context_path);
   }

   get_or_generate_view_and_schema_for_type(
      type_string: string,
      context_path?: string,
      //
      options?: {
         use_deep_equality?: boolean;
         visited_aliases: Set<string>;
      }
   ): {
      class_name: string;
      schema: SchemaLayout;
   } {
      return get_or_generate_view_and_schema_for_type(this, type_string, context_path, options);
   }

   async transform_source_code(
      metadata: ReadonlyMap<string, MetadataClassExtracted>,
      source_code: string,
      file_path: string
   ): Promise<{
      code: string;
      imports: Set<string>;
      internal_imports: Set<string>;
   }> {
      return transform_source_code(this, metadata, source_code, file_path);
   }

   z_$generate_import_statements(): string {
      return generate_import_statements(this);
   }

   z_$add_internal_imports_recursively(
      view_name: string
   ) {
      add_internal_imports_recursively(this, view_name);
   }

   generate_default_value_string(
      value: any,
      layout: PropertyLayout,
      collected_imports?: Set<string>
   ): string {
      const sink = collected_imports ?? this.file_local_imports;

      const stringified_json = JSON.stringify(
         value,
         (k, v) => {
            if (typeof v === 'bigint') {
               return `${v.toString()}n`;
            }

            if (
               typeof v === 'object'
               && v != null
               && v.__is_identifier === true
            ) {
               sink.add(v.value);

               return `__GUERRERO_IDENTIFIER_${v.value}__`;
            }

            return v;
         }
      );

      return stringified_json
         .replace(/"__GUERRERO_IDENTIFIER_([^"]+)__"/g, '$1')
         .replace(/"(-?\d+)n"/g, '$1n');
   }

   generate_middleware_from_type(
      type: CodegenMiddlewareTypes,
      layout: PropertyLayout,
      class_name: string
   ): string {
      let code = '';

      for (const middleware of this.middlewares) {
         if (middleware[type]) {
            const snippet = middleware[type](this, layout, class_name);

            if (snippet) {
               code += snippet + '\n';
            }
         }
      }

      return code;
   }

   generate_schema_extensions(
      layout: PropertyLayout,
      class_name: string
   ): string {
      let extensions = '';

      for (const propgen of this.propgens) {
         if (propgen.can_handle(this, layout)) {
            const extension = propgen.generate_schema_property_extension?.(this, layout, class_name);

            if (extension) {
               extensions += extension + '\n';
            }
         }
      }

      for (const middleware of this.middlewares) {
         const extension = middleware.generate_schema_property_extension?.(this, layout, class_name);

         if (extension) {
            extensions += extension + '\n';
         }
      }

      return extensions.trim();
   }

   generate_view_class(
      schema: SchemaLayout,
      class_name: string,
      options?: {
         implements?: string[];
      }
   ): {
      code: string;
      imports: Set<string>;
      internal_dependencies: Set<string>;
   } {
      const imports = new Set<string>([
         'SchemaLayout',
         'IView',
         'IViewConstructor',
         'Pointer',
         'IAllocator',
         'IMemoryViews',
         'get_memory_views'
      ]);

      const internal_dependencies = new Set<string>();

      let accessors_code = '';
      let private_fields_code = '';

      const constructor_extensions = {
         constructor_params: '',
         this_assignments: '',
         injected_properties: ''
      };

      for (const prop of schema.properties) {
         const propgen = this.propgens
            .find((p) => p.can_handle(this, prop));

         if (!propgen) {
            throw new Error(`generate_view_class: No propgen found for property '${String(prop.property_key)}' (type: ${prop.type}) in generated class ${class_name}`);
         }

         const prop_imports = propgen.get_required_imports(this, prop);

         for (const imp of prop_imports) {
            imports.add(imp);
         }

         if
            (prop.binary_info.is_nested_struct
            || prop.binary_info.is_enum
         ) {
            const type_name = this.get_type_name_for_codegen(prop.fqt ?? prop.type);

            if (type_name.startsWith('___intr_')) {
               internal_dependencies.add(type_name);
            }
         }

         if (prop.binary_info.element_type) {
            const el_view = this.get_or_generate_view_and_schema_for_type(prop.binary_info.element_type);

            if (el_view.class_name.startsWith('___intr_')) {
               internal_dependencies.add(el_view.class_name);
            }
         }

         if (prop.binary_info.element_schemas) {
            for (const s of prop.binary_info.element_schemas) {
               const view = this.get_or_generate_view_and_schema_for_type(s.class_name!);

               if (view.class_name.startsWith('___intr_')) {
                  internal_dependencies.add(view.class_name);
               }
            }
         }

         if (prop.binary_info.key_type) {
            const key_view = this.get_or_generate_view_and_schema_for_type(prop.binary_info.key_type);

            if (key_view.class_name.startsWith('___intr_')) {
               internal_dependencies.add(key_view.class_name);
            }
         }

         const private_field = propgen.generate_private_view_field?.(this, prop);

         if (private_field) {
            private_fields_code += private_field + '\n';
         }

         const ext = propgen.generate_constructor_extensions?.(this, prop, class_name);

         if (ext) {
            constructor_extensions.injected_properties += ext.injected_properties ?? '';
            constructor_extensions.constructor_params += ext.constructor_params ?? '';
            constructor_extensions.this_assignments += ext.this_assignments ?? '';
         }

         accessors_code += propgen.generate_getter(this, prop, class_name) + '\n';
         accessors_code += propgen.generate_setter(this, prop, class_name) + '\n';
      }

      const mock_meta: MetadataClassExtracted = {
         class_name: class_name,
         file_path: 'generated.ts',
         start_line: 0,
         start_column: 0,
         start_offset: 0,
         end_line: 0,
         end_column: 0,
         end_offset: 0,
         class_body_start: {
            line: 0,
            column: 0
         },
         class_body_start_offset: 0,
         class_body_end: {
            line: 0,
            column: 0
         },
         class_body_end_offset: 0,
         is_reflectable: true,
         is_exported: true,
         definition_type: 'struct',
         properties: [],
         members: new Map()
      };

      const constructor_code = this.generate_constructor_code(
         schema,
         mock_meta,
         constructor_extensions
      );

      const copy_from = this.generate_copy_from_method_code(schema);
      const free_method = this.generate_free_method_code(schema, class_name);
      const hash_method = this.generate_hash_method_code(schema, class_name);
      const equals_method = this.generate_equals_method_code(schema, class_name);

      const schema_code = generate_schema_layout_code(this, schema, class_name, 1, imports);

      const implements_clause = options?.implements
         ? `implements ${options.implements.join(', ')}`
         : 'implements IView';

      const code = `\
export class ${class_name} ${implements_clause} {
   static readonly z_$schema: SchemaLayout = ${schema_code};

   ${private_fields_code}

   ${constructor_code}

   ${accessors_code}

   z_$copy_from(source: this): void ${copy_from}

   free(): void ${free_method ?? '{}'}
   
   z_$hash(): number ${hash_method ?? '{ return 0; }'}

   z_$equals(other: this): boolean ${equals_method ?? '{ return false; }'}
}
`;

      return {
         code,
         imports,
         internal_dependencies
      };
   }
}