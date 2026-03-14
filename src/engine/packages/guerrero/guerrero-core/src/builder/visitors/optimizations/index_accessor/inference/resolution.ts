'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/visitors/optimizations/index_accessor/inference/resolution.ts
 */

import { TypeParser, stringify_type_node } from '@self/layout/parser';
import type { RewriterContext, InferredType } from '@self/builder/visitors/optimizations/index_accessor/types';

export function resolve_property_type(
   ctx: RewriterContext,
   //
   class_name: string,
   prop_name: string,
   context_file_path: string,
   visited: Set<string> = new Set()
): InferredType | undefined {
   if (visited.has(class_name)) {
      return;
   }

   visited.add(class_name);

   if (class_name.trimStart().startsWith('{')) {
      try {
         const parsed_node = new TypeParser(class_name).parse();

         if (parsed_node.kind === 'object') {
            const prop = parsed_node.properties.find((p) => p.key === prop_name);

            if (prop?.type) {
               return {
                  type: stringify_type_node(prop.type),
                  source_path: context_file_path,
                  //
                  is_struct_property: true,
                  is_reflectable_struct: false,
                  is_guerrero_wrapped: false
               };
            }
         }
      } catch {
      }
   }

   const meta = ctx.registry.get_class_metadata(class_name, undefined, context_file_path);

   if (meta) {
      const prop = meta.properties
         .find((p) => p.property_key === prop_name);

      if (prop) {
         let is_branded = prop.is_guerrero_wrapped ?? false;

         if (
            !is_branded
            && prop.type
         ) {
            try {
               const resolved = ctx.resolver.resolve(prop.type, false, undefined, meta.file_path);

               is_branded = resolved.is_branded;
            } catch {
            }
         }

         return {
            type: prop.type,
            source_path: meta.file_path,
            //
            is_struct_property: true,
            is_reflectable_struct: meta.is_reflectable,
            is_guerrero_wrapped: is_branded
         };
      }

      const field = meta.members.get(`property::${prop_name}`);

      if (field?.type) {
         let is_branded = false;

         if (field.type) {
            try {
               const resolved = ctx.resolver.resolve(field.type, false, undefined, meta.file_path);

               is_branded = resolved.is_branded;
            } catch {
            }
         }

         return {
            type: field.type,
            source_path: meta.file_path,
            //
            is_struct_property: true,
            is_reflectable_struct: meta.is_reflectable,
            is_guerrero_wrapped: is_branded
         };
      }

      const accessor = meta.members.get(`accessor::${prop_name}`);

      if (accessor?.return_type) {
         let is_branded = accessor.is_return_type_guerrero_wrapped ?? false;

         if (
            !is_branded
            && accessor.return_type
         ) {
            try {
               const resolved = ctx.resolver.resolve(accessor.return_type, false, undefined, accessor.return_type_source_path ?? context_file_path);

               is_branded = resolved.is_branded;
            } catch {
            }
         }

         return {
            type: accessor.return_type,
            source_path: accessor.return_type_source_path,
            //
            is_struct_property: true,
            is_reflectable_struct: meta.is_reflectable,
            is_guerrero_wrapped: is_branded
         };
      }

      if (meta.extends_type_names) {
         for (const parent of meta.extends_type_names) {
            const parent_resolved = ctx.registry.resolve_canonical_identifier(parent, meta.file_path);
            const res = resolve_property_type(ctx, parent_resolved.name, prop_name, parent_resolved.file_path, visited);

            if (res) {
               return res;
            }
         }
      }

      return;
   }

   const iface_meta = ctx.registry.get_interface_metadata(class_name, undefined, context_file_path);

   if (iface_meta) {
      const prop = iface_meta.properties.find(p => String(p.property_key) === prop_name);

      if (prop) {
         let is_branded = false;

         if (prop.type) {
            try {
               const resolved = ctx.resolver.resolve(prop.type, false, undefined, iface_meta.file_path);

               is_branded = resolved.is_branded;
            } catch {
            }
         }

         return {
            type: prop.type,
            source_path: iface_meta.file_path,
            //
            is_struct_property: true,
            is_reflectable_struct: false,
            is_guerrero_wrapped: is_branded
         };
      }

      if (iface_meta.extends) {
         for (const parent of iface_meta.extends) {
            const parent_resolved = ctx.registry.resolve_canonical_identifier(parent, iface_meta.file_path);
            const res = resolve_property_type(ctx, parent_resolved.name, prop_name, parent_resolved.file_path, visited);

            if (res) {
               return res;
            }
         }
      }

      return;
   }

   const alias_meta = ctx.registry.get_type_alias_metadata(class_name, context_file_path);

   if (alias_meta) {
      const res = resolve_property_type(ctx, alias_meta.target_type, prop_name, alias_meta.file_path, visited);

      if (res) {
         return res;
      }
   }

   return;
}

