'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/utils/schema.ts
 */

import type { SchemaLayout, PropertyLayout, BinaryTypeInfo, UnionVariantMetadata } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';

import { ENV } from '@eldritch-engine/utils/env';

export function escape_string_for_code(
   str?: string | symbol
): string {
   if (str == null) {
      return 'undefined';
   }

   if (typeof str === 'symbol') {
      return `Symbol.for('${String(str.description).replace(/'/g, "\\'")}')`;
   }

   const escaped = str
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r');

   return `'${escaped}'`;
}

function generate_union_variants_code(
   strategy: ICodegenStrategy,
   //
   variants: UnionVariantMetadata[],
   indent_level: number,
   collected_imports?: Set<string>
): string {
   const indent_unit = '   ';
   const p_indent = indent_unit.repeat(indent_level + 1);
   const c_indent = indent_unit.repeat(indent_level + 2);

   return `\
[
${variants.map(v => `\
${p_indent}{
${c_indent}type_string: ${escape_string_for_code(v.type_string)},
${c_indent}tag: ${v.tag},
${c_indent}binary_info: ${generate_binary_type_info_code(strategy, v.binary_info, indent_level + 2, collected_imports)}
${p_indent}}\
`).join(',\n')}
${indent_unit.repeat(indent_level)}]\
`;
}

function generate_binary_type_info_code(
   strategy: ICodegenStrategy,
   //
   bti: BinaryTypeInfo,
   indent_level: number,
   collected_imports?: Set<string>
): string {
   const indent_unit = '   ';
   const p_indent = indent_unit.repeat(indent_level + 1);
   const lines: string[] = [];

   if (bti.size) lines.push(`${p_indent}size: ${bti.size},`);
   if (bti.alignment) lines.push(`${p_indent}alignment: ${bti.alignment},`);
   if (bti.element_count) lines.push(`${p_indent}element_count: ${bti.element_count},`);
   if (bti.is_nested_struct) lines.push(`${p_indent}is_nested_struct: true,`);
   if (bti.is_dynamic) lines.push(`${p_indent}is_dynamic: true,`);
   if (bti.has_dynamic_data) lines.push(`${p_indent}has_dynamic_data: true,`);
   if (bti.is_optional) lines.push(`${p_indent}is_optional: true,`);
   if (bti.is_ptr) lines.push(`${p_indent}is_ptr: true,`);
   if (bti.is_enum) lines.push(`${p_indent}is_enum: true,`);
   if (bti.is_tuple) lines.push(`${p_indent}is_tuple: true,`);
   if (bti.is_abstract_type) lines.push(`${p_indent}is_abstract_type: true,`);
   if (bti.is_indexed_abstract) lines.push(`${p_indent}is_indexed_abstract: true,`);

   const debug_lines: string[] = [];

   if (bti.key_type) debug_lines.push(`${p_indent}key_type: ${escape_string_for_code(bti.key_type)},`);
   if (bti.element_type) debug_lines.push(`${p_indent}element_type: ${escape_string_for_code(bti.element_type)},`);

   if (bti.key_schema) {
      if (ENV.VERBOSE_BUILDTIME) {
         console.debug(`generating schema for key type '${bti.key_type}'`);
      }

      strategy.get_or_generate_view_and_schema_for_type(bti.key_type!);
      const resolved_name = strategy.get_type_name_for_codegen(bti.key_schema.class_name!);

      if (resolved_name.startsWith('___intr_')) {
         strategy.current_file_internal_imports?.add(resolved_name);
      }

      debug_lines.push(`${p_indent}key_schema: ${generate_schema_layout_code(strategy, bti.key_schema, resolved_name, indent_level + 1, collected_imports)},`);
   }

   if (bti.element_schema) {
      if (ENV.VERBOSE_BUILDTIME) {
         console.debug(`generating schema for element type '${bti.element_type}'`);
      }

      strategy.get_or_generate_view_and_schema_for_type(bti.element_type!);
      const resolved_name = strategy.get_type_name_for_codegen(bti.element_schema.class_name!);

      if (resolved_name.startsWith('___intr_')) {
         strategy.current_file_internal_imports?.add(resolved_name);
      }

      debug_lines.push(`${p_indent}element_schema: ${generate_schema_layout_code(strategy, bti.element_schema, resolved_name, indent_level + 1, collected_imports)},`);
   }

   if (bti.is_union) {
      debug_lines.push(`${p_indent}is_union: true,`);

      if (bti.variants) {
         for (const variant of bti.variants) {
            strategy.get_or_generate_view_and_schema_for_type(variant.type_string);
         }

         debug_lines.push(`${p_indent}variants: ${generate_union_variants_code(strategy, bti.variants, indent_level + 1, collected_imports)},`);
      }
   }

   if (bti.element_schemas) {
      const schemas_code = bti.element_schemas.map(s => {
         strategy.get_or_generate_view_and_schema_for_type(s.class_name!);
         const resolved_name = strategy.get_type_name_for_codegen(s.class_name!);

         if (resolved_name.startsWith('___intr_')) {
            strategy.current_file_internal_imports?.add(resolved_name);
         }

         return generate_schema_layout_code(strategy, s, resolved_name, indent_level + 2, collected_imports);
      }).join(`,\n${p_indent}${indent_unit}`);

      debug_lines.push(`${p_indent}element_schemas: [\n${p_indent}${indent_unit}${schemas_code}\n${p_indent}],`);
   }

   if (debug_lines.length > 0) {
      lines.push(`${p_indent}/// #if RUNTIME_GUERRERO_DEBUG_SCHEMA`);
      lines.push(...debug_lines);
      lines.push(`${p_indent}/// #endif`);
   }

   return `{\n${lines.join('\n')}\n${indent_unit.repeat(indent_level)}}`;
}

