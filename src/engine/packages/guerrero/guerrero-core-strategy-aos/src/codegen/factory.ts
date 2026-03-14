'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/codegen/factory.ts
 */

import type { MetadataClassExtracted, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenMiddleware, IPropertyCodegen } from '@eldritch-engine/type-utils/guerrero/codegen';

import { CodegenStrategyBase } from '@eldritch-engine/guerrero-core/codegen/factory';
import { IMPORT_MAP as CORE_IMPORT_MAP } from '@eldritch-engine/guerrero-core/constants';

import { IMPORT_MAP as AOS_IMPORT_MAP } from '@self/codegen/constants';

import { FixedPrimitivePropgen } from '@self/codegen/propgen/primitives/index';
import { FixedStringPropgen } from '@self/codegen/propgen/primitives/string/fixed';

import { FixedArrayPropgen } from '@self/codegen/propgen/collections/array/fixed/index';
import { DynamicArrayPropgen } from '@self/codegen/propgen/collections/array/dynamic/index';
import { AbstractIndexedArrayPropgen } from '@self/codegen/propgen/collections/array/indexed_abstract/index';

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
import { PickPropgen } from '@self/codegen/propgen/composites/pick/index';
import { OmitPropgen } from '@self/codegen/propgen/composites/omit/index';
import { RefPropgen } from '@self/codegen/propgen/composites/ref/index';

import { EnumPropgen } from '@self/codegen/propgen/special/enum/index';

export class CodegenStrategyAOS extends CodegenStrategyBase {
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
         //
         new AbstractIndexedArrayPropgen(),
         new AbstractPropgen(),
         new UnionPropgen(),
         new EnumPropgen(),
         new TuplePropgen(),
         new FixedPrimitivePropgen(),
         new FixedStringPropgen(),
         new FixedArrayPropgen(),
         new DynamicStringPropgen(),
         new DynamicBlobPropgen(),
         new DynamicArrayPropgen(),
         new DynamicMapPropgen(),
         new DynamicSetPropgen(),
         new DynamicSparseSetPropgen(),
         new PickPropgen(),
         new OmitPropgen(),
         new RefPropgen(),
         new StructPropgen(),
         new IntersectionPropgen(),
      ];

      this.middlewares = [
         ...external_middlewares,
         {
            on_generate_methods: () => {
               return `
   [Symbol.dispose](): void {
      this.free();
   }
`;
            },
            get_required_imports: () => new Set()
         }
      ];
   }

   get_import_map(): ReadonlyMap<string, string> {
      if (!this.combined_import_map) {
         const resolved_map = new Map<string, string>();

         const all_entries = [
            ...CORE_IMPORT_MAP,
            ...AOS_IMPORT_MAP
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
      const has_defaults = layout.properties.some(p => p.default_value != null);
      const class_name = metadata.class_name;

      const initialization_call = has_defaults
         ? `\
      if (is_new_instance) {
         this.z_$initialize_defaults();
      }
` : '';

      let super_call = '';

      if (parent_class_name) {
         super_call = `\
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance,
         //
         ...args
      );\
`;
      }

      const is_abstract = metadata?.is_abstract ?? false;
      let alignment_check = '';

      if (
         !is_abstract
         && !parent_class_name
      ) {
         alignment_check = `
      //\/ #if IS_SAFETY_ENABLED
      if ((byte_offset % ${class_name}.z_$schema.alignment) !== 0) {
         throw new Error(\`${class_name} byte_offset \${byte_offset} is not aligned to \${${class_name}.z_$schema.alignment}\`);
      }
      //\/ #endif
`;
      }

      let internal_fields_injection = '';
      let assignments = '';

      if (!parent_class_name) {
         const internal_fields = [
            { name: 'z_$view', decl: '   readonly z_$view!: DataView;' },
            { name: 'z_$views', decl: '   readonly z_$views!: IMemoryViews;' },
            { name: 'z_$buffer', decl: '   readonly z_$buffer!: ArrayBufferLike;' },
            { name: 'z_$byte_offset', decl: '   readonly z_$byte_offset!: Pointer;' },
            { name: 'z_$allocator', decl: '   readonly z_$allocator?: IAllocator;' },
            { name: 'z_$owner_constructor', decl: '   readonly z_$owner_constructor?: IViewConstructor<IView>;' },
            { name: 'z_$owner_allocation_ptr', decl: '   readonly z_$owner_allocation_ptr?: Pointer;' },
         ];

         internal_fields_injection = internal_fields
            .filter(field => !metadata.members.has(`property::${field.name}`))
            .map(field => field.decl)
            .join('\n');

         assignments = `
      this.z_$buffer = buffer;
      this.z_$byte_offset = byte_offset;
      this.z_$allocator = allocator;
      this.z_$view = new DataView(buffer);
      this.z_$views = get_memory_views(buffer);

      this.z_$owner_constructor = owner_constructor;
      this.z_$owner_allocation_ptr = owner_allocation_ptr;
`;
      }

      return `
${internal_fields_injection}
${extensions.injected_properties}

   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator?: IAllocator,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean,
      //
      ...args: unknown[] // \${extensions.constructor_params}
   ) {
${super_call}
${alignment_check}
${assignments}
${extensions.this_assignments}
${initialization_call}
   }
`;
   }

   generate_initialize_defaults_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      const initialization_statements = layout.properties
         .filter(prop => prop.default_value != null)
         .map(
            (prop) => {
               const prop_key_str = String(prop.property_key);
               const default_value_str = this.generate_default_value_string(prop.default_value, prop);

               return `\
      this.${prop_key_str} = ${default_value_str};\
`;
            }
         );

      if (initialization_statements.length === 0) {
         return;
      }

      const initialization_code = `\
${initialization_statements.join('\n      ')} \
`;

      return `\
   z_$initialize_defaults(): void {
      ${initialization_code}
   }`;
   }

   generate_free_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined {
      const free_statements = [];

      for (const prop_layout of layout.properties.values()) {
         const handler = this.propgens.find(gen => gen.can_handle(this, prop_layout));

         if (handler?.generate_free_statement) {
            const free_stmt = handler.generate_free_statement(this, prop_layout, class_name);

            if (free_stmt?.trim()) {
               free_statements.push(free_stmt);
            }
         }
      }

      if (free_statements.length === 0) {
         return;
      }

      return `\
{
${free_statements.join('\n')}
   }\
`;
   }

   generate_copy_from_method_code(
      layout: SchemaLayout
   ): string {
      const copy_statements = Array.from(layout.properties.values())
         .map(
            (p) => `\
      this.${String(p.property_key)} = source.${String(p.property_key)};\
`)
         .join('\n');

      return `\
{
      if (source == null) {
         if (typeof this.z_$initialize_defaults === 'function') {
            this.z_$initialize_defaults();
         }

         super.z_$copy_from?.(undefined);

         return;
      }

      super.z_$copy_from?.(source);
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
      let hash = super.z_$hash?.() ?? 17;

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

      if (
         this.z_$byte_offset === other.z_$byte_offset
         && this.z_$buffer === other.z_$buffer
      ) {
         return true;
      }
      
      // if (super.z_$equals && !super.z_$equals(other)) return false;

${equals_statements_code.trimEnd()}

      return true;
   }\
`;
   }
}