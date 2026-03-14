'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/builder/resolver.ts
 */

import type { SchemaLayout, BinaryTypeInfo, MetadataProperty, InterfaceMetadata } from '@self/guerrero/index';
import type { ICodegenStrategy } from '@self/guerrero/codegen';
import type { TypeNode } from '@self/guerrero/parser';

/**
 * a rich, resolved object containing all necessary build-time information about a guerrero type string
 */
export interface ResolvedTypeInfo {
   /** the parsed abstract syntax tree node for the type */
   readonly type_node: TypeNode;
   /** the pre-calculated schema layout if this is a user-defined struct or enum */
   readonly schema_layout?: SchemaLayout;
   /** the raw interface metadata if this type is an interface */
   readonly interface_metadata?: InterfaceMetadata;
   /** the calculated binary characteristics (size, alignment, etc.) */
   readonly binary_type_info: BinaryTypeInfo;
   /** a canonical string representation of the type */
   readonly canonical_string: string;
   /** the absolute file path where this type is defined, if available */
   readonly source_path?: string;
   /** if false, it is a custom user defined struct or enum */
   readonly is_builtin: boolean;
   /** if true, the type has an explicit guerrero brand marker */
   readonly is_branded: boolean;
}

/**
 * the interface for the unified type resolver
 */
export interface ITypeResolver {
   strategy?: ICodegenStrategy;

   /**
    * an optional function to resolve a (potentially mangled) type name to its original name and defining file path
    */
   alias_resolver?: (name: string) => {
      original_name: string;
      file_path: string;
   } | undefined;

   /**
    * resolves a guerrero type string into a rich information object
    *
    * @param type_string the type string to resolve
    * @param is_optional_from_prop indicates if the property was marked with '?'
    * @param prop_metadata optional metadata from the property
    * @param context_file_path optional absolute path of the file where the type string was found
    *
    * @returns a `ResolvedTypeInfo` object
    */
   resolve(
      type_string: string,
      is_optional_from_prop?: boolean,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): ResolvedTypeInfo;
}

/**
 * a mock implementation of ITypeResolver for testing purposes
 */
export class MockTypeResolver implements ITypeResolver {
   alias_resolver?: (name: string) => {
      original_name: string;
      file_path: string;
   } | undefined;

   resolve(
      type_string: string,
      is_optional_from_prop: boolean = false,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): ResolvedTypeInfo {
      return {
         canonical_string: type_string,
         type_node: {
            kind: 'identifier',
            name: type_string
         } as any,
         binary_type_info: {
            size: 0,
            alignment: 1,
            is_optional: is_optional_from_prop
         },
         is_builtin: true,
         is_branded: false
      };
   }
}