function generate_property_layout_code(
   strategy: ICodegenStrategy,
   //
   prop_layout: PropertyLayout,
   class_name: string,
   indent_level: number,
   collected_imports?: Set<string>
): string {
   const indent_unit = '   ';
   const p_indent = indent_unit.repeat(indent_level + 1);

   const debug_lines: string[] = [];
   const essential_lines: string[] = [];

   // TODO: fix import resolution for this
   // if (prop_layout.default_value) essential_lines.push(`${p_indent}default_value: ${strategy.generate_default_value_string(prop_layout.default_value, prop_layout, collected_imports)},`);
   if (prop_layout.use_deep_equality) essential_lines.push(`${p_indent}use_deep_equality: ${prop_layout.use_deep_equality},`);

   essential_lines.push(`${p_indent}offset: ${prop_layout.offset},`);
   essential_lines.push(`${p_indent}size: ${prop_layout.size},`);
   essential_lines.push(`${p_indent}alignment: ${prop_layout.alignment},`);
   essential_lines.push(`${p_indent}binary_info: ${generate_binary_type_info_code(strategy, prop_layout.binary_info, indent_level + 1, collected_imports)}`);

   debug_lines.push(`${p_indent}property_key: ${escape_string_for_code(prop_layout.property_key)},`);

   if (prop_layout.display_name) debug_lines.push(`${p_indent}display_name: ${escape_string_for_code(prop_layout.display_name)},`);
   if (prop_layout.description) debug_lines.push(`${p_indent}description: ${escape_string_for_code(prop_layout.description)},`);
   if (prop_layout.serializable) debug_lines.push(`${p_indent}serializable: ${prop_layout.serializable},`);
   if (prop_layout.read_only) debug_lines.push(`${p_indent}read_only: ${prop_layout.read_only},`);

   debug_lines.push(`${p_indent}order: ${prop_layout.order},`);
   debug_lines.push(`${p_indent}type: ${escape_string_for_code(prop_layout.fqt ?? prop_layout.type)},`);

   if (prop_layout.start_line) debug_lines.push(`${p_indent}start_line: ${prop_layout.start_line},`);
   if (prop_layout.start_column) debug_lines.push(`${p_indent}start_column: ${prop_layout.start_column},`);
   if (prop_layout.start_offset) debug_lines.push(`${p_indent}start_offset: ${prop_layout.start_offset},`);
   if (prop_layout.end_line) debug_lines.push(`${p_indent}end_line: ${prop_layout.end_line},`);
   if (prop_layout.end_column) debug_lines.push(`${p_indent}end_column: ${prop_layout.end_column},`);
   if (prop_layout.end_offset) debug_lines.push(`${p_indent}end_offset: ${prop_layout.end_offset},`);
   if (prop_layout.enum_members) debug_lines.push(`${p_indent}enum_members: [${prop_layout.enum_members.map(m => `{ name: '${m.name}', value: ${m.value} }`).join(', ')}],`);
   if (prop_layout.bit_offset) debug_lines.push(`${p_indent}bit_offset: ${prop_layout.bit_offset},`);
   if (prop_layout.bit_width) debug_lines.push(`${p_indent}bit_width: ${prop_layout.bit_width},`);

   const extensions = strategy.generate_schema_extensions(prop_layout, class_name);

   if (extensions) {
      const indented_extensions = extensions
         .split('\n')
         .map(line => `${p_indent}${line}`)
         .join('\n');

      debug_lines.push(indented_extensions);
   }

   return `\
${p_indent}/// #if RUNTIME_GUERRERO_DEBUG_SCHEMA
${debug_lines.join('\n')}
${p_indent}/// #endif
${essential_lines.join('\n')}\
`;
}

