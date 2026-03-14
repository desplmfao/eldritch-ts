'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/handlers/member.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import type { Scope, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';
import type { TypeInferencer } from '@self/builder/visitors/optimizations/index_accessor/type_inferencer';

export function handle_member_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.MemberExpression,
   //
   scope: Scope,
   current_class_meta: MetadataClassExtracted | undefined
): InferredType | undefined {
   if (
      expr.object.type === 'ThisExpression'
      && expr.property.type === 'Identifier'
   ) {
      if (current_class_meta) {
         const res = inferencer.resolve_property_type(current_class_meta.class_name, expr.property.value, inferencer.ctx.file_path);

         if (res) {
            return res;
         }
      }
   }

   const parent_type = inferencer.infer_type(expr.object, scope, current_class_meta);

   if (!parent_type) {
      return;
   }

   const ctx = inferencer.ctx;

   try {
      const resolved = ctx.resolver.resolve(parent_type.type, false, undefined, parent_type.source_path ?? ctx.file_path);

      if (expr.property.type === 'Computed') {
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
               const el_res = ctx.resolver.resolve(bin_info.element_type, false, undefined, parent_type.source_path ?? ctx.file_path);

               if (
                  el_res.binary_type_info.is_ptr
                  && !el_res.binary_type_info.has_dynamic_data
                  && el_res.binary_type_info.element_type
               ) {
                  resulting_type = el_res.binary_type_info.element_type;
               }

               const unwrapped_res = ctx.resolver.resolve(resulting_type, false, undefined, parent_type.source_path ?? ctx.file_path);
               const el_meta = ctx.registry.get_class_metadata(unwrapped_res.canonical_string, undefined, parent_type.source_path ?? ctx.file_path);

               is_el_reflectable = el_meta?.is_reflectable === true;
            } catch { }

            return {
               type: resulting_type,
               source_path: parent_type.source_path ?? ctx.file_path,
               //
               is_struct_property: false,
               is_reflectable_struct: is_el_reflectable,
               is_guerrero_wrapped: parent_type.element_is_guerrero_wrapped ?? parent_type.is_guerrero_wrapped ?? false
            };
         }

         return;
      }

      if (expr.property.type === 'Identifier') {
         let bin_info = resolved.binary_type_info;

         if (
            !bin_info.is_ptr
            && bin_info.is_union
            && bin_info.variants
         ) {
            for (const v of bin_info.variants) {
               if (v.binary_info.is_ptr) {
                  bin_info = v.binary_info;

                  break;
               }
            }
         }

         if (
            expr.property.value === 'value'
            && bin_info.is_ptr
            && !bin_info.has_dynamic_data
            && bin_info.element_type
         ) {
            const el_type = bin_info.element_type;

            let is_el_reflectable = false;

            try {
               const el_res = ctx.resolver.resolve(el_type, false, undefined, parent_type.source_path ?? ctx.file_path);
               const el_meta = ctx.registry.get_class_metadata(el_res.canonical_string, undefined, parent_type.source_path ?? ctx.file_path);

               is_el_reflectable = el_meta?.is_reflectable === true;
            } catch { }

            return {
               type: el_type,
               source_path: parent_type.source_path ?? ctx.file_path,
               //
               is_struct_property: false,
               is_reflectable_struct: is_el_reflectable,
               is_guerrero_wrapped: parent_type.element_is_guerrero_wrapped ?? parent_type.is_guerrero_wrapped ?? false
            };
         }

         if (
            resolved.binary_type_info.is_union
            && resolved.binary_type_info.variants
         ) {
            for (const variant of resolved.binary_type_info.variants) {
               try {
                  const variant_resolved = ctx.resolver.resolve(variant.type_string, false, undefined, parent_type.source_path ?? ctx.file_path);

                  const res = inferencer.resolve_property_type(
                     variant_resolved.canonical_string,
                     expr.property.value,
                     variant_resolved.source_path ?? parent_type.source_path ?? ctx.file_path
                  );

                  if (res) {
                     return res;
                  }
               } catch {
               }
            }
         }

         return inferencer.resolve_property_type(
            resolved.canonical_string,
            expr.property.value,
            resolved.source_path ?? ctx.file_path
         );
      }
   } catch {
      return;
   }

   return;
}