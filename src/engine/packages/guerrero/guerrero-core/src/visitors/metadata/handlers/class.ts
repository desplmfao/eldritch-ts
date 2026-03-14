'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/metadata/handlers/class.ts
 */

import type * as swc from '@swc/core/index';

import { get_start_including_docs, extract_jsdoc_description } from '@self/visitors/utils/ast_helpers';
import { is_guerrero_marker_type, type_node_to_string_unwrapped, get_private_name, parse_type_string } from '@self/visitors/utils/type_resolution';
import { ValueParser, type ValueParserContext } from '@self/visitors/utils/value_parser';
import { DecoratorParser } from '@self/visitors/utils/decorator_parser';
import { extract_props_from_array_expression } from '@self/visitors/utils/schema_props_parser';

import type { MetadataClassExtracted, MetadataProperty, RawDecorator, ClassMemberMetadata, MethodParameter, SourceRange } from '@eldritch-engine/type-utils/guerrero/index';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';

export function handle_class_declaration(
   visitor: ReflectMetadataVisitor,
   //
   decl: swc.ClassDeclaration,
   //
   is_exported: boolean
): swc.Declaration {
   const class_name = decl.identifier.value;

   const reflectable_decorator = decl.decorators
      ?.find((d) => {
         return (
            d.expression.type === 'CallExpression'
            && d.expression.callee.type === 'Identifier'
            && d.expression.callee.value === 'Reflectable'
         );
      });

   const has_inheritance = (
      !!decl.superClass
      || (
         decl.implements
         && decl.implements.length > 0
      )
   );

   const has_initializers = decl.body
      .some((m) =>
         (
            m.type === 'ClassProperty'
            || m.type === 'PrivateProperty'
         )
         && !m.isStatic
         && (
            !!m.value
            || !!m.typeAnnotation
         )
      );

   const is_explicitly_reflectable = !!reflectable_decorator;

   const has_constructor = decl.body
      .some((m) => m.type === 'Constructor');

   const has_methods = decl.body
      .some((m) => (
         m.type === 'ClassMethod'
         || m.type === 'PrivateMethod'
      )
         && m.kind === 'method'
      );

   const has_method_properties = decl.body
      .some((m) =>
         (
            m.type === 'ClassProperty'
            || m.type === 'PrivateProperty'
         )
         && m.value
         && (
            m.value.type === 'ArrowFunctionExpression'
            || m.value.type === 'FunctionExpression'
         )
      );

   const is_implicitly_reflectable = (
      !is_explicitly_reflectable
      && (
         (
            is_exported
            && (
               has_inheritance
               || decl.isAbstract
            )
         )
         || has_initializers
      )
      && !has_constructor
      && !has_methods
      && !has_method_properties
   );

   const is_reflectable = (
      is_explicitly_reflectable
      || is_implicitly_reflectable
   );

   if (
      visitor.z_$verbose
      && is_reflectable
   ) {
      const msg = is_explicitly_reflectable
         ? `found @Reflectable class: '${class_name}'`
         : `found implicit reflectable class: '${class_name}'`;

      visitor.log_fn(msg);
   }

   let definition_type: 'enum' | 'struct' | 'interface' = 'struct';
   let alias_for: string | undefined;
   let alias_mode: 'substitute' | 'extend' | undefined;

   let validation: 'strict' | 'loose' | undefined = !is_reflectable
      ? 'loose'
      : (
         is_implicitly_reflectable
            ? 'loose'
            : undefined
      );

   const decorator_arg = (
      reflectable_decorator?.expression.type === 'CallExpression'
         ? reflectable_decorator.expression.arguments[0]?.expression
         : undefined
   );

   if (decorator_arg?.type === 'ObjectExpression') {
      const opts = DecoratorParser.extract_reflectable_options(decorator_arg, class_name);

      definition_type = opts.definition_type ?? definition_type;
      alias_for = opts.alias_for;
      alias_mode = opts.alias_mode;
      validation = opts.validation ?? validation;
   }

   const extends_type_names: string[] = [];
   let extends_clause_range: SourceRange | undefined;

   if (decl.superClass?.type === 'Identifier') {
      extends_type_names.push(decl.superClass.value);

      extends_clause_range = {
         start: visitor.source_map.get_location(decl.superClass.span.start - visitor.file_span_start),
         end: visitor.source_map.get_location(decl.superClass.span.end - visitor.file_span_start)
      };
   }

   const implements_type_names: string[] = [];
   let implements_clause_range: SourceRange | undefined;

   if (decl.implements.length > 0) {
      for (const impl of decl.implements) {
         if (impl.expression.type === 'Identifier') {
            implements_type_names.push(impl.expression.value);
         }
      }

      implements_clause_range = {
         start: visitor.source_map.get_location(decl.implements[0]!.span.start - visitor.file_span_start),
         end: visitor.source_map.get_location(decl.implements[decl.implements.length - 1]!.span.end - visitor.file_span_start)
      };
   }

   const type_params: string[] = [];

   if (decl.typeParams) {
      for (const param of decl.typeParams.parameters) {
         type_params.push(param.name.value);
      }
   }

   const start_node_for_calc = (
      ((decl.decorators?.length ?? -1) > 0)
         ? decl.decorators![0]!
         : decl
   );

   const raw_start_offset = start_node_for_calc.span.start - visitor.file_span_start;
   const effective_start_offset = get_start_including_docs(visitor.source_code, raw_start_offset);

   const description = visitor.z_$capture_docs ? extract_jsdoc_description(visitor.source_code, raw_start_offset) : undefined;

   const class_start_loc = visitor.source_map.get_location(effective_start_offset);
   const class_end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start);
   const start_offset = effective_start_offset;
   const end_offset = decl.span.end - visitor.file_span_start;

   let search_start = decl.identifier.span.end - visitor.file_span_start;

   if (decl.typeParams) {
      search_start = Math.max(search_start, decl.typeParams.span.end - visitor.file_span_start);
   }

   if (decl.superClass) {
      // @ts-expect-error
      search_start = Math.max(search_start, decl.superClass.span.end - visitor.file_span_start);
   }

   if (decl.superTypeParams) {
      search_start = Math.max(search_start, decl.superTypeParams.span.end - visitor.file_span_start);
   }

   if (decl.implements?.length) {
      search_start = Math.max(search_start, decl.implements[decl.implements.length - 1]!.span.end - visitor.file_span_start);
   }

   const class_body_start_offset = visitor.source_code.indexOf('{', search_start);
   const class_body_start_loc = visitor.source_map.get_location(class_body_start_offset);
   const class_body_end_loc = visitor.source_map.get_location(decl.span.end - visitor.file_span_start - 1);
   const class_body_end_offset = decl.span.end - visitor.file_span_start - 1;

   const members_registry = new Map<string, ClassMemberMetadata>();

   const vp_ctx: ValueParserContext = {
      local_constants: visitor.local_constants,
      registry: visitor.registry,
      collected_metadata: visitor.collected_metadata,
      file_path: visitor.file_path,
   };

   const decorators = decl.decorators
      ? DecoratorParser.extract_raw_decorators(decl.decorators, vp_ctx, visitor.file_span_start, visitor.source_map)
      : [];

   for (const member of decl.body) {
      let member_name = '';
      let member_kind: ClassMemberMetadata['kind'] | undefined;

      let is_static = false;
      let is_override = false;
      let accessibility: 'public' | 'protected' | 'private' = 'public';
      let is_abstract = false;
      let is_optional = false;
      let is_readonly = false;

      let type_string: string | undefined;
      let parameters: MethodParameter[] | undefined;
      let return_type: string | undefined;
      let return_type_source_path: string | undefined;
      let is_return_type_guerrero_wrapped: boolean | undefined;
      let start_pos = member.span.start;

      let member_decorators: RawDecorator[] | undefined;

      switch (member.type) {
         case 'Constructor': {
            if (is_reflectable) {
               const ctor_start = member.span.start - visitor.file_span_start;

               // TODO: make this a configurable thing
               if (!visitor.source_code.substring(0, ctor_start).trimEnd().endsWith('// I KNOW WHAT IM DOING')) {
                  // const loc = visitor.source_map.get_location(ctor_start);
                  // throw new Error(`manual constructor in reflectable class '${class_name}' at line ${loc.line} without safety acknowledgement`);
               }
            }

            member_name = 'constructor';
            member_kind = 'constructor';
            accessibility = member.accessibility ?? 'public';

            parameters = member.params
               .map((p) => {
                  let p_name = 'unknown';
                  let p_type = 'any';
                  let p_opt = false;

                  let p_node: TypeNode = {
                     kind: 'unknown',
                     raw: 'any'
                  };

                  switch (p.type) {
                     case 'Parameter': {
                        switch (p.pat.type) {
                           case 'Identifier': {
                              p_name = p.pat.value;
                              p_opt = p.pat.optional;

                              //@ts-expect-error
                              if (p.pat.typeAnnotation) {
                                 //@ts-expect-error
                                 const raw_type = p.pat.typeAnnotation.typeAnnotation;
                                 const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                                 p_type = type_string;
                                 p_node = parse_type_string(p_type);
                              }

                              break;
                           }

                           case 'RestElement': {
                              if (p.pat.argument.type === 'Identifier') {
                                 p_name = `...${p.pat.argument.value}`;
                              }

                              if (p.pat.typeAnnotation) {
                                 const raw_type = p.pat.typeAnnotation.typeAnnotation;
                                 const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                                 p_type = type_string;
                                 p_node = parse_type_string(p_type);
                              }

                              break;
                           }
                        }

                        break;
                     }

                     case 'TsParameterProperty': {
                        accessibility = p.accessibility ?? 'public';
                        is_readonly = p.readonly;

                        if (p.param.type === 'Identifier') {
                           p_name = p.param.value;
                           p_opt = p.param.optional;

                           if (p.param.typeAnnotation) {
                              const raw_type = p.param.typeAnnotation.typeAnnotation;
                              const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                              p_type = type_string;
                              p_node = parse_type_string(p_type);
                           }
                        }

                        break;
                     }
                  }

                  return {
                     name: p_name,
                     type: p_type,
                     type_node: p_node,
                     is_optional: p_opt
                  };
               });

            break;
         }

         case 'ClassProperty':
         case 'PrivateProperty':
         case 'ClassMethod':
         case 'PrivateMethod': {
            if (
               member.type === 'ClassProperty'
               || member.type === 'ClassMethod'
            ) {
               switch (member.key.type) {
                  case 'Identifier': {
                     member_name = member.key.value;

                     break;
                  }

                  case 'StringLiteral': {
                     member_name = member.key.value;

                     break;
                  }

                  default: {
                     continue;
                  }
               }

               accessibility = member.accessibility ?? 'public';
               is_static = member.isStatic;
               is_override = member.isOverride;
            } else {
               member_name = get_private_name(member.key);
               accessibility = 'private';
               is_static = member.isStatic;
               is_override = member.isOverride || false;
            }

            is_abstract = (member as swc.ClassMethod)?.isAbstract ?? false;
            is_optional = (member as swc.ClassProperty)?.isOptional ?? false;

            if (
               member.type === 'ClassProperty'
               || member.type === 'PrivateProperty'
            ) {
               member_kind = 'property';
               is_readonly = member.readonly ?? false;

               if (member.typeAnnotation) {
                  const raw_type = member.typeAnnotation!.typeAnnotation;
                  const { type_string: ts } = type_node_to_string_unwrapped(visitor, raw_type);

                  type_string = ts;
               }

               if (member.decorators?.length) {
                  start_pos = member.decorators![0]!.span.start;
                  member_decorators = DecoratorParser.extract_raw_decorators(member.decorators, vp_ctx, visitor.file_span_start, visitor.source_map);
               }
            } else {
               member_kind = member.kind === 'method'
                  ? 'method'
                  : 'accessor';

               const fn = member.function;

               if (fn) {
                  if (fn.returnType) {
                     const raw_type = fn.returnType.typeAnnotation;
                     const { type_string: ts, final_node, unwrapped } = type_node_to_string_unwrapped(visitor, raw_type);

                     return_type = ts;
                     is_return_type_guerrero_wrapped = unwrapped;

                     if (
                        final_node.type === 'TsTypeReference'
                        && final_node.typeName.type === 'Identifier'
                     ) {
                        const canonical = visitor.registry.resolve_canonical_identifier(final_node.typeName.value, visitor.file_path);

                        return_type_source_path = canonical.file_path;
                     }
                  }

                  if (fn.decorators?.length) {
                     start_pos = fn.decorators[0]!.span.start;
                     member_decorators = DecoratorParser.extract_raw_decorators(fn.decorators, vp_ctx, visitor.file_span_start, visitor.source_map);
                  }

                  parameters = fn.params
                     .map((p) => {
                        let p_name = 'unknown';
                        let p_type = 'any';
                        let p_opt = false;

                        let p_node: TypeNode = {
                           kind: 'unknown',
                           raw: 'any'
                        };

                        switch (p.pat.type) {
                           case 'Identifier': {
                              p_name = p.pat.value;
                              p_opt = p.pat.optional;

                              // @ts-expect-error
                              if (p.pat.typeAnnotation) {
                                 // @ts-expect-error
                                 const raw_type = p.pat.typeAnnotation.typeAnnotation;
                                 const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                                 p_type = type_string;
                                 p_node = parse_type_string(p_type);
                              }

                              break;
                           }

                           case 'RestElement': {
                              if (p.pat.argument.type === 'Identifier') {
                                 p_name = `...${p.pat.argument.value}`;
                              }

                              if (p.pat.typeAnnotation) {
                                 const raw_type = p.pat.typeAnnotation.typeAnnotation;
                                 const { type_string } = type_node_to_string_unwrapped(visitor, raw_type);

                                 p_type = type_string;
                                 p_node = parse_type_string(p_type);
                              }

                              break;
                           }
                        }

                        return {
                           name: p_name,
                           type: p_type,
                           type_node: p_node,
                           is_optional: p_opt
                        };
                     });
               }
            }

            break;
         }
      }

      if (
         member_name
         && member_kind
      ) {
         const member_desc = visitor.z_$capture_docs
            ? extract_jsdoc_description(visitor.source_code, start_pos - visitor.file_span_start)
            : undefined;

         const unique_key = member_kind === 'constructor'
            ? 'constructor'
            : `${member_kind}::${member_name}`;

         members_registry.set(
            unique_key,
            {
               name: member_name,
               kind: member_kind,
               is_static,
               is_override,
               accessibility,
               is_abstract,
               is_optional,
               is_readonly,
               type: type_string,
               parameters,
               return_type,
               return_type_source_path,
               is_return_type_guerrero_wrapped,
               range: {
                  start: visitor.source_map.get_location(start_pos - visitor.file_span_start),
                  end: visitor.source_map.get_location(member.span.end - visitor.file_span_start)
               },
               start_offset: start_pos - visitor.file_span_start,
               end_offset: member.span.end - visitor.file_span_start,
               description: member_desc,
               decorators: member_decorators
            }
         );
      }
   }

   const metadata_entry: MetadataClassExtracted = {
      class_name,
      properties: [],
      is_reflectable,
      is_exported,
      is_abstract: decl.isAbstract,
      definition_type,
      type_params: type_params.length > 0
         ? type_params
         : undefined,
      extends_type_names: extends_type_names.length > 0
         ? extends_type_names
         : undefined,
      implements_type_names: implements_type_names.length > 0
         ? implements_type_names
         : undefined,
      start_line: class_start_loc.line,
      start_column: class_start_loc.column,
      end_line: class_end_loc.line,
      end_column: class_end_loc.column,
      file_path: visitor.file_path,
      origin: visitor.file_origin,
      alias_for,
      alias_mode,
      validation,
      class_body_start: class_body_start_loc,
      class_body_end: class_body_end_loc,
      class_body_start_offset,
      class_body_end_offset,
      start_offset,
      end_offset,
      extends_clause: extends_clause_range,
      implements_clause: implements_clause_range,
      members: members_registry,
      description,
      decorators,
      imports: visitor.import_map
   };

   if (!visitor.collected_metadata.has(class_name)) {
      visitor.collected_metadata.set(class_name, metadata_entry);
   } else {
      Object.assign(visitor.collected_metadata.get(class_name)!, metadata_entry);
   }

   if (
      alias_for
      && alias_mode !== 'extend'
   ) {
      if (visitor.z_$verbose) {
         visitor.log_fn(`'${class_name}' is substitute alias for '${alias_for}'. skipping props`);
      }

      return decl;
   }

   const previous_class_metadata = visitor.current_class_metadata;
   visitor.current_class_metadata = visitor.collected_metadata.get(class_name)!;

   const schema_props_member = decl.body
      .find(
         (m) => (
            m.type === 'ClassProperty'
            && m.isStatic
            && m.key.type === 'Identifier'
            && m.key.value === 'z_$schema_props'
         )
      );

   if (
      schema_props_member?.type === 'ClassProperty'
      && schema_props_member.value?.type === 'ArrayExpression'
   ) {
      const props = extract_props_from_array_expression(
         schema_props_member.value.elements,
         class_name,
         {
            vp_ctx,
            warn_fn: visitor.warn_fn
         }
      );

      if (props) {
         visitor.current_class_metadata.properties.push(...props);
         visitor.current_class_metadata.has_manual_props = true;
      }
   }

   for (const member of decl.body) {
      if (
         member.type === 'ClassProperty'
         || member.type === 'PrivateProperty'
      ) {
         handle_class_property(visitor, member as (swc.ClassProperty | swc.PrivateProperty));
      }
   }

   visitor.current_class_metadata = previous_class_metadata;

   return decl;
}

