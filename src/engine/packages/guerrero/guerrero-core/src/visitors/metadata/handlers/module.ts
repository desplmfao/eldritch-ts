'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/module.ts
 */

import type * as swc from '@swc/core/index';

import { ValueParser, type ValueParserContext } from '@self/visitors/utils/value_parser';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

import { handle_class_declaration } from '@self/visitors/metadata/handlers/class';
import { handle_enum_declaration } from '@self/visitors/metadata/handlers/enum';
import { handle_type_alias_declaration } from '@self/visitors/metadata/handlers/type_alias';
import { handle_interface_declaration } from '@self/visitors/metadata/handlers/interface';
import { handle_function_declaration } from '@self/visitors/metadata/handlers/function';
import { capture_constant_docs } from '@self/visitors/metadata/handlers/constants';

export function handle_module(
   visitor: ReflectMetadataVisitor,
   //
   module: swc.Module
): swc.Module {
   visitor.current_class_metadata = undefined;
   visitor.file_span_start = module.span.start;
   visitor.local_constants.clear();
   visitor.collected_requests = [];
   visitor.collected_functions = [];
   visitor.collected_interfaces = [];
   visitor.collected_type_aliases = [];
   visitor.collected_constants = [];

   for (const item of module.body) {
      switch (item.type) {
         case 'VariableDeclaration': {
            if (item.kind === 'const') {
               for (const decl of item.declarations) {
                  if (
                     decl.id.type === 'Identifier'
                     && decl.init
                  ) {
                     if (
                        decl.init.type === 'CallExpression'
                        && decl.init.callee.type === 'Identifier'
                     ) {
                        if (decl.init.callee.value === 'define_abstract_registry') {
                           const arg = decl.init.arguments[0];

                           if (
                              arg
                              && !arg.spread
                              && arg.expression.type === 'Identifier'
                           ) {
                              const target_class_name = arg.expression.value;

                              visitor.collected_requests.push({
                                 kind: 'abstract',
                                 start: decl.init.span.start - visitor.file_span_start,
                                 end: decl.init.span.end - visitor.file_span_start,
                                 target: target_class_name
                              });

                              if (visitor.z_$verbose) {
                                 visitor.log_fn(`found abstract registry request for '${target_class_name}'`);
                              }
                           }
                        }
                     }

                     const value = ValueParser.extract_simple_literal(decl.init);

                     if (value != null) {
                        visitor.local_constants.set(decl.id.value, value);
                     }
                  }
               }
            }

            break;
         }

         case 'ExportDeclaration': {
            if (
               item.declaration.type === 'VariableDeclaration'
               && item.declaration.kind === 'const'
            ) {
               for (const decl of item.declaration.declarations) {
                  if (
                     decl.id.type === 'Identifier'
                     && decl.init
                     && decl.init.type === 'CallExpression'
                     && decl.init.callee.type === 'Identifier'
                  ) {
                     if (decl.init.callee.value === 'define_abstract_registry') {
                        const arg = decl.init.arguments[0];

                        if (
                           arg
                           && !arg.spread
                           && arg.expression.type === 'Identifier'
                        ) {
                           const target_class_name = arg.expression.value;

                           visitor.collected_requests.push({
                              kind: 'abstract',
                              start: decl.init.span.start - visitor.file_span_start,
                              end: decl.init.span.end - visitor.file_span_start,
                              target: target_class_name
                           });

                           if (visitor.z_$verbose) {
                              visitor.log_fn(`found exported abstract registry request for '${target_class_name}'`);
                           }
                        }
                     }
                  }
               }
            }

            break;
         }
      }
   }

   for (const item of module.body) {
      switch (item.type) {
         case 'VariableDeclaration': {
            if (item.kind === 'const') {
               for (const decl of item.declarations) {
                  if (
                     decl.id.type === 'Identifier'
                     && decl.init
                     && !visitor.local_constants.has(decl.id.value)
                  ) {
                     try {
                        const ctx: ValueParserContext = {
                           local_constants: visitor.local_constants,
                           registry: visitor.registry,
                           collected_metadata: visitor.collected_metadata,
                           file_path: visitor.file_path,
                        };

                        const value = ValueParser.parse(
                           decl.init,
                           ctx
                        );

                        visitor.local_constants.set(decl.id.value, value);
                     } catch (e) {
                        // ignore
                     }
                  }
               }
            }

            break;
         }
      }
   }

   for (const item of module.body) {
      switch (item.type) {
         case 'ClassDeclaration': {
            handle_class_declaration(visitor, item, false);

            break;
         }

         case 'TsEnumDeclaration': {
            handle_enum_declaration(visitor, item);

            break;
         }

         case 'TsTypeAliasDeclaration': {
            handle_type_alias_declaration(visitor, item);

            break;
         }

         case 'TsInterfaceDeclaration': {
            handle_interface_declaration(visitor, item);

            break;
         }

         case 'FunctionDeclaration': {
            handle_function_declaration(visitor, item);

            break;
         }

         case 'ExportDeclaration': {
            switch (item.declaration.type) {
               case 'ClassDeclaration': {
                  handle_class_declaration(visitor, item.declaration, true);

                  break;
               }

               case 'TsEnumDeclaration': {
                  handle_enum_declaration(visitor, item.declaration);

                  break;
               }

               case 'TsTypeAliasDeclaration': {
                  handle_type_alias_declaration(visitor, item.declaration);

                  break;
               }

               case 'TsInterfaceDeclaration': {
                  handle_interface_declaration(visitor, item.declaration);

                  break;
               }

               case 'FunctionDeclaration': {
                  handle_function_declaration(visitor, item.declaration);

                  break;
               }

               case 'VariableDeclaration': {
                  for (const decl of item.declaration.declarations) {
                     if (decl.id.type === 'Identifier') {
                        capture_constant_docs(visitor, decl, item.span.start - visitor.file_span_start, true);
                     }
                  }

                  break;
               }
            }

            break;
         }

         case 'VariableDeclaration': {
            for (const decl of item.declarations) {
               if (decl.id.type === 'Identifier') {
                  capture_constant_docs(visitor, decl, item.span.start - visitor.file_span_start, false);
               }
            }
            break;
         }
      }
   }

   return module;
}