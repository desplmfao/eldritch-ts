'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/discovery.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { ValueParser } from '@eldritch-engine/guerrero-core/visitors/utils/value_parser';

import { get_function_metadata } from '@self/analyzer/handlers/declarations/declaration/function';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function discover_class_members(
   visitor: IMontenegroVisitor,
   //
   name: string,
   //
   class_decl: swc.ClassDeclaration
): void {
   let lookup_name = name;
   let lookup_path = visitor.ctx.file_path;

   if (
      visitor.ctx.type_alias_map
      && visitor.ctx.type_alias_map.has(name)
   ) {
      const mapping = visitor.ctx.type_alias_map.get(name)!;

      lookup_name = mapping.original_name;
      lookup_path = mapping.file_path;
   }

   const class_meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, lookup_path);

   if (class_meta) {
      if (class_decl.typeParams) {
         visitor.ctx.class_templates.set(name, class_decl);

         return;
      }

      if (class_decl.superClass) {
         const super_expr = class_decl.superClass;

         if (super_expr.type === 'Identifier') {
            let super_name = super_expr.value;

            if (visitor.ctx.type_alias_map.has(super_name)) {
               super_name = visitor.ctx.type_alias_map.get(super_name)!.original_name;
            }

            if (!class_meta.extends_type_names) {
               class_meta.extends_type_names = [];
            }

            if (!class_meta.extends_type_names.includes(super_name)) {
               class_meta.extends_type_names.push(super_name);
            }
         }
      }

      if (class_decl.implements) {
         if (!class_meta.implements_type_names) {
            class_meta.implements_type_names = [];
         }

         for (const imp of class_decl.implements) {
            if (imp.expression.type === 'Identifier') {
               let impl_name = imp.expression.value;

               if (visitor.ctx.type_alias_map.has(impl_name)) {
                  impl_name = visitor.ctx.type_alias_map.get(impl_name)!.original_name;
               }

               if (!class_meta.implements_type_names.includes(impl_name)) {
                  class_meta.implements_type_names.push(impl_name);
               }
            }
         }
      }
   }

   let has_explicit_constructor = false;
   let has_initializable_state = !!(class_decl.superClass);

   for (const member of class_decl.body) {
      let member_name = '';
      let ts_type_node: swc.TsType | undefined;

      let is_static = false;
      let is_readonly = false;

      switch (member.type) {
         case 'Constructor': {
            has_explicit_constructor = true;

            break;
         }

         case 'ClassProperty': {
            is_static = member.isStatic;
            is_readonly = member.readonly;
            ts_type_node = member.typeAnnotation?.typeAnnotation;

            switch (member.key.type) {
               case 'Identifier':
               case 'StringLiteral': {
                  member_name = member.key.value;

                  break;
               }
            }

            break;
         }

         case 'PrivateProperty': {
            is_static = member.isStatic;
            is_readonly = member.readonly;
            member_name = visitor.z_$get_private_name(member.key);
            ts_type_node = member.typeAnnotation?.typeAnnotation;

            break;
         }
      }

      if (
         is_static
         && member_name
      ) {
         const safe_name = member_name.startsWith('#')
            ? member_name.replace('#', '_priv_')
            : member_name;

         const global_name = `${name}_${safe_name}`;

         const ts_type = visitor.z_$unwrap_type(ts_type_node, member.span);
         const wasm_type = visitor.ctx.resolve_wasm_type(ts_type, member) ?? Valtype.i32;

         const literal_init = (member as swc.ClassProperty).value ? ValueParser.extract_simple_literal((member as swc.ClassProperty).value!) : undefined;
         const is_const_init = literal_init != null;

         visitor.ctx.global_registry.set(
            global_name,
            {
               name: global_name,
               wasm_type,
               index: visitor.ctx.global_count++,
               mutable: !is_readonly
                  || !is_const_init
            }
         );

         // ? :
         switch (is_const_init) {
            case true: {
               visitor.ctx.emitter.add_global(wasm_type, !is_readonly, literal_init);

               break;
            }

            case false: {
               visitor.ctx.emitter.add_global(wasm_type, true, 0);

               break;
            }
         }
      } else if (
         !is_static
         && member_name
      ) {
         has_initializable_state = true;
      }

      if (
         member.type === 'ClassMethod'
         || member.type === 'PrivateMethod'
      ) {
         let method_name = '';
         let func_node: swc.Fn | undefined;

         if (member.type === 'ClassMethod') {
            func_node = member.function;

            if (member.key.type === 'Identifier') {
               method_name = member.key.value;
            }
         } else {
            func_node = member.function;
            method_name = visitor.z_$get_private_name(member.key);
         }

         if (
            !method_name
            || !func_node
         ) {
            continue;
         }

         const safe_method_name = method_name.startsWith('#') ? method_name.replace('#', '_priv_') : method_name;

         let internal_key = `${name}_${safe_method_name}`;

         if (member.kind === 'getter') {
            internal_key = `${name}_get_${safe_method_name}`;
         } else if (member.kind === 'setter') {
            internal_key = `${name}_set_${safe_method_name}`;
         }

         try {
            const params = [Valtype.i32];

            for (const p of func_node.params) {
               if (
                  p.pat.type === 'Identifier'
                  // @ts-expect-error
                  && p.pat.typeAnnotation
               ) {
                  // @ts-expect-error
                  const ts_type = visitor.z_$unwrap_type(p.pat.typeAnnotation.typeAnnotation, p.span);

                  params.push(visitor.ctx.resolve_wasm_type(ts_type, member) ?? Valtype.i32);
               } else {
                  params.push(Valtype.i32);
               }
            }

            let return_type: Valtype | undefined;

            if (func_node.returnType) {
               const ts_ret = visitor.z_$unwrap_type(func_node.returnType.typeAnnotation, func_node.returnType.span);

               return_type = visitor.ctx.resolve_wasm_type(ts_ret, member);
            } else if (
               member.kind === 'getter'
               && class_meta
            ) {
               const mem_meta = class_meta.members.get(`accessor::${method_name}`);

               if (mem_meta?.return_type) {
                  return_type = visitor.ctx.resolve_wasm_type(mem_meta.return_type, member);
               }
            }

            const sig = visitor.ctx.register_local(internal_key, params, return_type);
            const member_meta = get_function_metadata(visitor, member);

            sig.force_inline = member_meta.force_inline;

            if (!visitor.ctx.is_discovery_pass) {
               sig.index = visitor.ctx.import_count + visitor.ctx.emitter.functions.length + visitor.ctx.pending_specializations.length;
            }
         } catch (e) {
            visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, member.span, `${name}.${method_name}`, e instanceof Error ? e.message : String(e)));
         }
      } else if (member.type === 'Constructor') {
         const internal_key = `${name}_constructor`;

         try {
            const params = [Valtype.i32];

            for (const p of member.params) {
               let pat: swc.Pattern | undefined;
               let typeAnnotation: swc.TsTypeAnnotation | undefined;

               if (p.type === 'Parameter') {
                  pat = p.pat;
               } else if (p.type === 'TsParameterProperty') {
                  pat = p.param;
               }

               if (pat) {
                  if (pat.type === 'Identifier') {
                     // @ts-expect-error
                     typeAnnotation = pat.typeAnnotation;
                  } else if (
                     pat.type === 'AssignmentPattern'
                     && pat.left.type === 'Identifier'
                  ) {
                     // @ts-expect-error
                     typeAnnotation = pat.left.typeAnnotation;
                  }

                  if (typeAnnotation?.typeAnnotation) {
                     const ts_type = visitor.z_$unwrap_type(typeAnnotation.typeAnnotation, typeAnnotation.span);

                     params.push(visitor.ctx.resolve_wasm_type(ts_type, member) ?? Valtype.i32);
                  } else {
                     params.push(Valtype.i32);
                  }
               } else {
                  params.push(Valtype.i32);
               }
            }

            const sig = visitor.ctx.register_local(internal_key, params, undefined);
            const member_meta = get_function_metadata(visitor, member);

            sig.force_inline = member_meta.force_inline;

            if (!visitor.ctx.is_discovery_pass) {
               sig.index = visitor.ctx.import_count + visitor.ctx.emitter.functions.length + visitor.ctx.pending_specializations.length;
            }
         } catch (e) {
            visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, member.span, `constructor for '${name}'`, e instanceof Error ? e.message : String(e)));
         }
      }
   }

   if (
      !has_explicit_constructor
      && has_initializable_state
   ) {
      const sig = visitor.ctx.register_local(`${name}_constructor`, [Valtype.i32], undefined);

      if (!visitor.ctx.is_discovery_pass) {
         sig.index = visitor.ctx.import_count + visitor.ctx.emitter.functions.length + visitor.ctx.pending_specializations.length;
      }
   }

   if (!class_decl.isAbstract) {
      let factory_params: Valtype[] = [];

      const factory_internal_key = `${name}_factory`;
      const ctor_member = class_decl.body.find(m => m.type === 'Constructor');

      if (ctor_member) {
         for (const p of ctor_member.params) {
            let type_ann: swc.TsType | undefined;

            if (p.type === 'Parameter') {
               if (p.pat.type === 'Identifier') {
                  // @ts-expect-error
                  type_ann = p.pat.typeAnnotation?.typeAnnotation;
               } else if (
                  p.pat.type === 'AssignmentPattern'
                  && p.pat.left.type === 'Identifier'
               ) {
                  // @ts-expect-error
                  type_ann = p.pat.left.typeAnnotation?.typeAnnotation;
               }
            } else if (p.type === 'TsParameterProperty') {
               if (p.param.type === 'Identifier') {
                  type_ann = p.param.typeAnnotation?.typeAnnotation;
               } else if (
                  p.param.type === 'AssignmentPattern'
                  && p.param.left.type === 'Identifier'
               ) {
                  // @ts-expect-error
                  type_ann = p.param.left.typeAnnotation?.typeAnnotation;
               }
            }

            const ts_type = visitor.z_$unwrap_type(type_ann, p.span);

            factory_params.push(visitor.ctx.resolve_wasm_type(ts_type, class_decl) ?? Valtype.i32);
         }
      }

      const sig = visitor.ctx.register_local(factory_internal_key, factory_params, Valtype.i32);

      if (!visitor.ctx.is_discovery_pass) {
         sig.index = visitor.ctx.import_count + visitor.ctx.emitter.functions.length + visitor.ctx.pending_specializations.length;
      }
   }
}