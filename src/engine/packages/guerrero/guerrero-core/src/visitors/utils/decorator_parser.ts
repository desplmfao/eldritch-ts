'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/decorator_parser.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted, MetadataProperty, RawDecorator } from '@eldritch-engine/type-utils/guerrero/index';

import { ValueParser, type ValueParserContext } from '@self/visitors/utils/value_parser';
import type { SourceMap } from '@self/visitors/utils/source_map';

export function create_decorator_option_error(
   option_name: string,
   expected_type_description: string,
   actual_type: string,
   class_name_for_context?: string
): Error {
   const context_msg = class_name_for_context ? ` in @Reflectable options for class '${class_name_for_context}'` : '';

   return new Error(`invalid type for decorator option '${option_name}'${context_msg}. expected ${expected_type_description}, but got '${actual_type}'`);
}

export class DecoratorParser {
   static extract_raw_decorators(
      decorators: swc.Decorator[],
      context: ValueParserContext,
      file_span_start: number,
      source_map: SourceMap
   ): RawDecorator[] {
      const results: RawDecorator[] = [];

      for (const dec of decorators) {
         let name: string | undefined;
         let args: any[] = [];

         const expression = dec.expression;

         switch (expression.type) {
            case 'CallExpression': {
               if (expression.callee.type === 'Identifier') {
                  name = expression.callee.value;
               }

               for (const arg of expression.arguments) {
                  if (!arg.spread) {
                     try {
                        const value = ValueParser.parse(arg.expression, context);

                        args.push(value);
                     } catch (e) {
                        args.push(undefined);
                     }
                  } else {
                     args.push(undefined);
                  }
               }

               break;
            }

            case 'Identifier': {
               name = expression.value;

               break;
            }
         }

         if (name) {
            const start = dec.span.start - file_span_start;
            const end = dec.span.end - file_span_start;

            results.push({
               name,
               arguments: args.length > 0
                  ? args
                  : undefined,
               span: {
                  start,
                  end
               },
               range: {
                  start: source_map.get_location(start),
                  end: source_map.get_location(end)
               }
            });
         }
      }

      return results;
   }

   static extract_reflectable_options(
      obj: swc.ObjectExpression,
      class_name_context?: string
   ): {
      definition_type?: 'enum' | 'struct' | 'interface';
      extends?: string[];
      implements?: string[];
      alias_for?: string;
      alias_mode?: 'substitute' | 'extend';
      validation?: 'strict' | 'loose';
   } {
      const options: {
         definition_type?: 'enum' | 'struct' | 'interface';
         extends?: string[];
         implements?: string[];
         alias_for?: string;
         alias_mode?: 'substitute' | 'extend';
         validation?: 'strict' | 'loose';
      } = {};

      for (const prop of obj.properties) {
         if (prop.type !== 'KeyValueProperty') {
            switch (prop.type) {
               case 'SpreadElement': {
                  throw new Error(`spread syntax is not supported in @Reflectable options object for class '${class_name_context || 'UnknownClass'}'`);
               }

               default: {
                  throw new Error(`unsupported property type '${prop.type}' in @Reflectable options for class '${class_name_context || 'UnknownClass'}'`);
               }
            }
         }

         let key: string | undefined;

         switch (prop.key.type) {
            case 'Identifier':
            case 'StringLiteral': {
               key = prop.key.value;

               break;
            }
         }

         if (key == null) {
            continue;
         }

         const value_node = prop.value;

         switch (key) {
            case 'alias_for': {
               switch (value_node.type) {
                  case 'StringLiteral': {
                     options.alias_for = value_node.value;

                     break;
                  }

                  default: {
                     throw create_decorator_option_error('alias_for', 'a string literal', value_node.type, class_name_context);
                  }
               }

               break;
            }

            case 'alias_mode': {
               const is_valid_mode = value_node.type === 'StringLiteral'
                  && (
                     value_node.value === 'substitute'
                     || value_node.value === 'extend'
                  );

               if (is_valid_mode) {
                  options.alias_mode = value_node.value as 'substitute' | 'extend';
               } else {
                  throw create_decorator_option_error('alias_mode', `a string literal ('substitute' or 'extend')`, value_node.type, class_name_context);
               }

               break;
            }

            case 'validation': {
               const is_valid_validation = value_node.type === 'StringLiteral'
                  && (
                     value_node.value === 'strict'
                     || value_node.value === 'loose'
                  );

               if (is_valid_validation) {
                  options.validation = value_node.value as 'strict' | 'loose';
               } else {
                  throw create_decorator_option_error('validation', `a string literal ('strict' or 'loose')`, value_node.type, class_name_context);
               }

               break;
            }

            case 'definition_type': {
               if (value_node.type === 'StringLiteral') {
                  if (
                     value_node.value === 'enum'
                     || value_node.value === 'struct'
                     || value_node.value === 'interface'
                  ) {
                     options.definition_type = value_node.value;
                  } else {
                     throw new Error(`invalid value for 'definition_type' in @Reflectable options for class '${class_name_context || 'UnknownClass'}'. expected 'enum', 'struct', or 'interface', but got '${value_node.value}'`);
                  }
               } else {
                  throw create_decorator_option_error('definition_type', `a string literal ('enum', 'struct', or 'interface')`, value_node.type, class_name_context);
               }

               break;
            }

            case 'extends': {
               switch (value_node.type) {
                  case 'StringLiteral': {
                     options.extends = [value_node.value];

                     break;
                  }

                  case 'ArrayExpression': {
                     const extends_values: string[] = [];

                     for (let i = 0; i < value_node.elements.length; i++) {
                        const el = value_node.elements[i];

                        if (el?.expression.type === 'StringLiteral') {
                           extends_values.push(el.expression.value);
                        } else {
                           throw create_decorator_option_error(`extends[${i}]`, 'a string literal', el?.expression.type ?? 'undefined element', class_name_context);
                        }
                     }

                     options.extends = extends_values;

                     break;
                  }

                  default: {
                     throw create_decorator_option_error('extends', 'a string literal or an array of string literals', value_node.type, class_name_context);
                  }
               }

               break;
            }

            case 'implements': {
               switch (value_node.type) {
                  case 'ArrayExpression': {
                     const implements_values: string[] = [];

                     for (let i = 0; i < value_node.elements.length; i++) {
                        const el = value_node.elements[i];

                        if (el?.expression.type === 'StringLiteral') {
                           implements_values.push(el.expression.value);
                        } else {
                           throw create_decorator_option_error(`implements[${i}]`, 'a string literal', el?.expression.type ?? 'undefined element', class_name_context);
                        }
                     }

                     options.implements = implements_values;

                     break;
                  }

                  default: {
                     throw create_decorator_option_error('implements', 'an array of string literals', value_node.type, class_name_context);
                  }
               }

               break;
            }
         }
      }

      return options;
   }