export function handle_class_property(
   visitor: ReflectMetadataVisitor,
   //
   prop: swc.ClassProperty | swc.PrivateProperty
): swc.ClassProperty | swc.PrivateProperty {
   if (!visitor.current_class_metadata || prop.isStatic) {
      return prop;
   }

   let property_name = '';

   if (prop.key.type === 'Identifier') {
      property_name = prop.key.value;
   } else if (prop.key.type === 'PrivateName') {
      property_name = get_private_name(prop.key);
   } else {
      return prop;
   }

   if (property_name.startsWith('z_$')) {
      return prop;
   }

   const raw_start_offset = prop.span.start - visitor.file_span_start;
   let effective_start_offset = raw_start_offset;

   const vp_ctx: ValueParserContext = {
      local_constants: visitor.local_constants,
      registry: visitor.registry,
      collected_metadata: visitor.collected_metadata,
      file_path: visitor.file_path,
   };

   const decorators: RawDecorator[] = prop.decorators
      ? DecoratorParser.extract_raw_decorators(
         prop.decorators,
         vp_ctx,
         visitor.file_span_start,
         visitor.source_map
      )
      : [];

   if (
      prop.decorators
      && prop.decorators.length > 0
   ) {
      const first_decorator_start = prop.decorators[0]!.span.start - visitor.file_span_start;

      if (first_decorator_start < effective_start_offset) {
         effective_start_offset = first_decorator_start;
      }
   }

   const start_offset_with_docs = get_start_including_docs(visitor.source_code, effective_start_offset);
   const jsdoc_description = extract_jsdoc_description(visitor.source_code, effective_start_offset);

   if (visitor.current_class_metadata.has_manual_props) {
      const existing_prop_meta = visitor.current_class_metadata.properties
         .find(p => String(p.property_key) === property_name);

      if (
         existing_prop_meta
         && !existing_prop_meta.description
         && jsdoc_description
      ) {
         existing_prop_meta.description = jsdoc_description;
      }

      return prop;
   }

   let type_annotation_node = prop.typeAnnotation?.typeAnnotation;
   let type_string = 'any';
   let is_guerrero_wrapped = false;

   if (type_annotation_node) {
      const decorator = prop.decorators
         ?.find((d) => d.expression.type === 'CallExpression'
            && d.expression.callee.type === 'Identifier'
            && d.expression.callee.value === 'ReflectProperty'
         );

      let is_optional_from_ast = prop.isOptional
         || false;

      if (type_annotation_node.type === 'TsUnionType') {
         const non_null_types = type_annotation_node.types
            .filter((t) => {
               if (
                  t.type === 'TsKeywordType'
                  && (
                     t.kind === 'null'
                     || t.kind === 'undefined'
                  )
               ) {
                  is_optional_from_ast = true;

                  return false;
               }

               return true;
            });

         if (non_null_types.length === 1) {
            type_annotation_node = non_null_types[0]!;
         }
      }

      const { type_string: ts, unwrapped } = type_node_to_string_unwrapped(visitor, type_annotation_node);
      type_string = ts;
      is_guerrero_wrapped = unwrapped;

      if (visitor.z_$verbose) {
         visitor.log_fn(`  --- property '${visitor.current_class_metadata.class_name}.${property_name}' -> raw type from source: '${type_string}'`);
      }

      let optional_metadata: Partial<MetadataProperty> = {};

      switch (true) {
         case (
            !!decorator
            && decorator.expression.type === 'CallExpression'
            && decorator.expression.arguments.length > 0
            && decorator.expression.arguments[0]?.expression.type === 'ObjectExpression'
         ): {
               optional_metadata = DecoratorParser.extract_property_options(
                  decorator.expression.arguments[0].expression,
                  property_name,
                  visitor.current_class_metadata,
                  vp_ctx
               );

               break;
            }

         // TODO: differences with loose and strict mode?
         case (!!prop.value): {
            try {
               optional_metadata.default_value = ValueParser.parse(prop.value, vp_ctx);
            } catch (e) {
               if (
                  prop.value.type === 'NewExpression'
                  || prop.value.type === 'CallExpression'
               ) {
                  if (prop.value.type === 'NewExpression') {
                     const new_expr = prop.value as swc.NewExpression;
                     let callee_name = '';

                     if (new_expr.callee.type === 'Identifier') {
                        callee_name = new_expr.callee.value;
                     }

                     if (callee_name) {
                        const callee_meta = visitor.registry.get_class_metadata(callee_name, undefined, visitor.file_path);

                        if (
                           callee_meta
                           && callee_meta.is_reflectable
                        ) {
                           if (
                              !new_expr.arguments
                              || new_expr.arguments.length < 2
                           ) {
                              throw new Error(`cannot instantiate reflectable struct '${callee_name}' without at least 'buffer' and 'byte_offset' arguments. found in property '${property_name}' of class '${visitor.current_class_metadata!.class_name}'`);
                           }
                        } else if (is_guerrero_marker_type(visitor, callee_name)) {
                           throw new Error(`cannot use 'new' with a guerrero marker type like '${callee_name}'. use native js types for local state. found in property '${property_name}' of class '${visitor.current_class_metadata!.class_name}'`);
                        }
                     }
                  }

                  if (is_guerrero_wrapped) {
                     throw new Error(`guerrero managed properties cannot have complex initializers like 'new' or function calls. found in property '${property_name}' of class '${visitor.current_class_metadata!.class_name}'`);
                  }

                  if (visitor.z_$verbose) {
                     visitor.log_fn(`   property '${visitor.current_class_metadata!.class_name}.${property_name}' -> ignoring complex initializer (treated as standard js property)`);
                  }

                  return prop;
               } else if (
                  visitor.z_$capture_docs
                  || visitor.current_class_metadata!.validation === 'loose'
               ) {
                  // implicit reflection
               } else {
                  throw new Error(`error parsing default value for property '${property_name}' in class '${visitor.current_class_metadata!.class_name}': ${(e as Error).message}`, { cause: e });
               }
            }

            break;
         }
      }

      const existing_idx = visitor.current_class_metadata.properties
         .findIndex((p) => String(p.property_key) === property_name);

      const prop_order = existing_idx >= 0
         ? visitor.current_class_metadata.properties[existing_idx]!.order
         : visitor.current_class_metadata.properties.length;

      const start_loc = visitor.source_map.get_location(start_offset_with_docs);
      const end_loc = visitor.source_map.get_location(prop.span.end - visitor.file_span_start);
      const end_offset = prop.span.end - visitor.file_span_start;

      const final_prop_metadata: MetadataProperty = {
         property_key: property_name,
         order: prop_order,
         type: type_string,
         start_line: start_loc.line,
         start_column: start_loc.column,
         end_line: end_loc.line,
         end_column: end_loc.column,
         start_offset: start_offset_with_docs,
         end_offset,
         ...optional_metadata,
         description: optional_metadata.description ?? jsdoc_description,
         read_only: (prop as swc.ClassProperty | swc.PrivateProperty).readonly
            || optional_metadata.read_only,
         is_optional: is_optional_from_ast,
         is_guerrero_wrapped: is_guerrero_wrapped,
         type_node: parse_type_string(type_string),
         decorators,
         is_override: prop.isOverride || false
      };

      if (existing_idx >= 0) {
         visitor.current_class_metadata.properties[existing_idx] = final_prop_metadata;
      } else {
         visitor.current_class_metadata.properties.push(final_prop_metadata);
      }
   }

   return prop;
}