'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/identifier.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes, unpack_typed_ref, pack_typed_ref } from '@eldritch-engine/type-utils/montenegro/wasm';

import { UndefinedSymbolError } from '@self/diagnostics/errors/resolution';

export function handle_identifier_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.Identifier,
   //
   hint?: Valtype
): void {
   const name = node.value;

   let lookup_name = name;
   let context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(name)) {
      const entry = visitor.ctx.type_alias_map.get(name)!;

      lookup_name = entry.original_name;
      context_path = entry.file_path;
   }

   const class_meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, context_path);

   if (
      class_meta
      && !class_meta.is_abstract
   ) {
      const factory_name = `${name}_factory`;
      const factory_sig = visitor.ctx.function_registry.get(factory_name);

      if (factory_sig) {
         visitor.ctx.emitter.emit_op_ext(
            Opcodes.i32_const,
            [factory_sig.index],
            {
               kind: 'func_idx_ref'
            }
         );

         visitor.ctx.type_stack.push(Valtype.i32);

         return;
      }
   }

   try {
      const symbol = visitor.ctx.resolve_local_symbol(name);

      if (
         symbol.is_virtual
         && visitor.ctx.type_stack.length === 0
         && visitor.ctx.virtual_stack.length > 0
         && visitor.ctx.virtual_stack[visitor.ctx.virtual_stack.length - 1] === symbol
      ) {
         visitor.ctx.virtual_stack.pop();

         symbol.is_virtual = false;
      } else {
         if (symbol.is_virtual) {
            visitor.ctx.spill_until(symbol);
         }

         visitor.ctx.emitter.emit_op(Opcodes.local_get, symbol.index);
      }

      visitor.ctx.type_stack.push(symbol.wasm_type);
   } catch (e) {
      const global_sym = visitor.ctx.resolve_global_symbol(name);

      if (global_sym) {
         visitor.ctx.emitter.emit_op(Opcodes.global_get, global_sym.index);
         visitor.ctx.type_stack.push(global_sym.wasm_type);

         return;
      }

      if (visitor.ctx.builtin_map.has(name)) {
         const mangled_name = visitor.ctx.builtin_map.get(name)!;
         const func_sig = visitor.ctx.function_registry.get(mangled_name);

         if (func_sig) {
            visitor.ctx.emitter.emit_ref_func(func_sig.index);
            visitor.ctx.type_stack.push(pack_typed_ref(Valtype.ref_null, func_sig.type_index));

            return;
         }
      }

      const func_sig = visitor.ctx.function_registry.get(name);

      if (func_sig) {
         visitor.ctx.emitter.emit_ref_func(func_sig.index);
         visitor.ctx.type_stack.push(pack_typed_ref(Valtype.ref_null, func_sig.type_index));

         return;
      }

      visitor.ctx.raise(new UndefinedSymbolError(visitor.ctx, node.span, name));

      const fallback_type = hint ?? Valtype.i32;

      switch (fallback_type) {
         case Valtype.i32: {
            visitor.ctx.emitter.emit_const(0, Valtype.i32);

            break;
         }

         case Valtype.i64: {
            visitor.ctx.emitter.emit_const(0n, Valtype.i64);

            break;
         }

         case Valtype.f32: {
            visitor.ctx.emitter.emit_const(0, Valtype.f32);

            break;
         }

         case Valtype.f64: {
            visitor.ctx.emitter.emit_const(0, Valtype.f64);

            break;
         }

         case Valtype.v128: {
            visitor.ctx.emitter.emit_op(Opcodes.v128_const, new Uint8Array(16));

            break;
         }

         default: {
            const unpacked = unpack_typed_ref(fallback_type);

            if (unpacked) {
               visitor.ctx.emitter.emit_op(Opcodes.ref_null, unpacked.index);
            }

            visitor.ctx.emitter.emit_op(Opcodes.ref_null, fallback_type);

            break;
         }
      }

      visitor.ctx.type_stack.push(fallback_type);
   }
}