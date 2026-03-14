'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/instanceof.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype, Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { ENV } from '@eldritch-engine/utils/env';

import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function check_inheritance(
   visitor: IMontenegroVisitor,
   //
   child_name: string,
   parent_name: string,
   //
   start_file_path: string
): boolean {
   if (child_name === parent_name) {
      return true;
   }

   let meta = visitor.ctx.registry.get_class_metadata(child_name, undefined, start_file_path);

   if (!meta) {
      const canonical = visitor.ctx.registry.resolve_canonical_identifier(child_name, start_file_path);

      if (
         canonical
         && canonical.file_path
         && canonical.file_path !== start_file_path
      ) {
         meta = visitor.ctx.registry.get_class_metadata(canonical.name, canonical.file_path);
      }
   }

   if (!meta) {
      return false;
   }

   if (!meta.extends_type_names) {
      return false;
   }

   for (const parent_ref of meta.extends_type_names) {
      const resolved_parent = visitor.ctx.resolver.resolve(parent_ref, false, undefined, meta.file_path);

      if (check_inheritance(visitor, resolved_parent.canonical_string, parent_name, resolved_parent.source_path ?? meta.file_path)) {
         return true;
      }
   }

   return false;
}

export function handle_instanceof_expression(
   visitor: IMontenegroVisitor,
   //
   node: swc.BinaryExpression
): void {
   if (node.right.type !== 'Identifier') {
      visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, (node.right as swc.MemberExpression).span, 'dynamic right hand side in instanceof'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const rhs_name = node.right.value;
   let target_class_name = rhs_name;
   let target_context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(rhs_name)) {
      const entry = visitor.ctx.type_alias_map.get(rhs_name)!;

      target_class_name = entry.original_name;
      target_context_path = entry.file_path;
   }

   const rhs_meta = visitor.ctx.registry.get_class_metadata(target_class_name, undefined, target_context_path);

   if (!rhs_meta) {
      visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, node.right.span, rhs_name, 'not a known class'));
      visitor.ctx.type_stack.push(Valtype.i32);

      return;
   }

   const lhs_ts_type = visitor.z_$resolve_expression_ts_type(node.left);

   let source_class_name = lhs_ts_type;
   let source_context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(lhs_ts_type)) {
      const entry = visitor.ctx.type_alias_map.get(lhs_ts_type)!;

      source_class_name = entry.original_name;
      source_context_path = entry.file_path;
   }

   const is_match = check_inheritance(visitor, source_class_name, target_class_name, source_context_path);

   if (ENV.VERBOSE_BUILDTIME) {
      console.log(`${source_class_name} (in ${source_context_path}) instanceof ${target_class_name} -> ${is_match}`);
   }

   visitor.visitExpression(node.left);

   const lhs_type = visitor.ctx.type_stack.pop();

   if (is_match) {
      if (lhs_type === Valtype.i32) {
         visitor.ctx.emitter.emit_const(0, Valtype.i32);
         visitor.ctx.emitter.emit_op(Opcodes.i32_ne);
      } else if (
         lhs_type === Valtype.externref
         || lhs_type === Valtype.anyref
         || lhs_type === Valtype.eqref
      ) {
         visitor.ctx.emitter.emit_op(Opcodes.ref_is_null);
         visitor.ctx.emitter.emit_op(Opcodes.i32_eqz); // is_not_null
      } else {
         visitor.ctx.emitter.emit_op(Opcodes.drop);
         visitor.ctx.emitter.emit_const(1, Valtype.i32);
      }
   } else {
      visitor.ctx.emitter.emit_op(Opcodes.drop);
      visitor.ctx.emitter.emit_const(0, Valtype.i32);
   }

   visitor.ctx.type_stack.push(Valtype.i32);
}