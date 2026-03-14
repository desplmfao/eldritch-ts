'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/method.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';
import { WriteContext } from '@eldritch-engine/type-utils/montenegro/context';

import { normalize_path } from '@eldritch-engine/utils/misc';

export function handle_class_method(
   visitor: IMontenegroVisitor,
   //
   method: swc.ClassMethod
): swc.ClassMethod {
   if (method.key.type !== 'Identifier') {
      return method;
   }

   const method_name = method.key.value;
   const safe_method_name = method_name.startsWith('#') ? method_name.replace('#', '_priv_') : method_name;

   let internal_key = `${visitor.ctx.active_class_context}_${safe_method_name}`;

   switch (method.kind) {
      case 'getter': {
         internal_key = `${visitor.ctx.active_class_context}_get_${safe_method_name}`;

         break;
      }

      case 'setter': {
         internal_key = `${visitor.ctx.active_class_context}_set_${safe_method_name}`;

         break;
      }
   }

   visitor.ctx.reset_scope();

   const prev_member = visitor.ctx.active_member_context;
   const prev_write = visitor.ctx.write_context;

   visitor.ctx.active_member_context = method_name;
   visitor.ctx.write_context = WriteContext.Default;

   const signature = visitor.ctx.function_registry.get(internal_key);

   if (!signature) {
      return method;
   }

   visitor.ctx.emitter.start_function(internal_key, signature.type_index, signature.params, signature.return_type, signature.force_inline);

   if (method.function.decorators) {
      for (const dec of method.function.decorators) {
         let dec_name: string | undefined;

         switch (dec.expression.type) {
            case 'CallExpression': {
               if (dec.expression.callee.type === 'Identifier') {
                  dec_name = dec.expression.callee.value;
               }

               break;
            }

            case 'Identifier': {
               dec_name = dec.expression.value;

               break;
            }
         }

         if (!dec_name) {
            continue;
         }

         const import_map = visitor.ctx.registry.import_maps.get(normalize_path(visitor.ctx.file_path));
         const import_info = import_map?.get(dec_name);

         let is_valid_wasm_export = false;

         if (import_info) {
            const original_name = import_info.named_imports.find((n) => n.local_name === dec_name)?.original_name ?? dec_name;

            if (
               import_info.source_path.includes('type-utils')
               && original_name === 'WasmExport'
            ) {
               is_valid_wasm_export = true;
            }
         } else {
            if (dec_name === 'WasmExport') {
               is_valid_wasm_export = true;
            }
         }

         if (is_valid_wasm_export) {
            let export_name = internal_key;

            if (
               dec.expression.type === 'CallExpression'
               && dec.expression.arguments.length > 0
               && dec.expression.arguments[0]?.expression.type === 'StringLiteral'
            ) {
               export_name = dec.expression.arguments[0].expression.value;
            }

            visitor.ctx.emitter.add_export(export_name, 'func', signature.index);
         }
      }
   }

   visitor.ctx.current_scope.symbols.set(
      'this',
      {
         name: 'this',
         wasm_type: Valtype.i32,
         ts_type: visitor.ctx.active_class_context!,
         index: 0,
         is_virtual: false
      }
   );

   visitor.ctx.local_index_counter = 1;

   for (let i = 0; i < method.function.params.length; i++) {
      const p = method.function.params[i]!;

      let pat: swc.Identifier | undefined;
      let typeAnnotation: swc.TsTypeAnnotation | undefined;

      if (p.pat.type === 'Identifier') {
         pat = p.pat;

         // @ts-expect-error
         typeAnnotation = p.pat.typeAnnotation;
      } else if (
         p.pat.type === 'AssignmentPattern'
         && p.pat.left.type === 'Identifier'
      ) {
         pat = p.pat.left;

         // @ts-expect-error
         typeAnnotation = p.pat.left.typeAnnotation;
      }

      if (!pat) {
         continue;
      }

      const ts_type = visitor.z_$unwrap_type(typeAnnotation?.typeAnnotation, pat.span);

      visitor.ctx.current_scope.symbols.set(
         pat.value,
         {
            name: pat.value,
            wasm_type: signature.params[i + 1]!,
            ts_type: ts_type,
            index: visitor.ctx.local_index_counter++,
            is_virtual: false
         }
      );
   }

   visitor.ctx.local_index_counter = signature.params.length;

   if (method.function.body) {
      visitor.visitBlockStatement(method.function.body);
   }

   if (visitor.ctx.emitter.current_function) {
      visitor.ctx.optimizer.run_function_optimizations(visitor.ctx.emitter.current_function);
   }

   visitor.ctx.active_member_context = prev_member;
   visitor.ctx.write_context = prev_write;

   return method;
}