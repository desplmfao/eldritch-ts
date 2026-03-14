'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/handlers/loop.ts
 */

import type * as swc from '@swc/core/index';

import type { IndexAccessorRewriter } from '@self/builder/visitors/optimizations/index_accessor_rewriter';

export function handle_for_of_statement_head(
   visitor: IndexAccessorRewriter,
   //
   n: swc.ForOfStatement
): void {
   const right_type = visitor.inferencer.infer_type(n.right, visitor.current_scope, visitor.current_class_meta);

   if (right_type) {
      try {
         const resolved = visitor.ctx.resolver.resolve(right_type.type, false, undefined, right_type.source_path ?? visitor.ctx.file_path);

         let bin_info = resolved.binary_type_info;

         if (
            !bin_info.element_type
            && bin_info.is_union
            && bin_info.variants
         ) {
            for (const v of bin_info.variants) {
               if (v.binary_info.element_type) {
                  bin_info = v.binary_info;

                  break;
               }
            }
         }

         if (bin_info.element_type) {
            let is_el_reflectable = false;
            let resulting_type = bin_info.element_type;

            try {
               const el_res = visitor.ctx.resolver.resolve(bin_info.element_type, false, undefined, right_type.source_path ?? visitor.ctx.file_path);

               if (
                  el_res.binary_type_info.is_ptr
                  && !el_res.binary_type_info.has_dynamic_data
                  && el_res.binary_type_info.element_type
               ) {
                  resulting_type = el_res.binary_type_info.element_type;
               }

               const unwrapped_res = visitor.ctx.resolver.resolve(resulting_type, false, undefined, right_type.source_path ?? visitor.ctx.file_path);
               const el_meta = visitor.ctx.registry.get_class_metadata(unwrapped_res.canonical_string, undefined, right_type.source_path ?? visitor.ctx.file_path);

               is_el_reflectable = el_meta?.is_reflectable === true;
            } catch {
            }

            const inferred_el = {
               type: resulting_type,
               source_path: right_type.source_path ?? visitor.ctx.file_path,
               //
               is_struct_property: false,
               is_reflectable_struct: is_el_reflectable,
               is_guerrero_wrapped: right_type.element_is_guerrero_wrapped ?? right_type.is_guerrero_wrapped ?? visitor.inferencer.contains_guerrero_marker(resulting_type, right_type.source_path ?? visitor.ctx.file_path)
            };

            if (n.left.type === 'VariableDeclaration') {
               for (const decl of n.left.declarations) {
                  if (decl.id.type === 'Identifier') {
                     visitor.current_scope.variables.set(decl.id.value, inferred_el);
                  }
               }
            }
         }
      } catch {
      }
   }
}