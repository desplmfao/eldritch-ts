'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/classes/validation.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';

import type { MetadataClassExtracted, InterfaceMetadata, InterfacePropertyMetadata } from '@eldritch-engine/type-utils/guerrero/index';

import { InterfaceNotImplementedError } from '@self/diagnostics/errors/types';

export function validate_interface_implementation(
   visitor: IMontenegroVisitor,
   //
   node: swc.ClassDeclaration,
   //
   class_metadata: MetadataClassExtracted
): void {
   for (const interface_name of class_metadata.implements_type_names ?? []) {
      const interface_metadata = visitor.ctx.registry.get_interface_metadata(interface_name, undefined, visitor.ctx.file_path);

      if (!interface_metadata) {
         continue;
      }

      const required_props = get_all_interface_properties_recursive(visitor, interface_metadata);

      for (const req of required_props) {
         if (req.is_optional) {
            continue;
         }

         const class_prop = class_metadata.properties.find(p => String(p.property_key) === req.name);
         const class_member = class_metadata.members.get(`property::${req.name}`)
            ?? class_metadata.members.get(`accessor::${req.name}`);

         if (
            !class_prop
            && !class_member
         ) {
            visitor.ctx.raise(
               new InterfaceNotImplementedError(
                  visitor.ctx,
                  node.identifier.span,
                  class_metadata.class_name,
                  interface_name,
                  `missing required property '${req.name}'`,
                  {
                     file: req.file_path,
                     start: req.start_offset,
                     end: req.end_offset,
                     message: 'required here'
                  }
               )
            );

            continue;
         }

         if (interface_metadata.validation === 'strict') {
            const class_type_str = class_prop
               ? class_prop.type
               : (class_member!.type ?? class_member!.return_type!);

            if (!class_type_str) {
               visitor.ctx.raise(new InterfaceNotImplementedError(visitor.ctx, node.identifier.span, class_metadata.class_name, interface_name, `cannot resolve type for property '${req.name}'`));

               continue;
            }

            const res_req = visitor.ctx.resolver.resolve(req.type, false, undefined, interface_metadata.file_path);
            const res_class = visitor.ctx.resolver.resolve(class_type_str, false, undefined, class_metadata.file_path);

            if (res_req.canonical_string !== res_class.canonical_string) {
               let error_span = node.identifier.span;

               if (class_prop) {
                  error_span = {
                     start: class_prop.start_offset + visitor.ctx.ast_start_offset,
                     end: class_prop.end_offset + visitor.ctx.ast_start_offset,
                     ctxt: 0
                  };
               } else if (class_member) {
                  error_span = {
                     start: class_member.start_offset + visitor.ctx.ast_start_offset,
                     end: class_member.end_offset + visitor.ctx.ast_start_offset,
                     ctxt: 0
                  };
               }

               visitor.ctx.raise(
                  new InterfaceNotImplementedError(
                     visitor.ctx,
                     error_span,
                     class_metadata.class_name,
                     interface_name,
                     `type mismatch for property '${req.name}'. interface expects '${res_req.canonical_string}', but class defines '${res_class.canonical_string}'`,
                     {
                        file: req.file_path,
                        start: req.start_offset,
                        end: req.end_offset,
                        message: `type '${req.type}' defined here`
                     }
                  )
               );
            }
         }
      }
   }
}

export function get_all_interface_properties_recursive(
   visitor: IMontenegroVisitor,
   //
   interface_metadata: InterfaceMetadata
): (InterfacePropertyMetadata & { file_path: string; })[] {
   const current_file = interface_metadata.file_path;
   const props = interface_metadata.properties.map(p => ({ ...p, file_path: current_file }));

   if (interface_metadata.extends) {
      for (const parent_name of interface_metadata.extends) {
         const parent_meta = visitor.ctx.registry.get_interface_metadata(parent_name, undefined, interface_metadata.file_path);

         if (parent_meta) {
            props.push(...get_all_interface_properties_recursive(visitor, parent_meta));
         }
      }
   }

   return props;
}