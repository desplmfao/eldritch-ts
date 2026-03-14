'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/handlers/call.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

import type { Scope, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';
import type { TypeInferencer } from '@self/builder/visitors/optimizations/index_accessor/type_inferencer';
import { resolve_method_return_type, resolve_function_return_type } from '@self/builder/visitors/optimizations/index_accessor/inference/resolution';

export function handle_call_expression(
   inferencer: TypeInferencer,
   //
   expr: swc.CallExpression,
   //
   scope: Scope,
   current_class_meta: MetadataClassExtracted | undefined
): InferredType | undefined {
   const ctx = inferencer.ctx;

   switch (expr.callee.type) {
      case 'MemberExpression': {
         const obj_type = inferencer.infer_type(expr.callee.object, scope, current_class_meta);

         if (!obj_type) {
            return;
         }

         switch (expr.callee.property.type) {
            case 'Identifier': {
               try {
                  const resolved = ctx.resolver.resolve(
                     obj_type.type,
                     false,
                     undefined,
                     obj_type.source_path ?? ctx.file_path
                  );

                  const method_name = expr.callee.property.value;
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

                  if (
                     bin_info
                     && bin_info.element_type
                  ) {
                     switch (true) {
                        case ['get', 'set', 'emplace', 'pop', 'shift', 'find'].includes(method_name): {
                           let is_el_reflectable = false;
                           let resulting_type = bin_info.element_type;

                           try {
                              const el_res = ctx.resolver.resolve(bin_info.element_type, false, undefined, obj_type.source_path ?? ctx.file_path);

                              if (
                                 el_res.binary_type_info.is_ptr
                                 && !el_res.binary_type_info.has_dynamic_data
                                 && el_res.binary_type_info.element_type
                              ) {
                                 resulting_type = el_res.binary_type_info.element_type;
                              }

                              const unwrapped_res = ctx.resolver.resolve(resulting_type, false, undefined, obj_type.source_path ?? ctx.file_path);
                              const el_meta = ctx.registry.get_class_metadata(unwrapped_res.canonical_string, undefined, obj_type.source_path ?? ctx.file_path);

                              is_el_reflectable = el_meta?.is_reflectable === true;
                           } catch { }

                           return {
                              type: resulting_type,
                              source_path: obj_type.source_path ?? ctx.file_path,
                              //
                              is_struct_property: false,
                              is_reflectable_struct: is_el_reflectable,
                              is_guerrero_wrapped: obj_type.element_is_guerrero_wrapped ?? obj_type.is_guerrero_wrapped ?? false
                           };
                        }

                        case ['values', 'keys', 'entries'].includes(method_name): {
                           let is_el_reflectable = false;
                           let resulting_type = bin_info.element_type;

                           switch (method_name) {
                              case 'keys': {
                                 resulting_type = bin_info.key_type ?? bin_info.element_type;

                                 break;
                              }

                              case 'entries': {
                                 resulting_type = `[${bin_info.key_type ?? 'number'}, ${bin_info.element_type}]`;

                                 break;
                              }
                           }

                           try {
                              const el_res = ctx.resolver.resolve(resulting_type, false, undefined, obj_type.source_path ?? ctx.file_path);

                              if (
                                 el_res.binary_type_info.is_ptr
                                 && !el_res.binary_type_info.has_dynamic_data
                                 && el_res.binary_type_info.element_type
                              ) {
                                 resulting_type = el_res.binary_type_info.element_type;
                              }

                              const unwrapped_res = ctx.resolver.resolve(resulting_type, false, undefined, obj_type.source_path ?? ctx.file_path);
                              const el_meta = ctx.registry.get_class_metadata(unwrapped_res.canonical_string, undefined, obj_type.source_path ?? ctx.file_path);

                              is_el_reflectable = el_meta?.is_reflectable === true;
                           } catch { }

                           return {
                              type: `${resulting_type}[]`,
                              source_path: obj_type.source_path ?? ctx.file_path,
                              //
                              is_struct_property: false,
                              is_reflectable_struct: is_el_reflectable,
                              is_guerrero_wrapped: obj_type.element_is_guerrero_wrapped ?? obj_type.is_guerrero_wrapped ?? false,
                              element_is_guerrero_wrapped: obj_type.element_is_guerrero_wrapped ?? obj_type.is_guerrero_wrapped ?? false
                           };
                        }
                     }
                  }

                  if (
                     resolved.binary_type_info.is_union
                     && resolved.binary_type_info.variants
                  ) {
                     for (const variant of resolved.binary_type_info.variants) {
                        try {
                           const variant_resolved = ctx.resolver.resolve(variant.type_string, false, undefined, obj_type.source_path ?? ctx.file_path);
                           const res = resolve_method_return_type(ctx, variant_resolved.canonical_string, method_name, variant_resolved.source_path ?? obj_type.source_path ?? ctx.file_path);

                           if (res) {
                              return res;
                           }
                        } catch {
                        }
                     }
                  }

                  // FIXME: this is horrible - rewrite the accessor rewriter to support generics through arguments,
                  // would have to have the return type be InstanceType of the ctor if its ctor passthrough,
                  // and if its the instance its just the passthrough type of instance.
                  // maybe we could support stuff using like g_arg0 or whatever for type inference too?
                  // unless its just entirely possible to have generics with defaults and shit, then that would probably be useless
                  if (method_name === 'create') {
                     const arg0 = expr.arguments[0];

                     if (
                        arg0
                        && arg0.expression.type === 'Identifier'
                     ) {
                        const class_name = arg0.expression.value;
                        const meta = ctx.registry.get_class_metadata(class_name, undefined, ctx.file_path);

                        if (meta) {
                           return {
                              type: class_name,
                              source_path: meta.file_path,
                              //
                              is_struct_property: false,
                              is_reflectable_struct: meta.is_reflectable,
                              is_guerrero_wrapped: true
                           };
                        }

                        try {
                           const resolved_class = ctx.resolver.resolve(class_name, false, undefined, ctx.file_path);

                           return {
                              type: resolved_class.canonical_string,
                              source_path: resolved_class.source_path ?? ctx.file_path,
                              //
                              is_struct_property: false,
                              is_reflectable_struct: false,
                              is_guerrero_wrapped: resolved_class.is_branded
                           };
                        } catch {
                        }
                     }
                  }

                  return resolve_method_return_type(ctx, resolved.canonical_string, method_name, resolved.source_path ?? ctx.file_path);
               } catch {
                  return;
               }
            }
         }

         break;
      }

      case 'Identifier': {
         let current_scope: Scope | undefined = scope;

         while (current_scope) {
            if (current_scope.variables.has(expr.callee.value)) {
               return current_scope.variables.get(expr.callee.value);
            }

            current_scope = current_scope.parent;
         }

         return resolve_function_return_type(ctx, expr.callee.value, ctx.file_path);
      }
   }

   return;
}