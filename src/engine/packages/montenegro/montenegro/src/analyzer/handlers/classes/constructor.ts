'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/constructor.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';
import { WriteContext } from '@eldritch-engine/type-utils/montenegro/context';

import { emit_instance_field_initializers } from '@self/analyzer/handlers/classes/utils';

import { SuperNotCalledError } from '@self/diagnostics/errors/syntax';

export function handle_constructor(
   visitor: IMontenegroVisitor,
   //
   node: swc.Constructor
): swc.Constructor {
   const name = visitor.ctx.active_class_context!;
   const internal_key = `${name}_constructor`;

   visitor.ctx.reset_scope();

   const signature = visitor.ctx.function_registry.get(internal_key);

   if (!signature) {
      return node;
   }

   const prev_member = visitor.ctx.active_member_context;
   const prev_write = visitor.ctx.write_context;
   const prev_derived = visitor.z_$is_derived_class;
   const prev_super_called = visitor.z_$super_called;

   visitor.ctx.active_member_context = 'constructor';
   visitor.ctx.write_context = WriteContext.Constructor;

   visitor.ctx.emitter.start_function(internal_key, signature.type_index, signature.params, signature.return_type, signature.force_inline);

   visitor.ctx.current_scope.symbols.set(
      'this',
      {
         name: 'this',
         wasm_type: Valtype.i32,
         ts_type: name,
         index: 0,
         is_virtual: false
      }
   );

   visitor.ctx.local_index_counter = 1;

   for (let i = 0; i < node.params.length; i++) {
      const param = node.params[i]!;

      let pat: swc.Identifier | undefined;
      let typeAnnotation: swc.TsTypeAnnotation | undefined;

      switch (param.type) {
         case 'Parameter': {
            if (param.pat.type === 'Identifier') {
               pat = param.pat;

               // @ts-expect-error
               typeAnnotation = param.pat.typeAnnotation;
            } else if (
               param.pat.type === 'AssignmentPattern'
               && param.pat.left.type === 'Identifier'
            ) {
               pat = param.pat.left;

               // @ts-expect-error
               typeAnnotation = param.pat.left.typeAnnotation;
            }

            break;
         }

         case 'TsParameterProperty': {
            if (param.param.type === 'Identifier') {
               pat = param.param;
               // @ts-expect-error
               typeAnnotation = param.param.typeAnnotation?.typeAnnotation;
            } else if (
               param.param.type === 'AssignmentPattern'
               && param.param.left.type === 'Identifier'
            ) {
               pat = param.param.left;

               // @ts-expect-error
               typeAnnotation = param.param.left.typeAnnotation?.typeAnnotation;
            }

            break;
         }
      }

      const param_idx = visitor.ctx.local_index_counter++;

      if (pat) {
         const ts_type = visitor.z_$unwrap_type(typeAnnotation?.typeAnnotation, pat.span);

         visitor.ctx.current_scope.symbols.set(
            pat.value,
            {
               name: pat.value,
               wasm_type: signature.params[i + 1]!,
               ts_type: ts_type,
               index: param_idx,
               is_virtual: false
            }
         );
      }
   }

   visitor.ctx.local_index_counter = signature.params.length;

   let is_derived = false;

   const current_class_name = visitor.ctx.active_class_context;

   if (current_class_name) {
      const reverse_entry = visitor.ctx.type_alias_map.get(current_class_name);

      const lookup_path = reverse_entry ? reverse_entry.file_path : visitor.ctx.file_path;
      const lookup_name = reverse_entry ? reverse_entry.original_name : current_class_name;

      const meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, lookup_path);

      is_derived = !!(
         meta?.extends_type_names
         && meta.extends_type_names.length > 0
      );
   }

   visitor.z_$is_derived_class = is_derived;
   visitor.z_$super_called = false;

   switch (is_derived) {
      case false: {
         emit_instance_field_initializers(visitor);
         visitor.z_$initializers_emitted = true;

         break;
      }

      case true: {
         visitor.z_$initializers_emitted = false;

         break;
      }
   }

   if (node.body) {
      visitor.visitBlockStatement(node.body);
   }

   if (
      is_derived
      && !visitor.z_$super_called
   ) {
      visitor.ctx.raise(new SuperNotCalledError(visitor.ctx, node.span));
   }

   if (!visitor.z_$initializers_emitted) {
      emit_instance_field_initializers(visitor);

      visitor.z_$initializers_emitted = true;
   }

   if (visitor.ctx.emitter.current_function) {
      visitor.ctx.optimizer.run_function_optimizations(visitor.ctx.emitter.current_function);
   }

   visitor.ctx.active_member_context = prev_member;
   visitor.ctx.write_context = prev_write;

   visitor.z_$is_derived_class = prev_derived;
   visitor.z_$super_called = prev_super_called;

   return node;
}