'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/tddi/generator.ts
 */

import type * as swc from '@swc/core/index';

import type { ImportInfo, TDDIMetadata } from '@self/tddi/index';
import type { IBuildTimeRegistry } from '@self/builder/registry';

import type { CodeTransformation } from '@eldritch-engine/utils/std/string';

export interface IInjectionGeneratorRegistry {
   /** access to the project-wide build registry for type resolution */
   readonly build_registry?: IBuildTimeRegistry;

   /** global map of symbols to their providing package paths */
   readonly import_map: ReadonlyMap<string, string>;

   get(marker_name: string): IInjectionGenerator | undefined;

   /** 
    * resolves an identifier in a given context to its underlying type definition node
    */
   resolve_type_definition(
      name: string,
      context_file_path: string
   ): swc.TsType | undefined;
}

export interface IInjectionGenerator {
   /** the name of the marker type this generator handles */
   readonly marker_name: string;

   /** generates the metadata object for an injection */
   generate_metadata(
      type_node: swc.TsTypeReference,
      param_index: number,
      import_map: Map<string, ImportInfo>,
      registry: IInjectionGeneratorRegistry,
      context_file_path: string
   ): TDDIMetadata | undefined;

   /** 
    * returns a list of parameter names that this injection requires the caller to provide
    */
   get_required_parameters?(
      metadata: TDDIMetadata
   ): string[];

   /** 
    * generates the runtime code string for the injection object based on the metadata (for method parameters)
    * 
    * required for reflection-based injection
    */
   generate_code?(
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): string;

   /**
    * generates the right-hand side expression for the variable assignment
    *
    * allows nested markers to compose their logic
    */
   generate_expression?(
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): string;

   /** returns a set of local identifier names that need to be imported for the generated code to work */
   get_required_imports(
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): Set<string>;

   /**
    * generates code to initialize a class property
    *
    * returned string should be the body of the initialization logic (e.g. assignments)
    *
    * @param metadata the metadata for the property
    * @param property_name the name of the property being initialized
    */
   generate_property_init_code?(
      metadata: TDDIMetadata,
      property_name: string,
      registry: IInjectionGeneratorRegistry
   ): string;

   /**
    * generates code to free/cleanup a class property
    *
    * @param metadata the metadata for the property
    * @param property_name the name of the property being freed
    */
   generate_property_free_code?(
      metadata: TDDIMetadata,
      property_name: string,
      registry: IInjectionGeneratorRegistry
   ): string;

   /**
    * generates the full statement to inject this dependency inline
    * 
    * this gives the generator full control over the variable declaration, 
    * including access to the variable name
    */
   generate_injection_statement?(
      param_name: string,
      metadata: TDDIMetadata,
      registry: IInjectionGeneratorRegistry
   ): string;

   /**
    * allows the generator to inspect and transform the method body
    * useful for rewriting iterators to callbacks or optimizing usage patterns
    * 
    * @param method_node the AST node of the method being processed
    * @param param_name the name of the parameter corresponding to this injection
    * @param metadata the injection metadata
    * @param source_code the full source code of the file (for extracting ranges)
    * @param registry the generator registry
    * @param ast_start_span the start offset of the file's AST (to calculate absolute positions)
    */
   process_method_body?(
      method_node: swc.ClassMethod,
      param_name: string,
      metadata: TDDIMetadata,
      source_code: string,
      registry: IInjectionGeneratorRegistry,
      ast_start_span: number
   ): CodeTransformation[];
}