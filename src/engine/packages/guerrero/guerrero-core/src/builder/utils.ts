'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/utils.ts
 */

import { default as path } from 'node:path';

import * as swc from '@swc/core/index';

export const SWC_PARSER_OPTIONS: swc.ParseOptions = {
   syntax: 'typescript',
   tsx: false,
   decorators: true,
   dynamicImport: true,
};

export function find_exported_type_annotation(
   ast: swc.Module,
   //
   type_name: string
): swc.TsType | undefined {
   for (const item of ast.body) {
      if (
         item.type === 'ExportDeclaration'
         && item.declaration.type === 'TsTypeAliasDeclaration'
         && item.declaration.id.value === type_name
      ) {
         return item.declaration.typeAnnotation;
      }
   }

   return;
}

export function has_marker_property_literal(
   type_ann: swc.TsType,
   //
   marker_key: string
): boolean {
   if (type_ann.type !== 'TsTypeLiteral') {
      return false;
   }

   for (const member of type_ann.members) {
      if (
         member.type === 'TsPropertySignature'
         && member.key.type === 'Identifier'
         && member.key.value === marker_key
         && member.typeAnnotation?.typeAnnotation.type === 'TsLiteralType'
         && member.typeAnnotation.typeAnnotation.literal.type === 'BooleanLiteral'
         && member.typeAnnotation.typeAnnotation.literal.value === true
      ) {
         return true;
      }
   }

   return false;
}

export function get_referenced_type_name(
   type_ann: swc.TsType
): string | undefined {
   if (
      type_ann.type === 'TsTypeReference'
      && type_ann.typeName.type === 'Identifier'
   ) {
      return type_ann.typeName.value;
   }

   return;
}

export async function resolve_type_marker_recursive(
   type_name_to_check: string,
   source_ast: swc.Module,
   current_file_path: string,
   import_resolver: (
      name_to_resolve: string,
      from_file_path: string
   ) => Promise<[string, swc.Module, string] | undefined>,
   marker_key: string,
   visited_aliases: Set<string> = new Set()
): Promise<boolean> {
   const visited_key = `${current_file_path}:${type_name_to_check}`;

   if (visited_aliases.has(visited_key)) {
      return false;
   }

   visited_aliases.add(visited_key);

   let type_ann: swc.TsType | undefined;

   for (const item of source_ast.body) {
      if (
         item.type === 'ExportDeclaration'
         && item.declaration.type === 'TsTypeAliasDeclaration'
         && item.declaration.id.value === type_name_to_check
      ) {
         type_ann = item.declaration.typeAnnotation;
         break;
      }
   }

   if (!type_ann) {
      return false;
   }

   const check_node = async (node: swc.TsType): Promise<boolean> => {
      if (node.type === 'TsTypeLiteral') {
         for (const member of node.members) {
            if (
               member.type === 'TsPropertySignature'
               && member.key.type === 'Identifier'
               && member.key.value === marker_key
               && member.typeAnnotation?.typeAnnotation.type === 'TsLiteralType'
               && member.typeAnnotation.typeAnnotation.literal.type === 'BooleanLiteral'
               && member.typeAnnotation.typeAnnotation.literal.value === true
            ) {
               return true;
            }
         }
      }

      if (node.type === 'TsUnionType' || node.type === 'TsIntersectionType') {
         for (const variant of node.types) {
            if (await check_node(variant)) {
               return true;
            }
         }
      }

      if (node.type === 'TsParenthesizedType') {
         return await check_node(node.typeAnnotation);
      }

      let referenced_name: string | undefined;
      if (
         node.type === 'TsTypeReference'
         && node.typeName.type === 'Identifier'
      ) {
         referenced_name = node.typeName.value;
      }

      if (referenced_name) {
         const resolution = await import_resolver(referenced_name, current_file_path);

         if (resolution) {
            const [next_type_name, next_ast, next_file_path] = resolution;

            return await resolve_type_marker_recursive(
               next_type_name,
               next_ast,
               next_file_path,
               import_resolver,
               marker_key,
               visited_aliases
            );
         }
      }

      return false;
   };

   return await check_node(type_ann);
}

export function resolve_type_marker_recursive_sync(
   type_name_to_check: string,
   source_ast: swc.Module,
   current_file_path: string,
   import_resolver: (
      name_to_resolve: string,
      from_file_path: string
   ) => [string, swc.Module, string] | undefined,
   marker_key: string,
   visited_aliases: Set<string> = new Set()
): boolean {
   const visited_key = `${current_file_path}:${type_name_to_check}`;

   if (visited_aliases.has(visited_key)) {
      return false;
   }

   visited_aliases.add(visited_key);

   const type_ann = find_exported_type_annotation(source_ast, type_name_to_check);

   if (!type_ann) {
      return false;
   }

   const check_node = (node: swc.TsType): boolean => {
      if (has_marker_property_literal(node, marker_key)) {
         return true;
      }

      if (
         node.type === 'TsUnionType'
         || node.type === 'TsIntersectionType'
      ) {
         for (const variant of node.types) {
            if (check_node(variant)) {
               return true;
            }
         }
      }

      if (node.type === 'TsParenthesizedType') {
         return check_node(node.typeAnnotation);
      }

      const referenced_name = get_referenced_type_name(node);

      if (referenced_name) {
         const resolution = import_resolver(referenced_name, current_file_path);

         if (resolution) {
            const [next_type_name, next_ast, next_file_path] = resolution;

            return resolve_type_marker_recursive_sync(
               next_type_name,
               next_ast,
               next_file_path,
               import_resolver,
               marker_key,
               visited_aliases
            );
         }
      }

      return false;
   };

   return check_node(type_ann);
}

export function map_dist_to_src(resolved_path: string): string {
   const dist_segment = path.sep + 'dist' + path.sep;

   if (resolved_path.indexOf(dist_segment) > -1) {
      const src_path = resolved_path.replace(dist_segment, path.sep + 'src' + path.sep);

      if (
         src_path.endsWith('.js')
         || src_path.endsWith('.d.ts')
      ) {
         return src_path.replace(/\.(js|d\.ts)$/, '.ts');
      }

      return src_path;
   }

   return resolved_path;
}