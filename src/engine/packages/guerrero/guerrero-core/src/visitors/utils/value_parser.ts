'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/value_parser.ts
 */

import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';

export interface ValueParserContext {
   local_constants: Map<string, any>;
   collected_metadata: Map<string, MetadataClassExtracted>;
   registry: IBuildTimeRegistry;
   file_path: string;
}

export class ValueParser {
   static extract_simple_literal(node: swc.Expression): any {
      switch (node.type) {
         case 'StringLiteral':
         case 'NumericLiteral':
         case 'BooleanLiteral': {
            return node.value;
         }

         case 'NullLiteral': {
            return null;
         }

         case 'BigIntLiteral': {
            return BigInt(((node.raw ?? node.value) as string).replace(/n$/, ''));
         }

         case 'UnaryExpression': {
            if (node.operator === '-') {
               const arg = ValueParser.extract_simple_literal(node.argument);

               switch (typeof arg) {
                  case 'number':
                  case 'bigint': {
                     return -arg;
                  }
               }
            }

            return;
         }

         default: {
            return;
         }
      }
   }

   static parse(
      node: swc.Expression,
      ctx: ValueParserContext
   ): any {
      switch (node.type) {
         case 'StringLiteral':
         case 'NumericLiteral':
         case 'BooleanLiteral': {
            return node.value;
         }

         case 'NullLiteral': {
            return null;
         }

         case 'BigIntLiteral': {
            return BigInt(((node.raw ?? node.value) as string).replace(/n$/, ''));
         }

         case 'Identifier': {
            if (ctx.local_constants.has(node.value)) {
               return ctx.local_constants.get(node.value);
            }

            return {
               __is_identifier: true,
               value: node.value
            };
         }

         case 'MemberExpression': {
            if (
               node.object.type === 'Identifier'
               && node.property.type === 'Identifier'
            ) {
               const enum_name = node.object.value;
               const member_name = node.property.value;
               let enum_meta = ctx.collected_metadata.get(enum_name);

               if (!enum_meta) {
                  enum_meta = ctx.registry.get_class_metadata(enum_name, undefined, ctx.file_path);
               }

               if (
                  enum_meta?.definition_type === 'enum'
                  && enum_meta.enum_members
               ) {
                  const member = enum_meta.enum_members.find(m => m.name === member_name);

                  if (member) {
                     return member.value;
                  }
               }
            }
            break;
         }

         case 'BinaryExpression': {
            const left = ValueParser.parse(node.left, ctx);
            const right = ValueParser.parse(node.right, ctx);

            if (
               typeof left === 'object'
               || typeof right === 'object'
            ) {
               throw new Error('cannot perform binary operations on object-like default values');
            }

            const left_val = typeof left === 'bigint' ? Number(left) : left;
            const right_val = typeof right === 'bigint' ? Number(right) : right;

            switch (node.operator) {
               case '+': return left_val + right_val;
               case '-': return left_val - right_val;
               case '*': return left_val * right_val;
               case '/': return left_val / right_val;
               case '%': return left_val % right_val;
               case '**': return left_val ** right_val;
               case '>': return left_val > right_val;
               case '<': return left_val < right_val;
               case '>=': return left_val >= right_val;
               case '<=': return left_val <= right_val;
               case '==': return left_val == right_val;
               case '!=': return left_val != right_val;
               case '===': return left_val === right_val;
               case '!==': return left_val !== right_val;

               default: {
                  throw new Error(`unsupported binary operator '${node.operator}' in default value`);
               }
            }
         }

         case 'UnaryExpression': {
            const arg_val = ValueParser.parse(node.argument, ctx);

            if (node.operator === '-') {
               if (node.argument.type === 'BigIntLiteral') {
                  const raw_val = node.argument.raw!;

                  return -BigInt(raw_val.replace(/n$/, ''));
               }

               switch (typeof arg_val) {
                  case 'number':
                  case 'bigint': {
                     return -arg_val;
                  }
               }
            }

            if (node.operator === '!') {
               return !arg_val;
            }

            throw new Error(`unsupported unary operator '${node.operator}' in default value. only negation (-) and logical NOT (!) are supported`);
         }

         case 'ArrayExpression': {
            return node.elements.map(
               (el) => {
                  if (!el) {
                     return null;
                  }

                  if (el.spread) {
                     throw new Error('spread syntax is not supported in default values');
                  }

                  return ValueParser.parse(el.expression, ctx);
               }
            );
         }

         case 'ObjectExpression': {
            const obj: Record<string, any> = {};

            for (const prop of node.properties) {
               if (prop.type === 'KeyValueProperty') {
                  let key: string;

                  if (prop.key.type === 'Identifier') {
                     key = prop.key.value;
                  } else if (prop.key.type === 'StringLiteral') {
                     key = prop.key.value;
                  } else {
                     throw new Error('only identifier or string literal keys are supported in default value objects');
                  }

                  obj[key] = ValueParser.parse(prop.value, ctx);
               } else {
                  throw new Error('unsupported property type in default value object');
               }
            }

            return obj;
         }

         case 'ParenthesisExpression': {
            return ValueParser.parse(node.expression, ctx);
         }

         default: {
            throw new Error(`unsupported expression type '${node.type}' in default value. only json-like literals, identifiers, and simple expressions are allowed`);
         }
      }

      throw new Error(`unsupported expression type '${node.type}' in default value`);
   }
}