export function resolve_method_return_type(
   ctx: RewriterContext,
   //
   class_name: string,
   method_name: string,
   context_file_path: string,
   visited: Set<string> = new Set()
): InferredType | undefined {
   if (visited.has(class_name)) {
      return;
   }

   visited.add(class_name);

   const meta = ctx.registry.get_class_metadata(class_name, undefined, context_file_path);

   if (!meta) {
      return;
   }

   const method = meta.members.get(`method::${method_name}`);

   if (method?.return_type) {
      let is_branded = method.is_return_type_guerrero_wrapped ?? false;

      if (
         !is_branded
         && method.return_type
      ) {
         try {
            const resolved = ctx.resolver.resolve(method.return_type, false, undefined, method.return_type_source_path ?? context_file_path);

            is_branded = resolved.is_branded;
         } catch {
         }
      }

      return {
         type: method.return_type,
         source_path: method.return_type_source_path,
         //
         is_struct_property: true,
         is_reflectable_struct: meta.is_reflectable,
         is_guerrero_wrapped: is_branded
      };
   }

   if (meta.extends_type_names) {
      for (const parent of meta.extends_type_names) {
         const parent_resolved = ctx.registry.resolve_canonical_identifier(parent, meta.file_path);
         const res = resolve_method_return_type(ctx, parent_resolved.name, method_name, parent_resolved.file_path, visited);

         if (res) {
            return res;
         }
      }
   }

   return;
}

export function resolve_function_return_type(
   ctx: RewriterContext,
   //
   fn_name: string,
   context_file_path: string
): InferredType | undefined {
   const resolved_id = ctx.registry.resolve_canonical_identifier(fn_name, context_file_path);
   const file_functions = ctx.registry.functions.get(resolved_id.file_path);

   const meta = file_functions?.get(resolved_id.name);

   if (!meta) {
      return;
   }

   let is_branded = meta.is_return_type_guerrero_wrapped ?? false;

   if (
      !is_branded
      && meta.return_type
   ) {
      try {
         const resolved = ctx.resolver.resolve(meta.return_type, false, undefined, meta.return_type_source_path ?? context_file_path);

         is_branded = resolved.is_branded;
      } catch {
      }
   }

   return {
      type: meta.return_type,
      source_path: meta.return_type_source_path,
      //
      is_struct_property: false,
      is_reflectable_struct: false,
      is_guerrero_wrapped: is_branded
   };
}

export function resolve_property_type_from_inferred(
   ctx: RewriterContext,
   //
   parent_type: InferredType,
   prop_name: string
): InferredType | undefined {
   try {
      const resolved = ctx.resolver.resolve(
         parent_type.type,
         false,
         undefined,
         parent_type.source_path ?? ctx.file_path
      );

      return resolve_property_type(
         ctx,
         resolved.canonical_string,
         prop_name,
         resolved.source_path ?? ctx.file_path
      );
   } catch {
      return;
   }
}