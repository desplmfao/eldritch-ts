'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/utils.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { InternalCompilerError } from '@self/diagnostics/errors/internal';
import { MissingConstructorError } from '@self/diagnostics/errors/resolution';

export function emit_factory_stub(
   visitor: IMontenegroVisitor,
   //
   class_name: string,
   //
   decl: swc.ClassDeclaration
): void {
   const factory_name = `${class_name}_factory`;
   const ctor_name = `${class_name}_constructor`;

   const sig = visitor.ctx.function_registry.get(factory_name);
   const ctor_sig = visitor.ctx.function_registry.get(ctor_name);

   if (!sig) {
      return;
   }

   visitor.ctx.reset_scope();
   visitor.ctx.emitter.start_function(factory_name, sig.type_index, sig.params, Valtype.i32);

   let lookup_name = class_name;
   let context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(class_name)) {
      const entry = visitor.ctx.type_alias_map.get(class_name)!;

      lookup_name = entry.original_name;
      context_path = entry.file_path;
   }

   const resolved = visitor.ctx.resolver.resolve(lookup_name, false, undefined, context_path);
   const schema = visitor.ctx.registry.get_schema_layout(resolved.canonical_string, resolved.source_path, undefined);

   if (
      !schema
      || schema.total_size <= 0
   ) {
      visitor.ctx.raise(new InternalCompilerError(visitor.ctx, decl.identifier.span, `cannot generate factory for '${class_name}'. class has no valid binary layout or properties`));

      return;
   }

   const size = schema.total_size;

   const malloc_sig = visitor.ctx.function_registry.get('__wasm_memory_malloc')
      ?? (
         visitor.ctx.builtin_map.has('__wasm_memory_malloc')
            ? visitor.ctx.function_registry.get(visitor.ctx.builtin_map.get('__wasm_memory_malloc')!)
            : undefined
      );

   if (!malloc_sig) {
      visitor.ctx.raise(new MissingConstructorError(visitor.ctx, decl.identifier.span, `factory generation failed: '__wasm_memory_malloc' not found`));

      return;
   }

   visitor.ctx.emitter.emit_const(size, Valtype.i32);
   visitor.ctx.emitter.emit_op(Opcodes.call, malloc_sig.index);

   const ptr_idx = sig.params.length;
   visitor.ctx.emitter.add_local(Valtype.i32);
   visitor.ctx.emitter.emit_op(Opcodes.local_set, ptr_idx);

   if (ctor_sig) {
      visitor.ctx.emitter.emit_op(Opcodes.local_get, ptr_idx);

      for (let i = 0; i < sig.params.length; i++) {
         visitor.ctx.emitter.emit_op(Opcodes.local_get, i);
      }

      visitor.ctx.emitter.emit_op(Opcodes.call, ctor_sig.index);
   }

   visitor.ctx.emitter.emit_op(Opcodes.local_get, ptr_idx);

   if (visitor.ctx.emitter.current_function) {
      visitor.ctx.optimizer.run_function_optimizations(visitor.ctx.emitter.current_function);
   }
}

export function emit_instance_field_initializers(
   visitor: IMontenegroVisitor
): void {
   if (!visitor.ctx.active_class_context) {
      return;
   }

   let lookup_name = visitor.ctx.active_class_context;
   let context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(lookup_name)) {
      const entry = visitor.ctx.type_alias_map.get(lookup_name)!;

      lookup_name = entry.original_name;
      context_path = entry.file_path;
   }

   const resolved = visitor.ctx.resolver.resolve(lookup_name, false, undefined, context_path);
   const schema = visitor.ctx.registry.get_schema_layout(resolved.canonical_string, resolved.source_path, undefined);
   const metadata = visitor.ctx.registry.get_class_metadata(resolved.canonical_string, resolved.source_path, undefined);

   if (
      schema
      && metadata
   ) {
      const this_sym = visitor.ctx.current_scope.symbols.get('this');
      const this_idx = this_sym ? this_sym.index : 0;

      for (const prop_meta of metadata.properties) {
         if (prop_meta.default_value != null) {
            const layout = schema.properties.find(p => String(p.property_key) === String(prop_meta.property_key));

            if (layout) {
               if (
                  layout.binary_info.is_union
                  && layout.is_optional
                  && layout.binary_info.variants?.length === 1
               ) {
                  visitor.ctx.emitter.emit_op(Opcodes.local_get, this_idx);
                  visitor.ctx.emitter.emit_const(1, Valtype.i32);
                  visitor.ctx.emitter.emit_op(Opcodes.i32_store8, 0, layout.offset);

                  const variant_info = layout.binary_info.variants[0]!.binary_info;
                  const variant_type = layout.binary_info.variants[0]!.type_string;

                  const wasm_type = visitor.ctx.resolve_wasm_type(variant_type, {} as swc.Node);

                  if (wasm_type != null) {
                     const data_offset_in_struct = (1 + (variant_info.alignment - 1)) & ~(variant_info.alignment - 1);
                     const total_offset = layout.offset + data_offset_in_struct;

                     visitor.ctx.emitter.emit_op(Opcodes.local_get, this_idx);

                     const val = prop_meta.default_value;

                     if (
                        typeof val === 'number'
                        || typeof val === 'boolean'
                        || typeof val === 'bigint'
                     ) {
                        visitor.ctx.emitter.emit_const(val, wasm_type);
                     } else {
                        visitor.ctx.emitter.emit_const(val as number, wasm_type);
                     }

                     visitor.ctx.emitter.emit_store_n(wasm_type, variant_info.size, Math.log2(variant_info.alignment), total_offset);
                  }

                  continue;
               }

               const wasm_type = visitor.ctx.resolve_wasm_type(layout.type, {} as swc.Node);

               if (wasm_type != null) {
                  visitor.ctx.emitter.emit_op(Opcodes.local_get, this_idx);

                  const val = prop_meta.default_value;

                  if (
                     typeof val === 'number'
                     || typeof val === 'boolean'
                     || typeof val === 'bigint'
                  ) {
                     visitor.ctx.emitter.emit_const(val, wasm_type);
                  } else {
                     visitor.ctx.emitter.emit_const(val as number, wasm_type);
                  }

                  visitor.ctx.emitter.emit_store_n(wasm_type, layout.size, Math.log2(layout.alignment), layout.offset);
               }
            }
         }
      }
   }
}