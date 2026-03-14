'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/codegen/handlers/transform.ts
 */

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import { normalize_path } from '@eldritch-engine/utils/misc';
import { apply_code_transformations_fast, type CodeTransformation } from '@eldritch-engine/utils/std/string';
import { find_nearest_sequence, CORRECTION_SEARCH_RADIUS } from '@eldritch-engine/utils/safe_replace';

import type { CodegenStrategyBase } from '@self/codegen/factory';

import { generate_schema_layout_code } from '@self/utils/schema';
import { TypeParser } from '@self/layout/parser';
import { CodegenError } from '@self/codegen/error';

export async function transform_source_code(
   strategy: CodegenStrategyBase,
   //
   metadata: ReadonlyMap<string, MetadataClassExtracted>,
   source_code: string,
   file_path: string
): Promise<{
   code: string;
   imports: Set<string>;
   internal_imports: Set<string>;
}> {
   strategy.current_file_path = normalize_path(file_path);
   strategy.current_file_origin = strategy.registry.get_file_origin(file_path);
   strategy.transformation_context_path = strategy.current_file_path;

   strategy.current_file_internal_imports = new Set<string>();
   strategy.explicit_import_resolutions = new Map<string, string>();
   strategy.file_local_imports = new Set<string>([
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

   const transformations: CodeTransformation[] = [];
   const code_bytes = new TextEncoder().encode(source_code);
   const requests = strategy.registry.registry_requests.get(strategy.current_file_path);

   if (
      requests
      && requests.length > 0
   ) {
      for (const req of requests) {
         if (req.kind === 'abstract') {
            const registry_var_name = strategy.get_abstract_registry_var_name(req.target);
            const registry_getter = `get_${registry_var_name}`;

            strategy.current_file_internal_imports.add(registry_getter);

            transformations.push({
               start: req.start,
               end: req.end,
               text: `${registry_getter}()`
            });
         }
      }
   }

   for (const metadata_map of metadata.values()) {
      if (metadata_map.alias_for) {
         if (metadata_map.alias_mode !== 'extend') {
            const view_info = strategy.get_or_generate_view_and_schema_for_type(metadata_map.alias_for);

            transformations.push({
               start: metadata_map.start_offset,
               end: metadata_map.end_offset,
               text: `export { ${view_info.class_name} as ${metadata_map.class_name} };`
            });
         } else {
            strategy.get_or_generate_view_and_schema_for_type(metadata_map.alias_for);
         }
      }
   }

   for (const [key, class_meta] of metadata.entries()) {
      if (!class_meta.is_reflectable) {
         continue;
      }

      if (
         class_meta.alias_for
         && class_meta.alias_mode !== 'extend'
      ) {
         continue;
      }

      const abstract_ids: string[] = [];

      if (!strategy.current_file_path?.includes('/runtime/skeletons/')) {
         for (const [base_file_path, file_abstracts] of strategy.registry.abstract_implementations) {
            for (const [abstract_name, concrete_list] of file_abstracts) {
               const index = concrete_list
                  .findIndex((id) => id.file_path === strategy.current_file_path
                     && id.name === class_meta.class_name);

               if (index !== -1) {
                  const base_codegen_name = strategy.get_type_name_for_codegen(abstract_name, base_file_path);

                  strategy.explicit_import_resolutions.set(abstract_name, base_file_path);
                  strategy.file_local_imports.add(abstract_name);

                  abstract_ids.push(`${base_codegen_name}, ${index + 1}`);
               }
            }
         }
      }

      if (abstract_ids.length > 0) {
         if (class_meta.class_body_start_offset) {
            const ids_text = `\n   static readonly z_$ids = [${abstract_ids.join(', ')}];\n`;

            transformations.push({
               start: class_meta.class_body_start_offset + 1,
               end: class_meta.class_body_start_offset + 1,
               text: ids_text
            });
         }
      }

      if (class_meta.validation === 'loose') {
         continue;
      }

      if (!class_meta.is_exported) {
         transformations.push({
            start: class_meta.start_offset,
            end: class_meta.start_offset,
            text: 'export '
         });
      }

      const layout = strategy.registry.get_schema_layout(class_meta.class_name, file_path);

      if (!layout) {
         throw new CodegenError(`schema layout not found`, file_path, class_meta.class_name);
      }

      if (
         strategy.generates_iview
         && !class_meta.implements_type_names?.includes('IView')
         && class_meta.class_body_start_offset
      ) {
         const has_implements = (class_meta.implements_type_names?.length ?? 0) > 0;

         const text = has_implements
            ? ', IView'
            : ' implements IView';

         transformations.push({
            start: class_meta.class_body_start_offset,
            end: class_meta.class_body_start_offset,
            text: text
         });
      }

      if (!(class_meta.members.get('constructor')?.kind === 'constructor')) {
         for (const prop_layout of layout.properties.values()) {
            if (prop_layout.is_inherited) {
               continue;
            }

            const type_for_logic: string = prop_layout.fqt
               ?? strategy.resolve_fully_qualified_type(prop_layout.type, strategy.current_file_path);

            const type_for_code = prop_layout.type;

            let type_for_handler_check = type_for_logic;

            if (
               prop_layout.binary_info.is_union
               && prop_layout.binary_info.is_optional
               && prop_layout.binary_info.variants?.length === 1
            ) {
               type_for_handler_check = prop_layout.binary_info.variants[0]!.type_string;
            }

            const effective_prop_layout = {
               ...prop_layout,
               type: type_for_handler_check
            };

            const original_type_node = new TypeParser(type_for_code).parse();

            if (original_type_node.kind === 'identifier') {
               strategy.file_local_imports.add(original_type_node.name);
            }

            const propgen = strategy.propgens.find(p => p.can_handle(strategy, effective_prop_layout));

            if (!propgen) {
               throw new CodegenError(`no propgen found for ${prop_layout.type} (resolved: ${type_for_logic})`, file_path, class_meta.class_name, prop_layout.property_key);
            }

            let effective_type_for_gen = prop_layout.fqt ?? prop_layout.type;

            const meta = strategy.registry.get_class_metadata(prop_layout.type, undefined, strategy.current_file_path);

            if (meta?.alias_mode === 'extend') {
               effective_type_for_gen = prop_layout.type;
            }

            const layout_for_gen = {
               ...prop_layout,
               type: effective_type_for_gen,
               fully_qualified_type: prop_layout.fqt ?? type_for_logic
            };

            for (const imp of propgen.get_required_imports(strategy, layout_for_gen)) {
               strategy.file_local_imports.add(imp);
            }

            const getter_code = propgen.generate_getter(strategy, layout_for_gen, class_meta.class_name);
            const setter_code = propgen.generate_setter(strategy, layout_for_gen, class_meta.class_name);
            const ptr_accessors = propgen.generate_pointer_accessors?.(strategy, layout_for_gen, class_meta.class_name);

            const replacement_code = [
               getter_code,
               setter_code,
               ptr_accessors
            ]
               .filter(Boolean)
               .join('\n\n');

            transformations.push({
               start: prop_layout.start_offset,
               end: prop_layout.end_offset,
               text: replacement_code
            });
         }
      }

      let private_fields_acc = '';
      let private_static_fields_acc = '';

      const constructor_extensions = {
         injected_properties: '',
         constructor_params: '',
         this_assignments: ''
      };

      if (!(class_meta.members.get('constructor')?.kind === 'constructor')) {
         for (const middleware of strategy.middlewares) {
            if (middleware.generate_class_fields) {
               const fields = middleware.generate_class_fields(strategy, layout, class_meta.class_name);

               if (fields) {
                  private_fields_acc += fields + '\n';
               }
            }

            if (middleware.generate_constructor_extensions) {
               const ext = middleware.generate_constructor_extensions(strategy, layout, class_meta.class_name);

               if (ext) {
                  constructor_extensions.injected_properties += ext.injected_properties ?? '';
                  constructor_extensions.constructor_params += ext.constructor_params ?? '';
                  constructor_extensions.this_assignments += ext.this_assignments ?? '';
               }
            }

            if (middleware.get_required_class_imports) {
               const imports = middleware.get_required_class_imports(strategy, layout, class_meta.class_name);

               for (const imp of imports) {
                  strategy.file_local_imports.add(imp);
               }
            }
         }

         for (const prop_layout of layout.properties.values()) {
            if (prop_layout.is_inherited) {
               continue;
            }

            const type_for_logic: string = prop_layout.fqt
               ?? strategy.resolve_fully_qualified_type(prop_layout.type, strategy.current_file_path);

            let type_for_handler_check = type_for_logic;

            if (
               prop_layout.binary_info.is_union
               && prop_layout.binary_info.is_optional
               && prop_layout.binary_info.variants?.length === 1
            ) {
               type_for_handler_check = prop_layout.binary_info.variants[0]!.type_string;
            }

            const layout_for_check = {
               ...prop_layout,
               type: type_for_handler_check
            };

            let effective_type_for_gen = prop_layout.fqt ?? prop_layout.type;

            const meta = strategy.registry.get_class_metadata(prop_layout.type, undefined, strategy.current_file_path);

            if (meta?.alias_mode === 'extend') {
               effective_type_for_gen = prop_layout.type;
            }

            const layout_for_gen = {
               ...prop_layout,
               type: effective_type_for_gen,
               fully_qualified_type: type_for_logic
            };

            const propgen = strategy.propgens.find(p => p.can_handle(strategy, layout_for_check));

            if (propgen) {
               private_fields_acc += propgen.generate_private_view_field?.(strategy, layout_for_gen) ?? '';
               private_static_fields_acc += propgen.generate_private_static_field?.(strategy, layout_for_gen) ?? '';

               const ext = propgen.generate_constructor_extensions?.(strategy, layout_for_gen, class_meta.class_name);

               if (ext) {
                  constructor_extensions.injected_properties += ext.injected_properties ?? '';
                  constructor_extensions.constructor_params += ext.constructor_params ?? '';
                  constructor_extensions.this_assignments += ext.this_assignments ?? '';
               }
            }
         }
      }

      const schema_code = `   static readonly z_$schema: SchemaLayout = ${generate_schema_layout_code(strategy, layout, class_meta.class_name, 1, strategy.file_local_imports)};`;
      const existing_schema_field = class_meta.members.get('property::z_$schema');

      if (
         existing_schema_field
         && existing_schema_field.is_static
      ) {
         transformations.push({
            start: existing_schema_field.start_offset,
            end: existing_schema_field.end_offset,
            text: schema_code
         });
      } else if (class_meta.class_body_start_offset) {
         transformations.push({
            start: class_meta.class_body_start_offset + 1,
            end: class_meta.class_body_start_offset + 1,
            text: '\n' + schema_code
         });
      }

      const existing_manual_props = class_meta.members.get('property::z_$schema_props');

      if (
         existing_manual_props
         && existing_manual_props.is_static
      ) {
         transformations.push({
            start: existing_manual_props.start_offset,
            end: existing_manual_props.end_offset,
            text: ''
         });
      }

      let constructor_code = '';

      if (
         !(class_meta.members.get('constructor')?.kind === 'constructor')
         && !class_meta.alias_for
      ) {
         constructor_code = strategy.generate_constructor_code(layout, class_meta, constructor_extensions, class_meta.extends_type_names?.[0]);
      }

      const internal_injection = [
         private_static_fields_acc,
         private_fields_acc,
         constructor_code
      ].filter(Boolean).join('\n\n');

      if (class_meta.class_body_start_offset) {
         transformations.push({
            start: class_meta.class_body_start_offset + 1,
            end: class_meta.class_body_start_offset + 1,
            text: '\n' + internal_injection
         });
      }

      const inject_method = (
         name: string,
         code_gen: () => string | undefined
      ) => {
         const existing_method = class_meta.members.get(`method::${name}`);

         if (existing_method) {
            return;
         }

         const code = code_gen();

         if (!code) {
            return;
         }

         if (
            !existing_method
            && class_meta.class_body_end_offset
         ) {
            transformations.push({
               start: class_meta.class_body_end_offset,
               end: class_meta.class_body_end_offset,
               text: code + '\n'
            });
         }
      };

      if (!class_meta.alias_for) {
         inject_method('z_$initialize_defaults', () => strategy.generate_initialize_defaults_method_code?.(layout, class_meta.class_name));
         inject_method('free', () => `\n   free(): void ${strategy.generate_free_method_code(layout, class_meta.class_name) ?? '{}'}`);
         inject_method('z_$copy_from', () => `\n   z_$copy_from(source: this): void ${strategy.generate_copy_from_method_code(layout) ?? '{}'}`);
         inject_method('z_$hash', () => `\n   z_$hash(): number ${strategy.generate_hash_method_code(layout, class_meta.class_name) ?? '{}'}`);
         inject_method('z_$equals', () => `\n   z_$equals(other: this): boolean ${strategy.generate_equals_method_code(layout, class_meta.class_name) ?? '{}'}`);

         for (const middleware of strategy.middlewares) {
            if (middleware.on_generate_methods) {
               const method_code = middleware.on_generate_methods(strategy, class_meta.class_name, layout, class_meta);

               if (
                  method_code
                  && class_meta.class_body_end_offset
               ) {
                  transformations.push({
                     start: class_meta.class_body_end_offset,
                     end: class_meta.class_body_end_offset,
                     text: '\n' + method_code + '\n'
                  });
               }
            }
         }
      }

      if (class_meta.decorators) {
         for (const dec of class_meta.decorators) {
            let should_remove = false;

            const import_info = class_meta.imports?.get(dec.name);

            if (import_info) {
               const is_guerrero_source = import_info.source_path.includes('guerrero-core')
                  || (import_info.resolved_source_path?.includes('guerrero-core') ?? false);

               if (is_guerrero_source) {
                  const specifier = import_info.named_imports.find(s => s.local_name === dec.name);

                  if (specifier?.original_name === 'Reflectable') {
                     should_remove = true;
                  }
               }
            }

            if (should_remove) {
               transformations.push({
                  start: dec.span.start,
                  end: dec.span.end,
                  text: ''
               });
            }
         }
      }
   }

   const generated_imports = strategy.z_$generate_import_statements();

   if (generated_imports) {
      const lines = source_code.split(/\r?\n/);

      let insertion_offset = 0;

      if (
         lines.length > 0
         && (
            lines[0]!.trim().startsWith(`'';`)
            || lines[0]!.trim().startsWith(`/*!`)
         )
      ) {
         const header_end_idx = source_code.indexOf('*/');

         if (header_end_idx !== -1) {
            insertion_offset = header_end_idx + 2;
         }
      }

      transformations.push({
         start: insertion_offset,
         end: insertion_offset,
         text: '\n' + generated_imports
      });
   }

   const corrected_transformations: CodeTransformation[] = [];

   for (const t of transformations) {
      if (t.start === t.end) {
         corrected_transformations.push(t);
      } else {
         const original_length = t.end - t.start;

         let corrected_start: number | null = null;

         if (t.anchor) {
            corrected_start = find_nearest_sequence(
               code_bytes,
               new TextEncoder().encode(t.anchor),
               t.start,
               CORRECTION_SEARCH_RADIUS
            );
         }

         if (corrected_start === null) {
            corrected_start = find_nearest_sequence(
               code_bytes,
               code_bytes.subarray(t.start, t.end),
               t.start,
               CORRECTION_SEARCH_RADIUS
            );
         }

         if (corrected_start !== null) {
            corrected_transformations.push({
               start: corrected_start,
               end: corrected_start + original_length,
               text: t.text
            });
         } else {
            corrected_transformations.push(t);
         }
      }
   }

   const final_code = apply_code_transformations_fast(source_code, corrected_transformations);

   const lines = final_code.split(/\r?\n/);

   for (const metadata_map of metadata.values()) {
      if (!metadata_map.is_reflectable) {
         continue;
      }

      let definition_line_idx = -1;

      for (let i = 0; i < lines.length; i++) {
         if (lines[i]!.includes(`class ${metadata_map.class_name}`)) {
            definition_line_idx = i;

            break;
         }
      }

      if (definition_line_idx !== -1) {
         let line_content = lines[definition_line_idx]!;
         let modified = false;

         if (
            metadata_map.alias_for
            && metadata_map.alias_mode === 'extend'
         ) {
            const view_info = strategy.get_or_generate_view_and_schema_for_type(metadata_map.alias_for, file_path);

            if (!metadata_map.extends_type_names?.length) {
               const extend_clause = ` extends ${view_info.class_name}`;

               if (line_content.includes('implements')) {
                  line_content = line_content.replace('implements', `${extend_clause} implements`);
               } else if (line_content.includes('{')) {
                  line_content = line_content.replace('{', `${extend_clause} {`);
               } else {
                  line_content += extend_clause;
               }

               modified = true;
            }
         }

         if (modified) {
            lines[definition_line_idx] = line_content;
         }
      }
   }

   const result = {
      code: lines.join('\n'),
      imports: new Set<string>(),
      internal_imports: strategy.current_file_internal_imports ?? new Set<string>(),
   };

   strategy.current_file_path = undefined;
   strategy.current_file_internal_imports = undefined;
   strategy.current_file_origin = undefined;
   strategy.transformation_context_path = undefined;
   strategy.explicit_import_resolutions.clear();

   return result;
}