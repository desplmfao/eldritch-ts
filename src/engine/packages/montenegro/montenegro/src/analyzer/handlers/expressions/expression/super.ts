'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/expressions/expression/super.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { normalize_path } from '@eldritch-engine/utils/misc';

import { emit_arguments } from '@self/analyzer/handlers/expressions/expression/call';

import { DuplicateSuperCallError, InvalidSuperCallError } from '@self/diagnostics/errors/syntax';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';

export function handle_super_call(
   visitor: IMontenegroVisitor,
   //
   node: swc.CallExpression
): void {
   if (visitor.ctx.active_member_context !== 'constructor') {
      visitor.ctx.raise(new InvalidSuperCallError(visitor.ctx, node.span, 'only valid inside a class constructor'));

      return;
   }

   if (!visitor.z_$is_derived_class) {
      visitor.ctx.raise(new InvalidSuperCallError(visitor.ctx, node.span, 'only valid in derived classes'));

      return;
   }

   if (visitor.z_$super_called) {
      visitor.ctx.raise(new DuplicateSuperCallError(visitor.ctx, node.span));

      return;
   }

   const class_name = visitor.ctx.active_class_context!;

   let lookup_name = class_name;
   let context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(class_name)) {
      const entry = visitor.ctx.type_alias_map.get(class_name)!;

      lookup_name = entry.original_name;
      context_path = entry.file_path;
   }

   const meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, context_path);

   if (
      !meta
      || !meta.extends_type_names
      || meta.extends_type_names.length === 0
   ) {
      visitor.ctx.raise(new ResolutionFailedError(visitor.ctx, node.span, 'parent class', `for class '${class_name}'`));

      return;
   }

   const parent_class_name = meta.extends_type_names[0]!;
   const res_parent = visitor.ctx.registry.resolve_canonical_identifier(parent_class_name, context_path);
   const norm_parent_path = normalize_path(res_parent.file_path);

   const mangled_parent_name = visitor.ctx.reverse_type_alias_map.get(`${norm_parent_path}::${res_parent.name}`);

   const search_name = mangled_parent_name ?? parent_class_name;
   const sig = visitor.ctx.function_registry.get(`${search_name}_constructor`);

   if (!sig) {
      visitor.z_$super_called = true;
      visitor.z_$emit_instance_field_initializers();
      visitor.z_$initializers_emitted = true;

      return;
   }

   visitor.ctx.emitter.emit_op(Opcodes.local_get, 0);
   visitor.ctx.type_stack.push(Valtype.i32);

   const param_types = sig.params.slice(1);
   emit_arguments(visitor, node.arguments, param_types);

   visitor.ctx.emitter.emit_op(Opcodes.call, sig.index);
   visitor.ctx.type_stack.pop();

   for (let i = 0; i < node.arguments.length; i++) {
      visitor.ctx.type_stack.pop();
   }

   visitor.z_$super_called = true;
   visitor.z_$emit_instance_field_initializers();
   visitor.z_$initializers_emitted = true;
}