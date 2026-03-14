'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/declaration.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Opcodes } from '@eldritch-engine/type-utils/montenegro/wasm';

import { validate_interface_implementation } from '@self/analyzer/handlers/classes/validation';
import { emit_instance_field_initializers, emit_factory_stub } from '@self/analyzer/handlers/classes/utils';

import { ShadowingViolationError } from '@self/diagnostics/errors/access';
import { InvalidOverrideError } from '@self/diagnostics/errors/resolution';

export function handle_class_declaration(
   visitor: IMontenegroVisitor,
   //
   node: swc.ClassDeclaration
): swc.ClassDeclaration {
   if (
      node.typeParams
      && visitor.ctx.class_templates.has(node.identifier.value)
   ) {
      return node;
   }

   const class_name = node.identifier.value;
   const prev_class = visitor.ctx.active_class_context;
   visitor.ctx.active_class_context = class_name;

   let lookup_name = class_name;
   let context_path = visitor.ctx.file_path;

   if (visitor.ctx.type_alias_map.has(class_name)) {
      const entry = visitor.ctx.type_alias_map.get(class_name)!;

      lookup_name = entry.original_name;
      context_path = entry.file_path;
   }

   const class_meta = visitor.ctx.registry.get_class_metadata(lookup_name, undefined, context_path);

   if (class_meta) {
      for (const [, member] of class_meta.members) {
         if (
            member.is_static
            || member.kind === 'constructor'
         ) {
            continue;
         }

         const member_name = member.name;
         const parent_names = class_meta.extends_type_names ?? [];

         let found_in_parent = false;

         for (const parent of parent_names) {
            const resolved_parent = visitor.ctx.resolver.resolve(parent, false, undefined, context_path);
            const parent_meta = visitor.ctx.registry.get_class_metadata(resolved_parent.canonical_string, resolved_parent.source_path, undefined);

            if (parent_meta?.members.has(`${member.kind}::${member_name}`)) {
               found_in_parent = true;

               break;
            }
         }

         if (
            found_in_parent
            && !member.is_override
         ) {
            visitor.ctx.raise(new ShadowingViolationError(visitor.ctx, node.identifier.span, member_name, class_name));
         }

         if (
            !found_in_parent
            && member.is_override
         ) {
            visitor.ctx.raise(new InvalidOverrideError(visitor.ctx, node.identifier.span, member_name, class_name));
         }
      }

      if (class_meta.implements_type_names) {
         validate_interface_implementation(visitor, node, class_meta);
      }
   }

   let has_explicit_constructor = false;

   for (const member of node.body) {
      switch (member.type) {
         case 'ClassMethod': {
            visitor.visitClassMethod(member);

            break;
         }

         case 'Constructor': {
            has_explicit_constructor = true;

            visitor.visitConstructor(member);

            break;
         }
      }
   }

   const ctor_internal_key = `${class_name}_constructor`;

   if (!has_explicit_constructor) {
      const signature = visitor.ctx.function_registry.get(ctor_internal_key);

      if (signature) {
         visitor.ctx.reset_scope();
         visitor.ctx.emitter.start_function(ctor_internal_key, signature.type_index, signature.params, signature.return_type, signature.force_inline);

         if (
            node.superClass
            && node.superClass.type === 'Identifier'
         ) {
            const mangled_parent_name = node.superClass.value;

            const parent_ctor_name = `${mangled_parent_name}_constructor`;
            const parent_sig = visitor.ctx.function_registry.get(parent_ctor_name);

            if (parent_sig) {
               visitor.ctx.emitter.emit_op(Opcodes.local_get, 0); // this ptr
               visitor.ctx.emitter.emit_op(Opcodes.call, parent_sig.index);
            }
         }

         emit_instance_field_initializers(visitor);

         if (visitor.ctx.emitter.current_function) {
            visitor.ctx.optimizer.run_function_optimizations(visitor.ctx.emitter.current_function);
         }
      }
   }

   if (!node.isAbstract) {
      emit_factory_stub(visitor, class_name, node);
   }

   visitor.ctx.active_class_context = prev_class;

   return node;
}