   static extract_property_options(
      obj: swc.ObjectExpression,
      property_name_for_context: string,
      current_class_metadata: MetadataClassExtracted | undefined,
      value_parser_ctx: ValueParserContext
   ): Partial<MetadataProperty> {
      const metadata: Partial<MetadataProperty> = {};

      for (const prop of obj.properties) {
         if (prop.type !== 'KeyValueProperty') {
            continue;
         }

         let key: string | undefined;

         switch (prop.key.type) {
            case 'Identifier':
            case 'StringLiteral': {
               key = prop.key.value;

               break;
            }
         }

         if (key == null) {
            continue;
         }

         const value_node = prop.value;

         switch (key) {
            case 'display_name':
            case 'description':
            case 'type': {
               switch (value_node.type) {
                  case 'StringLiteral': {
                     metadata[key] = value_node.value;

                     break;
                  }

                  case 'TemplateLiteral': {
                     if (
                        value_node.expressions.length === 0
                        && value_node.quasis.length === 1
                     ) {
                        metadata[key] = value_node.quasis[0]?.raw;
                     } else {
                        throw new Error(`template literal with expressions not supported for metadata key '${key}'`);
                     }

                     break;
                  }
               }

               break;
            }

            case 'encoding': {
               const is_valid_encoding = value_node.type === 'StringLiteral'
                  && (
                     value_node.value === 'utf8'
                     || value_node.value === 'ascii'
                  );

               if (is_valid_encoding) {
                  metadata[key] = value_node.value as 'utf8';
               } else {
                  throw new Error(`invalid value for 'encoding'. expected 'utf8' or 'ascii'`);
               }

               break;
            }

            case 'order':
            case 'bits': {
               switch (value_node.type) {
                  case 'NumericLiteral': {
                     metadata[key] = value_node.value;

                     break;
                  }

                  case 'UnaryExpression': {
                     if (
                        value_node.operator === '-'
                        && value_node.argument.type === 'NumericLiteral'
                     ) {
                        metadata[key] = -value_node.argument.value;
                     }

                     break;
                  }
               }

               break;
            }

            case 'serializable':
            case 'read_only':
            case 'use_deep_equality': {
               if (value_node.type === 'BooleanLiteral') {
                  metadata[key] = value_node.value;
               }

               break;
            }

            case 'enum_base_type': {
               const is_valid_base = value_node.type === 'StringLiteral'
                  && (
                     value_node.value === 'u8'
                     || value_node.value === 'u16'
                     || value_node.value === 'u32'
                  );

               if (is_valid_base) {
                  metadata[key] = value_node.value as 'u8';
               } else {
                  throw new Error(`invalid value for 'enum_base_type'. expected 'u8', 'u16', or 'u32'`);
               }

               break;
            }

            case 'default_value': {
               try {
                  metadata[key] = ValueParser.parse(value_node, value_parser_ctx);
               } catch (e: any) {
                  throw new Error(`error parsing 'default_value' for property '${property_name_for_context}' in class '${current_class_metadata?.class_name ?? 'UnknownClass'}': ${e.message}`, { cause: e });
               }

               break;
            }

            default: {
               throw new Error(`unexpected property key ${key} (${property_name_for_context}) in @ReflectProperty in class '${current_class_metadata?.class_name ?? 'UnknownClass'}'`);
            }
         }
      }

      return metadata;
   }
}