export function generate_schema_layout_code(
   strategy: ICodegenStrategy,
   //
   layout: SchemaLayout,
   class_ctor_name: string = layout.class_name!,
   //
   indent_level: number = 1,
   collected_imports?: Set<string>
): string {
   const indent_unit = '   ';
   const p_indent = indent_unit.repeat(indent_level + 1);
   const base_indent = indent_unit.repeat(indent_level);

   const properties_code = `[\n${layout.properties.map(
      (prop_layout) => `${indent_unit.repeat(indent_level + 2)}{\n${generate_property_layout_code(strategy, prop_layout, class_ctor_name, indent_level + 2, collected_imports)}\n${indent_unit.repeat(indent_level + 2)}}`
   ).join(',\n')}\n${p_indent}]`;

   const resolved = strategy.resolver.resolve(layout.class_name!, false, undefined, strategy.current_file_path);
   const meta = strategy.registry.get_class_metadata(layout.class_name!, undefined, strategy.current_file_path);

   const is_known_class = !!meta;

   const should_include_ctor = !resolved.is_builtin
      || is_known_class
      || resolved.binary_type_info.is_nested_struct;

   let debug_block = '';

   if (should_include_ctor) {
      debug_block += `${p_indent}/// #if RUNTIME_GUERRERO_DEBUG_SCHEMA\n`;
      debug_block += `${p_indent}get class_ctor() { return ${class_ctor_name}; },\n`;
      debug_block += `${p_indent}/// #endif\n`;
   }

   const abstract_prop = layout.is_abstract_type
      ? `\n${p_indent}is_abstract_type: true,`
      : '';

   return `{
${debug_block}${p_indent}total_size: ${layout.total_size},
${p_indent}alignment: ${layout.alignment},
${p_indent}has_dynamic_data: ${layout.has_dynamic_data},${abstract_prop}
${p_indent}properties: ${properties_code}
${base_indent}}`;
}

export function sanitize_type_for_name(
   type_string: string,
   //
   user_type_name_map: Map<string, string> = new Map()
): string {
   let processed_string = type_string;

   for (const [name, sanitized_path] of user_type_name_map) {
      const regex = new RegExp(`\\b${name}\\b`, 'g');

      processed_string = processed_string.replace(regex, sanitized_path);
   }

   return processed_string
      .replace(/<|>/g, '_')
      .replace(/\[\]/g, '_arr')
      .replace(/\[|\]/g, '')
      .replace(/\(|\)/g, '_')
      .replace(/, /g, '_')
      .replace(/ /g, '')
      .replace(/\|/g, '_or_')
      .replace(/:/g, '_')
      .replace(/&/g, '_and_')
      .replace(/\//g, '_')
      .replace(/\./g, '_')
      .replace(/-/g, '_')
      .replace(/['"`]/g, '');
}