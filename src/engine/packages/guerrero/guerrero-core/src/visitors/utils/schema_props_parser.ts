'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/utils/schema_props_parser.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataProperty } from '@eldritch-engine/type-utils/guerrero/index';

import { ValueParser, type ValueParserContext } from '@self/visitors/utils/value_parser';

export interface SchemaPropsParserContext {
   vp_ctx: ValueParserContext;
   warn_fn: (message: string) => void;
}

function parse_prop_object_expression(
   obj: swc.ObjectExpression,
   class_name: string,
   ctx: SchemaPropsParserContext
): MetadataProperty | undefined {
   const meta: Partial<MetadataProperty> = {};

   for (const prop of obj.properties) {
      if (
         prop.type !== 'KeyValueProperty'
         || (
            prop.key.type !== 'Identifier'
            && prop.key.type !== 'StringLiteral'
         )
      ) {
         continue;
      }

      const key = prop.key.value;
      const value_node = prop.value;
      const value = ValueParser.parse(value_node, ctx.vp_ctx);

      if (value == null) {
         ctx.warn_fn(`unsupported value type '${value_node.type}' for property '${key}' in z_$schema_props of class '${class_name}'`);

         return;
      }

      meta[key as keyof typeof meta] = value;
   }

   if (
      typeof meta.property_key !== 'string'
      || typeof meta.type !== 'string'
      || typeof meta.order !== 'number'
   ) {
      ctx.warn_fn(`incomplete definition in z_$schema_props for class '${class_name}'. 'property_key', 'type', and 'order' are required`);

      return;
   }

   return meta as MetadataProperty;
}

export function extract_props_from_array_expression(
   elements: (swc.ExprOrSpread | undefined)[],
   class_name: string,
   ctx: SchemaPropsParserContext
): MetadataProperty[] | undefined {
   const props: MetadataProperty[] = [];

   for (const element of elements) {
      if (
         !element
         || element.spread
      ) {
         ctx.warn_fn(`spread syntax is not supported in z_$schema_props for class '${class_name}'`);

         return;
      }

      if (element.expression.type !== 'ObjectExpression') {
         ctx.warn_fn(`invalid item in z_$schema_props for class '${class_name}'; expected an object literal`);

         return;
      }

      const prop = parse_prop_object_expression(element.expression, class_name, ctx);

      if (!prop) {
         return;
      }

      props.push(prop);
   }

   return props;
}