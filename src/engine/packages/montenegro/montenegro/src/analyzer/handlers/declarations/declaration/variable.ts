'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/declarations/declaration/variable.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { normalize_path } from '@eldritch-engine/utils/misc';

import { emit_widening, valtype_to_string } from '@self/analyzer/utilities';

import { ShadowingProtectedGlobalError } from '@self/diagnostics/errors/access';
import { MissingTypeAnnotationError } from '@self/diagnostics/errors/types';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function handle_variable_declaration(
   visitor: IMontenegroVisitor,
   //
   node: swc.VariableDeclaration
): swc.VariableDeclaration {
   for (const decl of node.declarations) {
      if (decl.id.type === 'Identifier') {
         const name = decl.id.value;

         if (visitor.ctx.is_protected(name)) {
            visitor.ctx.raise(new ShadowingProtectedGlobalError(visitor.ctx, decl.id.span, name));

            continue;
         }

         let wasm_target_type: Valtype | number | undefined;
         let ts_type: string = 'unknown_variable_decl_identifier';

         // @ts-expect-error
         if (decl.id.typeAnnotation) {
            // @ts-expect-error
            ts_type = visitor.z_$unwrap_type(decl.id.typeAnnotation.typeAnnotation, decl.id.typeAnnotation.span);
            wasm_target_type = visitor.ctx.resolve_wasm_type(ts_type, decl.id);
         } else {
            if (!decl.init) {
               visitor.ctx.raise(new MissingTypeAnnotationError(visitor.ctx, decl.id.span, name));

               wasm_target_type = Valtype.i32;
               ts_type = 'any';
            } else {
               switch (decl.init.type) {
                  case 'TsAsExpression': {
                     ts_type = visitor.z_$unwrap_type(decl.init.typeAnnotation, decl.init.span);

                     break;
                  }

                  case 'NewExpression': {
                     ts_type = visitor.z_$resolve_new_expression_ts_type(decl.init);

                     break;
                  }

                  case 'NumericLiteral': {
                     const raw = decl.init.raw
                        || String(decl.init.value);

                     ts_type = (
                        raw.includes('.')
                        || raw.includes('e')
                     )
                        ? 'f64'
                        : 'i32';

                     break;
                  }

                  case 'StringLiteral': {
                     ts_type = 'string';

                     break;
                  }

                  case 'BooleanLiteral': {
                     ts_type = 'boolean';

                     break;
                  }

                  case 'BigIntLiteral': {
                     ts_type = 'i64';

                     break;
                  }

                  case 'Identifier': {
                     try {
                        const sym = visitor.ctx.resolve_local_symbol(decl.init.value);

                        ts_type = sym.ts_type;
                     } catch {
                        const func_sig = visitor.ctx.function_registry.get(decl.init.value);

                        if (func_sig) {
                           const params = func_sig.params
                              .map((p, i) => `__p${i}: ${valtype_to_string(p)}`)
                              .join(', ');

                           const ret = func_sig.return_type
                              ? valtype_to_string(func_sig.return_type)
                              : 'void';

                           ts_type = `(${params}) => ${ret}`;
                        }
                     }

                     break;
                  }

                  case 'CallExpression': {
                     const callee = decl.init.callee;

                     if (callee.type === 'Identifier') {
                        const sig = visitor.ctx.function_registry.get(callee.value);

                        if (sig) {
                           let lookup = callee.value;

                           if (visitor.ctx.type_alias_map.has(lookup)) {
                              lookup = visitor.ctx.type_alias_map.get(lookup)!.original_name;
                           }

                           const raw_metadata = visitor.ctx.registry.functions.get(normalize_path(visitor.ctx.file_path))?.get(lookup);

                           ts_type = raw_metadata?.return_type ?? 'unknown_call_result';
                        }
                     } else if (callee.type === 'MemberExpression') {
                        const obj_ts_type = visitor.z_$resolve_expression_ts_type(callee.object);

                        if (callee.property.type === 'Identifier') {
                           const method_name = callee.property.value;

                           const resolved_base = visitor.ctx.resolver.resolve(obj_ts_type, false, undefined, visitor.ctx.file_path);
                           const meta = visitor.ctx.registry.get_class_metadata(resolved_base.canonical_string, resolved_base.source_path, undefined);

                           const method_meta = meta?.members.get(`method::${method_name}`)
                              ?? meta?.members.get(`accessor::${method_name}`);

                           ts_type = method_meta?.return_type ?? 'unknown_method_result';
                        }
                     }

                     break;
                  }

                  default: {
                     ts_type = visitor.z_$resolve_expression_ts_type(decl.init);

                     break;
                  }
               }

               visitor.visitExpression(decl.init);
               wasm_target_type = visitor.ctx.type_stack.pop();

               if (wasm_target_type == null) {
                  visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, (decl.init as swc.MemberExpression).span, `variable '${name}'`, 'initializer does not return a value'));

                  wasm_target_type = Valtype.i32;
               }
            }
         }

         if (wasm_target_type == null) {
            visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, decl.id.span, `variable '${name}'`, 'could not resolve wasm type'));

            wasm_target_type = Valtype.i32;
         }

         const idx = visitor.ctx.local_index_counter++;

         visitor.ctx.emitter.add_local(wasm_target_type);

         const symbol = {
            name,
            wasm_type: wasm_target_type,
            ts_type,
            index: idx,
            is_virtual: false
         };

         visitor.ctx.current_scope.symbols.set(name, symbol);

         if (decl.init) {
            // @ts-expect-error
            if (decl.id.typeAnnotation) {
               visitor.visitExpressionHinted(decl.init, wasm_target_type);

               const init_type = visitor.ctx.type_stack.pop();

               if (
                  init_type != null
                  && init_type !== wasm_target_type
               ) {
                  emit_widening(visitor, init_type, wasm_target_type, decl.init);
               }
            }

            visitor.ctx.emitter.emit_op(Opcodes.local_set, idx);
         }
      }
   }

   return node;
}