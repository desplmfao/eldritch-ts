'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/module.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { ValueParser } from '@eldritch-engine/guerrero-core/visitors/utils/value_parser';

import { CallDiscoveryVisitor } from '@self/analyzer/visitors/call_discovery';
import { discover_class_members } from '@self/analyzer/handlers/classes/discovery';

import { try_handle_aot_file_marker, get_callee_name } from '@self/analyzer/utilities';
import { IllegalTopLevelStatementError } from '@self/diagnostics/errors/syntax';
import { MontenegroCompilerError } from '@eldritch-engine/type-utils/montenegro/errors';

export function handle_module(
   visitor: IMontenegroVisitor,
   //
   module: swc.Module
): swc.Module {
   visitor.ctx.is_discovery_pass = true;

   for (const item of module.body) {
      if (try_handle_aot_file_marker(visitor.ctx, item)) {
         continue;
      }

      const is_builtin_file = visitor.ctx.builtin_file_paths.has(visitor.ctx.file_path);

      if (item.type === 'VariableDeclaration') {
         for (const decl of item.declarations) {
            if (decl.id.type === 'Identifier') {
               const name = decl.id.value;

               // @ts-expect-error
               const ts_type = visitor.z_$unwrap_type(decl.id.typeAnnotation?.typeAnnotation, decl.id.span);
               const wasm_type = visitor.ctx.resolve_wasm_type(ts_type, decl.id) ?? Valtype.i32;

               const literal_init = decl.init ? ValueParser.extract_simple_literal(decl.init) : undefined;
               const is_const_init = literal_init != null;

               visitor.ctx.global_registry.set(
                  name,
                  {
                     name,
                     wasm_type,
                     index: visitor.ctx.global_count++,
                     mutable: item.kind !== 'const'
                        || !is_const_init
                  }
               );

               switch (is_const_init) {
                  case true: {
                     visitor.ctx.emitter.add_global(wasm_type, item.kind !== 'const', literal_init);

                     break;
                  }

                  case false: {
                     visitor.ctx.emitter.add_global(wasm_type, true, 0);

                     break;
                  }
               }
            }
         }
      }

      if (
         item.type === 'ClassDeclaration'
         || item.type === 'TsInterfaceDeclaration'
         || (
            item.type === 'ExportDeclaration'
            && (
               item.declaration.type === 'ClassDeclaration'
               || item.declaration.type === 'TsInterfaceDeclaration'
            )
         )
      ) {
         const decl = item.type === 'ExportDeclaration'
            ? item.declaration
            : item;

         const is_class = decl.type === 'ClassDeclaration';

         const name = is_class
            ? decl.identifier.value
            // @ts-expect-error
            : decl.id.value;

         let lookup_name = name;

         if (
            visitor.ctx.type_alias_map
            && visitor.ctx.type_alias_map.has(name)
         ) {
            const mapping = visitor.ctx.type_alias_map.get(name)!;

            lookup_name = mapping.original_name;
         }

         if (is_builtin_file) {
            if (visitor.ctx.builtin_map.has(lookup_name)) {
               throw new MontenegroCompilerError(`duplicate builtin definition detected for '${lookup_name}'`, visitor.ctx.file_path);
            }

            visitor.ctx.builtin_map.set(lookup_name, name);
         }

         if (is_class) {
            discover_class_members(visitor, name, decl as swc.ClassDeclaration);
         }
      }

      // @ts-expect-error
      const fn = visitor.z_$extract_function(item);

      if (fn) {
         if (is_builtin_file) {
            const original_name = fn.identifier.value;

            if (visitor.ctx.builtin_map.has(original_name)) {
               throw new MontenegroCompilerError(`duplicate builtin definition detected for '${original_name}'`, visitor.ctx.file_path);
            }

            const mangled_name = fn.identifier.value;

            visitor.ctx.builtin_map.set(original_name, mangled_name);
         }

         visitor.visitFunctionDeclaration(fn);
      }
   }

   const call_discovery = new CallDiscoveryVisitor(visitor);
   call_discovery.visitModule(module);

   visitor.ctx.finalize_indices();
   visitor.ctx.is_discovery_pass = false;

   // Pass 2: Emission
   for (const item of module.body) {
      if (try_handle_aot_file_marker(visitor.ctx, item)) {
         continue;
      }

      if (item.type === 'VariableDeclaration') {
         for (const decl of item.declarations) {
            if (
               decl.id.type === 'Identifier'
               && decl.init
            ) {
               const is_const_init = ValueParser.extract_simple_literal(decl.init) != null;

               switch (is_const_init) {
                  case false: {
                     const sym = visitor.ctx.global_registry.get(decl.id.value)!;

                     // @ts-expect-error - visitor method
                     visitor.z_$start_init_block();
                     visitor.visitExpressionHinted(decl.init, sym.wasm_type);
                     visitor.ctx.type_stack.pop();
                     visitor.ctx.emitter.emit_op(Opcodes.global_set, sym.index);

                     break;
                  }
               }
            }
         }
      }

      if (
         item.type === 'ClassDeclaration'
         || (
            item.type === 'ExportDeclaration'
            && item.declaration.type === 'ClassDeclaration'
         )
      ) {
         const decl = (item.type === 'ExportDeclaration' ? item.declaration : item) as swc.ClassDeclaration;
         const class_name = decl.identifier.value;

         for (const member of decl.body) {
            if (
               (
                  member.type === 'ClassProperty'
                  || member.type === 'PrivateProperty'
               )
               && member.isStatic
               && member.value
            ) {
               const is_const_init = ValueParser.extract_simple_literal(member.value) != null;

               switch (is_const_init) {
                  case false: {
                     let prop_name = '';

                     if (
                        member.type === 'ClassProperty'
                        && member.key.type === 'Identifier'
                     ) {
                        prop_name = member.key.value;
                     } else if (member.type === 'PrivateProperty') {
                        prop_name = visitor.z_$get_private_name(member.key);
                     }

                     if (!prop_name) {
                        continue;
                     }

                     const safe_name = prop_name.startsWith('#') ? prop_name.replace('#', '_priv_') : prop_name;
                     const sym = visitor.ctx.global_registry.get(`${class_name}_${safe_name}`)!;

                     // @ts-expect-error
                     visitor.z_$start_init_block();
                     visitor.visitExpressionHinted(member.value, sym.wasm_type);
                     visitor.ctx.type_stack.pop();
                     visitor.ctx.emitter.emit_op(Opcodes.global_set, sym.index);

                     break;
                  }
               }
            }
         }
      }

      switch (item.type) {
         case 'ClassDeclaration': {
            visitor.visitClassDeclaration(item);

            break;
         }

         case 'FunctionDeclaration': {
            visitor.visitFunctionDeclaration(item);

            break;
         }

         case 'ExportDeclaration': {
            if (item.declaration.type === 'FunctionDeclaration') {
               visitor.visitFunctionDeclaration(item.declaration);
            } else if (item.declaration.type === 'ClassDeclaration') {
               visitor.visitClassDeclaration(item.declaration);
            }

            break;
         }

         case 'TsEnumDeclaration':
         case 'ImportDeclaration':
         case 'ExportNamedDeclaration':
         case 'ExportDefaultDeclaration':
         case 'TsTypeAliasDeclaration':
         case 'TsInterfaceDeclaration':
         case 'VariableDeclaration': {
            break;
         }

         case 'EmptyStatement': {
            break;
         }

         case 'ExpressionStatement': {
            if (item.expression.type === 'StringLiteral') {
               break;
            }

            const callee = get_callee_name(item.expression);

            if (callee === 'main') {
               break;
            }

            continue;
         }

         default: {
            visitor.ctx.raise(new IllegalTopLevelStatementError(visitor.ctx, item.span, item.type));

            break;
         }
      }
   }

   if (visitor.ctx.emitter.current_function?.name === visitor.ctx.init_function_name) {
      visitor.ctx.emitter.emit_op(Opcodes.end);
   }

   const original_file_path = visitor.ctx.file_path;

   while (
      visitor.ctx.pending_specializations.length > 0
      || visitor.ctx.pending_class_specializations.length > 0
   ) {
      while (visitor.ctx.pending_class_specializations.length > 0) {
         const task = visitor.ctx.pending_class_specializations.shift()!;

         visitor.ctx.file_path = task.file_path;
         visitor.visitClassDeclaration(task.node);
      }

      if (visitor.ctx.pending_specializations.length > 0) {
         const task = visitor.ctx.pending_specializations.shift()!;

         visitor.ctx.file_path = task.file_path;
         visitor.visitFunctionDeclaration(task.node);
      }
   }

   visitor.ctx.file_path = original_file_path;

   return module;
}