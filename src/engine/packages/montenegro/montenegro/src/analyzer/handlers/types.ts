'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/handlers/types.ts
 */

import type * as swc from '@swc/core/index';

import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import { Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';

import { normalize_path } from '@eldritch-engine/utils/misc';

import { get_callee_name, get_wider_type } from '@self/analyzer/utilities';
import { UndefinedSymbolError, MemberNotFoundError, MissingConstructorError } from '@self/diagnostics/errors/resolution';
import { TypeMismatchError, UnsupportedTypeError, TypeInferenceFailedError, ImplicitThisError, MissingTypeAnnotationError } from '@self/diagnostics/errors/types';
import { UnsupportedFeatureError } from '@self/diagnostics/errors/syntax';

export function resolve_new_expression_ts_type(
   visitor: IMontenegroVisitor,
   //
   node: swc.NewExpression
): string {
   const callee_name = get_callee_name(node.callee);

   if (callee_name) {
      if (
         node.typeArguments
         && node.typeArguments.params.length > 0
      ) {
         const args = node.typeArguments.params.map(p => visitor.z_$unwrap_type(p)).join(', ');

         return `${callee_name}<${args}>`;
      }

      try {
         const ts_type = visitor.ctx.resolve_local_symbol(callee_name).ts_type;

         if (ts_type.includes('=>')) {
            return ts_type.split('=>').pop()!.trim();
         }

         return ts_type;
      } catch {
         if (visitor.ctx.type_alias_map.has(callee_name)) {
            return callee_name;
         }

         if (visitor.ctx.builtin_map.has(callee_name)) {
            return callee_name;
         }

         const class_meta = visitor.ctx.registry.get_class_metadata(callee_name, undefined, visitor.ctx.file_path);

         if (class_meta) {
            return callee_name;
         }

         if (visitor.ctx.class_templates.has(callee_name)) {
            return callee_name;
         }

         visitor.ctx.raise(new MissingConstructorError(visitor.ctx, (node.callee as swc.MemberExpression).span, callee_name));

         return 'unknown_new_callee_type';
      }
   }

   return 'unknown_new_expression';
}

export function parse_function_signature(
   visitor: IMontenegroVisitor,
   //
   ts_signature: string
): {
   params: Valtype[],
   return_type?: Valtype;
} {
   const clean_signature = ts_signature.trim().replace(/^new\s*/, '');
   const parts = clean_signature.split('=>');

   if (parts.length < 2) {
      return {
         params: [],
         return_type: undefined
      };
   }

   const param_str = parts[0]?.replace(/[()]/g, '') || '';
   const ret_str = parts[1]?.trim() || 'void';

   const params = param_str.split(',')
      .filter((p) => p.trim().length > 0)
      .map((p) => {
         const split = p.split(':');

         const type_part = split.length > 1
            ? split[1]!.trim()
            : split[0]!.trim();

         return visitor.ctx.resolve_wasm_type(type_part, {} as swc.Node) ?? Valtype.i32;
      });

   const return_type = visitor.ctx.resolve_wasm_type(ret_str, {} as swc.Node);

   return {
      params,
      return_type
   };
}

export function resolve_expression_type(
   visitor: IMontenegroVisitor,
   //
   node: swc.Expression
): Valtype {
   switch (node.type) {
      case 'NumericLiteral': {
         const raw = node.raw || String(node.value);

         return (raw.includes('.') || raw.includes('e'))
            ? Valtype.f64
            : Valtype.i32;
      }

      case 'BooleanLiteral': {
         return Valtype.i32;
      }

      case 'BigIntLiteral': {
         return Valtype.i64;
      }

      case 'ThisExpression': {
         return Valtype.i32;
      }

      case 'Identifier': {
         if (node.value === 'undefined') {
            return Valtype.i32;
         }

         try {
            const local = visitor.ctx.resolve_local_symbol(node.value);

            return local.wasm_type;
         } catch {
            const global = visitor.ctx.resolve_global_symbol(node.value);

            return global
               ? global.wasm_type
               : Valtype.i32;
         }
      }

      case 'CallExpression': {
         const name = get_callee_name(node.callee);

         if (name) {
            const mangled = visitor.ctx.builtin_map.has(name) ? visitor.ctx.builtin_map.get(name)! : name;

            return visitor.ctx.function_registry.get(mangled)?.return_type ?? Valtype.i32;
         }

         return Valtype.i32;
      }

      case 'BinaryExpression': {
         const left = visitor.z_$resolve_expression_type(node.left);
         const right = visitor.z_$resolve_expression_type(node.right);

         return get_wider_type(left, right);
      }

      case 'ConditionalExpression': {
         const cons_type = visitor.z_$resolve_expression_type(node.consequent);
         const alt_type = visitor.z_$resolve_expression_type(node.alternate);

         return get_wider_type(cons_type, alt_type);
      }

      case 'UnaryExpression': {
         return visitor.z_$resolve_expression_type(node.argument);
      }

      case 'ParenthesisExpression': {
         return visitor.z_$resolve_expression_type(node.expression);
      }

      case 'OptionalChainingExpression': {
         return visitor.z_$resolve_expression_type(node.base);
      }

      case 'TsAsExpression': {
         const ts_type = visitor.z_$unwrap_type(node.typeAnnotation, node.span);

         return visitor.ctx.resolve_wasm_type(ts_type, node) ?? Valtype.i32;
      }

      case 'MemberExpression': {
         const ts_type = visitor.z_$resolve_expression_ts_type(node);

         return visitor.ctx.resolve_wasm_type(ts_type, node) ?? Valtype.i32;
      }

      default: {
         return Valtype.i32;
      }
   }
}

export function resolve_expression_ts_type(
   visitor: IMontenegroVisitor,
   //
   node: swc.Expression
): string {
   switch (node.type) {
      case 'Identifier': {
         if (node.value === 'undefined') {
            return 'null';
         }

         try {
            const ts_type = visitor.ctx.resolve_local_symbol(node.value).ts_type;

            if (
               ts_type.includes('<')
               && ts_type.endsWith('>')
            ) {
               const open_idx = ts_type.indexOf('<');
               const base_name = ts_type.substring(0, open_idx).trim();
               const args_str = ts_type.substring(open_idx + 1, ts_type.length - 1);

               const args = visitor.ctx.z_$split_type_args(args_str);

               if (visitor.ctx.class_templates.has(base_name)) {
                  const spec_name = visitor.ctx.ensure_class_specialization(base_name, args);

                  return spec_name;
               }
            }

            return ts_type;
         } catch {
            if (visitor.ctx.type_alias_map.has(node.value)) {
               return node.value;
            }

            if (visitor.ctx.builtin_map.has(node.value)) {
               return node.value;
            }

            const class_meta = visitor.ctx.registry.get_class_metadata(node.value, undefined, visitor.ctx.file_path);

            if (class_meta) {
               return node.value;
            }

            visitor.ctx.raise(new UndefinedSymbolError(visitor.ctx, node.span, node.value));

            return 'any';
         }
      }

      case 'NewExpression': {
         const ts_type = visitor.z_$resolve_new_expression_ts_type(node);

         if (
            ts_type.includes('<')
            && ts_type.endsWith('>')
         ) {
            const open_idx = ts_type.indexOf('<');
            const base_name = ts_type.substring(0, open_idx).trim();
            const args_str = ts_type.substring(open_idx + 1, ts_type.length - 1);

            const args = visitor.ctx.z_$split_type_args(args_str);

            if (visitor.ctx.class_templates.has(base_name)) {
               return visitor.ctx.ensure_class_specialization(base_name, args);
            }
         }

         return ts_type;
      }

      case 'ThisExpression': {
         const type = visitor.ctx.active_class_context;

         if (!type) {
            visitor.ctx.raise(new ImplicitThisError(visitor.ctx, node.span));

            return 'any';
         }

         return type;
      }

      case 'OptionalChainingExpression': {
         return visitor.z_$resolve_expression_ts_type(node.base);
      }

      case 'ParenthesisExpression': {
         return visitor.z_$resolve_expression_ts_type(node.expression);
      }

      case 'TsAsExpression': {
         const ts_type = visitor.z_$unwrap_type(node.typeAnnotation, node.span);

         if (
            ts_type.includes('<')
            && ts_type.endsWith('>')
         ) {
            const open_idx = ts_type.indexOf('<');
            const base_name = ts_type.substring(0, open_idx).trim();
            const args_str = ts_type.substring(open_idx + 1, ts_type.length - 1);

            const args = visitor.ctx.z_$split_type_args(args_str);

            if (visitor.ctx.class_templates.has(base_name)) {
               return visitor.ctx.ensure_class_specialization(base_name, args);
            }
         }

         return ts_type;
      }

      case 'NumericLiteral': {
         return 'number';
      }

      case 'StringLiteral': {
         return 'string';
      }

      case 'BooleanLiteral': {
         return 'boolean';
      }

      case 'CallExpression': {
         const name = get_callee_name(node.callee);

         if (name) {
            let lookup_name = name;

            if (visitor.ctx.type_alias_map.has(name)) {
               lookup_name = visitor.ctx.type_alias_map.get(name)!.original_name;
            }

            const sig = visitor.ctx.function_registry.get(name);

            if (sig) {
               const func_meta = visitor.ctx.registry.functions.get(normalize_path(visitor.ctx.file_path))?.get(lookup_name);

               if (func_meta) {
                  return func_meta.return_type;
               }
            }
         }

         return 'void';
      }

      case 'ConditionalExpression': {
         const cons_ts = visitor.z_$resolve_expression_ts_type(node.consequent);
         const alt_ts = visitor.z_$resolve_expression_ts_type(node.alternate);

         if (cons_ts === alt_ts) {
            return cons_ts;
         }

         const cons_wasm = visitor.z_$resolve_expression_type(node.consequent);
         const alt_wasm = visitor.z_$resolve_expression_type(node.alternate);

         if (
            cons_wasm === Valtype.i32
            && alt_wasm === Valtype.i32
         ) {
            return cons_ts;
         }

         visitor.ctx.raise(new TypeMismatchError(visitor.ctx, node.span, cons_ts, alt_ts));

         return 'any';
      }

      case 'MemberExpression': {
         if (
            node.property.type === 'Identifier'
            && node.property.value === 'prototype'
            && node.object.type === 'Identifier'
         ) {
            const class_name = node.object.value;

            let lookup = class_name;

            if (visitor.ctx.type_alias_map.has(class_name)) {
               lookup = visitor.ctx.type_alias_map.get(class_name)!.original_name;
            }

            const class_meta = visitor.ctx.registry.get_class_metadata(lookup, undefined, visitor.ctx.file_path);

            if (class_meta) {
               return lookup;
            }
         }

         const base_class_name = visitor.z_$resolve_expression_ts_type(node.object);

         if (base_class_name === 'any') {
            return 'any';
         }

         let name_to_resolve = base_class_name;
         let context_path = visitor.ctx.file_path;

         if (
            visitor.ctx.type_alias_map
            && visitor.ctx.type_alias_map.has(base_class_name)
         ) {
            const entry = visitor.ctx.type_alias_map.get(base_class_name)!;

            name_to_resolve = entry.original_name;
            context_path = entry.file_path;
         }

         const resolved = visitor.ctx.resolver.resolve(
            name_to_resolve,
            false,
            undefined,
            context_path
         );

         let property_name = '';

         if (node.property.type === 'Identifier') {
            property_name = node.property.value;
         } else if (node.property.type === 'PrivateName') {
            property_name = visitor.z_$get_private_name(node.property);
         } else {
            visitor.ctx.raise(new UnsupportedFeatureError(visitor.ctx, node.property.span, 'computed property in type resolution'));

            return 'any';
         }

         const find_member_type = (
            class_name: string,
            prop_name: string,
            explicit_path?: string
         ): string | undefined => {
            const schema = visitor.ctx.registry.get_schema_layout(class_name, explicit_path, visitor.ctx.file_path);

            const binary_prop = schema?.properties.find(p => String(p.property_key) === prop_name);

            if (binary_prop) {
               return binary_prop.type;
            }

            const meta = visitor.ctx.registry.get_class_metadata(class_name, explicit_path, visitor.ctx.file_path);

            if (meta) {
               const data_prop = meta.members.get(`property::${prop_name}`);

               if (data_prop?.type) {
                  return data_prop.type;
               }

               const accessor = meta.members.get(`accessor::${prop_name}`);

               if (accessor?.return_type) {
                  return accessor.return_type;
               }

               if (
                  meta.extends_type_names
                  && meta.extends_type_names.length > 0
               ) {
                  const parent_name = meta.extends_type_names[0]!;
                  const resolved_parent = visitor.ctx.resolver.resolve(parent_name, false, undefined, meta.file_path);

                  return find_member_type(resolved_parent.canonical_string, prop_name, resolved_parent.source_path);
               }
            }

            return;
         };

         const lookup_name = name_to_resolve.includes('_spec_') ? name_to_resolve : resolved.canonical_string;
         const type = find_member_type(lookup_name, property_name, resolved.source_path);

         if (!type) {
            visitor.ctx.raise(new MemberNotFoundError(visitor.ctx, node.property.span, property_name, resolved.canonical_string));

            return 'any';
         }

         return type;
      }

      case 'BinaryExpression': {
         switch (node.operator) {
            case '==':
            case '===':
            case '!=':
            case '!==':
            case '<':
            case '<=':
            case '>':
            case '>=': {
               return 'bool';
            }
         }

         const left = visitor.z_$resolve_expression_ts_type(node.left);

         if (left !== 'any') {
            return left;
         }

         return visitor.z_$resolve_expression_ts_type(node.right);
      }

      case 'UnaryExpression': {
         if (node.operator === '!') {
            return 'bool';
         }

         return visitor.z_$resolve_expression_ts_type(node.argument);
      }

      default:
         // @ts-expect-error
         visitor.ctx.raise(new TypeInferenceFailedError(visitor.ctx, node.span, `expression type '${node.type}'`));

         return 'any';
   }
}

export function unwrap_type(
   visitor: IMontenegroVisitor,
   //
   node: swc.TsType | undefined,
   span?: swc.Span
): string {
   if (!node) {
      if (span) {
         visitor.ctx.raise(new MissingTypeAnnotationError(visitor.ctx, span, 'unknown'));
      }

      return 'any';
   }

   if (
      node.type === 'TsTypeReference'
      && node.typeName.type === 'Identifier'
   ) {
      const token = node.typeName.value;
      const current_func = visitor.ctx.emitter.current_function;

      if (current_func) {
         const sig = visitor.ctx.function_registry.get(current_func.name);

         if (sig?.type_parameter_mapping?.has(token)) {
            return sig.type_parameter_mapping.get(token)!;
         }
      }
   }

   if (node.type === 'TsParenthesizedType') {
      return visitor.z_$unwrap_type(node.typeAnnotation, span);
   }

   if (node.type === 'TsThisType') {
      return visitor.ctx.active_class_context ?? 'this';
   }

   if (node.type === 'TsUnionType') {
      return node.types
         .map((t) => visitor.z_$unwrap_type(t, span))
         .join(' | ');
   }

   if (node.type === 'TsIntersectionType') {
      return node.types
         .map((t) => visitor.z_$unwrap_type(t, span))
         .join(' & ');
   }

   if (node.type === 'TsLiteralType') {
      const lit = node.literal;

      switch (lit.type) {
         case 'NumericLiteral': {
            return String(lit.value);
         }

         case 'StringLiteral': {
            return `'${lit.value}'`;
         }

         case 'BooleanLiteral': {
            return String(lit.value);
         }

         case 'BigIntLiteral': {
            return `${lit.value}n`;
         }

         default: {
            if (span) {
               visitor.ctx.raise(new UnsupportedTypeError(visitor.ctx, span, `literal type '${lit.type}'`));
            }

            return 'any';
         }
      }
   }

   if (node.type === 'TsFunctionType') {
      const params = node.params
         .map((p) => {
            const name = p.type === 'Identifier' ? p.value : 'arg';
            const type = visitor.z_$unwrap_type(p.typeAnnotation?.typeAnnotation, span);

            return `${name}: ${type}`;
         }).join(', ');

      const ret = visitor.z_$unwrap_type(node.typeAnnotation.typeAnnotation, span);

      return `(${params}) => ${ret}`;
   }

   if (node.type === 'TsConstructorType') {
      const params = (node.params ?? [])
         .map((p) => {
            const typeAnnotation = p.typeAnnotation?.typeAnnotation;

            return visitor.z_$unwrap_type(typeAnnotation, span);
         })
         .join(', ');

      const ret = visitor.z_$unwrap_type(node.typeAnnotation.typeAnnotation, span);

      return `new (${params}) => ${ret}`;
   }

   if (
      node.type === 'TsTypeReference'
      && node.typeName.type === 'Identifier'
   ) {
      const mangled_name = node.typeName.value;

      if (
         node.typeParams
         && node.typeParams.params.length > 0
      ) {
         const args = node.typeParams.params.map(p => visitor.z_$unwrap_type(p, span)).join(', ');
         let effective_name = mangled_name;

         if (visitor.ctx.type_alias_map.has(mangled_name)) {
            effective_name = visitor.ctx.type_alias_map.get(mangled_name)!.original_name;
         } else {
            const import_map = visitor.ctx.registry.import_maps.get(normalize_path(visitor.ctx.file_path));

            if (import_map) {
               const imp = import_map.get(mangled_name);

               if (imp) {
                  const named = imp.named_imports.find(n => n.local_name === mangled_name);

                  if (named) {
                     effective_name = named.original_name;
                  }
               }
            }
         }

         if (
            (
               effective_name === 't'
               || effective_name === 'OmitGuerreroBrand'
            )
            && node.typeParams.params.length > 0
         ) {
            return visitor.z_$unwrap_type(node.typeParams.params[0]!, span);
         }

         return `${effective_name}<${args}>`;
      }

      if (visitor.ctx.type_alias_map.has(mangled_name)) {
         return mangled_name;
      }

      const alias_info = visitor.ctx.type_alias_map.get(mangled_name);
      let effective_name = mangled_name;

      if (alias_info) {
         effective_name = alias_info.original_name;
      } else {
         const import_map = visitor.ctx.registry.import_maps.get(normalize_path(visitor.ctx.file_path));

         if (import_map) {
            const imp = import_map.get(mangled_name);

            if (imp) {
               const named = imp.named_imports.find(n => n.local_name === mangled_name);

               if (named) {
                  effective_name = named.original_name;
               }
            }
         }
      }

      return effective_name;
   }

   if (node.type === 'TsKeywordType') {
      switch (node.kind) {
         case 'undefined': {
            return 'null';
         }
      }

      return node.kind;
   }

   if (span) {
      visitor.ctx.raise(new UnsupportedTypeError(visitor.ctx, span, node.type));
   }

   return 'any';
}