'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/guerrero/codegen.ts
 */

import type { SchemaLayout, MetadataClassExtracted, PropertyLayout, MetadataProperty, UnionVariantMetadata, BinaryTypeInfo } from '@self/guerrero/index';
import type { TypeNode } from '@self/guerrero/parser';

import type { IBuildTimeRegistry } from '@self/builder/registry';
import type { ITypeResolver } from '@self/builder/resolver';
import type { FileOrigin } from '@self/builder/origin';

/** */
export type CodegenMiddlewareTypes = keyof Omit<ICodegenMiddleware,
   'get_required_imports'
   | 'get_required_class_imports'
   | 'on_schema_calc'
   | 'on_after_schema_calc'
   | 'on_generate_methods'
   | 'on_generate_static_methods'
   | 'generate_schema_property_extension'
   | 'generate_class_fields'
   | 'generate_constructor_extensions'
>;

/**
 * an interface for middleware that can inject code into the code generation process
 *
 * this allows external systems (like an ecs) to hook into property accessors without modifying the core strategy logic
 */
export interface ICodegenMiddleware {
   /**
    * returns a set of imports required by the code injected by this middleware for a specific property
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   get_required_imports(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): Set<string>;

   /**
    * returns a set of imports required by the code injected by this middleware at the class level
    * 
    * @param strategy - the calling strategy instance
    * @param layout - the full schema layout of the class
    * @param class_name - the name of the class
    */
   get_required_class_imports?(
      strategy: ICodegenStrategy,
      //
      layout: SchemaLayout,
      class_name: string
   ): Set<string>;

   /**
    * allows middleware to intercept and mutate the property metadata before the binary schema is calculated
    *
    * this is useful for injecting "virtual" properties that should be handled by the standard codegen pipeline
    *
    * @param strategy - the calling strategy instance
    * @param class_name - the name of the class being calculated
    * @param properties - the array of property metadata (mutable)
    * @param metadata - the full class metadata for context
    */
   on_schema_calc?(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      properties: MetadataProperty[],
      metadata: MetadataClassExtracted
   ): void;

   /**
    * a validation hook called after the full binary layout (offsets, size, alignment) has been calculated
    *
    * throw an error here to fail the build if the layout doesn't meet specific requirements
    */
   on_after_schema_calc?(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      layout: SchemaLayout,
      metadata: MetadataClassExtracted
   ): void;

   /**
    * allows middleware to inject entirely new instance methods into the generated class
    *
    * @returns a string containing one or more method definitions
    */
   on_generate_methods?(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      layout: SchemaLayout,
      metadata: MetadataClassExtracted
   ): string | undefined;

   /**
    * allows middleware to inject new static methods or properties into the generated class
    *
    * @returns a string containing one or more static member definitions
    */
   on_generate_static_methods?(
      strategy: ICodegenStrategy,
      //
      class_name: string,
      layout: SchemaLayout,
      metadata: MetadataClassExtracted
   ): string | undefined;

   /**
    * generates a string of code to be injected directly into the `z_$schema.properties` object literal
    * 
    * this is useful for runtime reflection tools that need access to information not normally present in the binary schema
    * 
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_schema_property_extension?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * allows middleware to inject arbitrary fields into the generated class body
    * 
    * @param strategy - the calling strategy instance
    * @param layout - the full schema layout of the class
    * @param class_name - the name of the class
    */
   generate_class_fields?(
      strategy: ICodegenStrategy,
      //
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates parts of the constructor for the class
    *
    * @returns an object containing strings for constructor parameters, 'this' assignments, and injected properties (fields)
    */
   generate_constructor_extensions?(
      strategy: ICodegenStrategy,
      //
      layout: SchemaLayout,
      class_name: string
   ): {
      constructor_params?: string;
      this_assignments?: string;
      injected_properties?: string;
   } | undefined;

   /**
    * generates code to be injected at the very beginning of a getter
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_getter_start?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected after the getter's internal safety checks
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_getter_after_safety_check?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected once the value is resolved but before it's returned
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_getter_before_return?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected at the very beginning of a setter
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_setter_start?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected at the end of a safety check
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_setter_after_safety_check?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected right before being assigned a value
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_setter_before_assignment?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates code to be injected at the very end of a setter (after the value has been set)
    *
    * @param strategy - the calling strategy instance
    * @param layout - the layout of the property being generated
    * @param class_name - the name of the class
    */
   generate_setter_end?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;
}

export interface IPropertyCodegen {
   /**
    * checks if this generator recognizes a specific type node structure
    * 
    * used during the layout calculation phase to delegate binary info calculation
    * 
    * @param strategy - the calling strategy instance
    * @param node - the ast node of the type being analyzed
    * @param context_file_path - optional file path context for type resolution
    */
   can_handle_type_node?(
      strategy: ICodegenStrategy,
      //
      node: TypeNode,
      context_file_path?: string
   ): boolean;

   /**
    * calculates the binary layout information (size, alignment, etc.) for a specific type node
    * 
    * @param strategy - the calling strategy instance
    * @param resolver - the type resolver instance (for resolving subtypes)
    * @param node - the ast node of the type
    * @param prop_metadata - optional property metadata
    * @param context_file_path - the file path context for resolving relative imports
    */
   calculate_binary_info?(
      strategy: ICodegenStrategy,
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo;

   /**
    * determines if this generator can handle the given property layout
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    */
   can_handle(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): boolean;

   /**
    * generates the typescript code for the property's getter
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    */
   generate_getter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string;

   /**
    * generates the typescript code for the property's setter
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns an empty string if the property is read-only
    */
   generate_setter(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string;

   /**
    * declares the names of types that need to be imported for this property to function
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    */
   get_required_imports(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): Set<string>;

   /**
    * generates any necessary helper classes or functions that should be included at the top of the generated file
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param generated_helpers - a set containing the names of helpers already generated in the current file, to prevent duplication
    */
   generate_helpers?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      generated_helpers: Set<string>
   ): string;

   /**
    * generates the typescript code for a private field used to cache the view for this property
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    *
    * @returns a string containing the private field declaration, or null/empty if not needed
    */
   generate_private_view_field?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined;

   /**
    * generates the typescript code for a private static field required by this property
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    *
    * @returns a string containing the private static field declaration, or null/empty if not needed
    */
   generate_private_static_field?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout
   ): string | undefined;

   /**
    * generates a code snippet that contributes to a class-level hash function
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string of code that calculates and combines the hash of this property
    */
   generate_hash_statement?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates a code snippet that contributes to a class-level equality check
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string of code that compares this property against another instance
    */
   generate_equals_statement?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates getter and setter for the raw control block pointer of a dynamic property
    *
    * this is for advanced, low-level manipulation and data swapping
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string containing the get/set accessor code for the pointer, or null/empty if not applicable
    */
   generate_pointer_accessors?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates the line of code to free this specific property, if applicable
    *
    * @param strategy - for recursive propgen
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string containing the free statement(s), or nothing if no explicit free is needed for this property type
    */
   generate_free_statement?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * (for union variants)
    *
    * generates the code for a `case` block within a union getter's switch statement
    *
    * @param strategy - for recursive propgen
    * @param variant - metadata for a single variant within a union type
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string containing the union getter case or nothing if there is no unions for the property
    */
   generate_union_getter_case?(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * (for union variants)
    *
    * generates the code for an `if/else if` block within a union setter
    *
    * @param strategy - for recursive propgen
    * @param variant - metadata for a single variant within a union type
    * @param property_layout - the layout information for the property
    * @param class_name - the name of the parent class being generated
    *
    * @returns a string containing the union setter case or nothing if there is no unions for the property
    */
   generate_union_setter_case?(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout,
      class_name: string
   ): string | undefined;

   /**
    * (for union variants)
    *
    * generates the code for a `case` block within a union's `free()` method's switch statement
    *
    * @param strategy - for recursive propgen
    * @param variant - metadata for a single variant within a union type
    * @param property_layout - the layout information for the property
    *
    * @returns a string containing the union setter case or nothing if there is no unions for the property
    */
   generate_union_free_case?(
      strategy: ICodegenStrategy,
      //
      variant: UnionVariantMetadata,
      property_layout: PropertyLayout
   ): string | undefined;

   /**
    * a check similar to can_handle, but for determining if a propgen can create a full, standalone IView class for a given type
    *
    * this is primarily for collection types
    */
   can_handle_as_standalone?(
      type_node: TypeNode
   ): boolean;

   /**
    * generates the code for a self-contained, IView-compliant class that represents the given type_node
    */
   generate_standalone_view_class?(
      strategy: ICodegenStrategy,
      //
      type_node: TypeNode,
      class_name: string,
      options?: {
         use_deep_equality?: boolean;
      }
   ): {
      code: string;
      imports: Set<string>;
      schema: SchemaLayout;
      internal_dependencies: Set<string>;
   };

   /**
    * generates parts of the constructor for the class
    *
    * @returns an object containing strings for constructor parameters, 'this' assignments, and injected properties
    */
   generate_constructor_extensions?(
      strategy: ICodegenStrategy,
      //
      property_layout: PropertyLayout,
      class_name: string
   ): {
      constructor_params?: string;
      this_assignments?: string;
      injected_properties?: string;
   } | undefined;

   /**
    * generates a string of code to be injected directly into the `z_$schema.properties` object literal
    * 
    * allows propgens to act as middleware for schema generation
    */
   generate_schema_property_extension?(
      strategy: ICodegenStrategy,
      //
      layout: PropertyLayout,
      class_name: string
   ): string | undefined;
}

export interface ICodegenStrategy {
   readonly generates_iview: boolean;
   readonly generates_abstract_registries?: boolean;

   propgens: IPropertyCodegen[];
   middlewares: ICodegenMiddleware[];

   project_root_path: string;
   guerrero_internal_views_path?: string;
   combined_import_map?: ReadonlyMap<string, string>;

   registry: IBuildTimeRegistry;
   resolver: ITypeResolver;

   alias_cache: Map<string, string>;

   current_file_internal_imports?: Set<string>;
   current_file_origin?: FileOrigin;
   current_file_path?: string;

   /**
    * the absolute path of the file currently being generated or transformed
    *
    * used to determine if a type is local to the current scope
    */
   transformation_context_path?: string;

   file_local_imports: Set<string>;

   /**
    * attempts to delegate the calculation of binary type info to a matching propgen
    * 
    * @param node - the ast node of the type
    * @param resolver - the resolver instance
    * @param prop_metadata - optional property metadata
    * @param context_file_path - file path context
    */
   get_binary_info_for_node(
      resolver: ITypeResolver,
      //
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo | undefined;

   /**
    * transforms the source code of a file, replacing guerrero-managed classes with their generated implementations
    *
    * @param metadata - a map of class names to their extracted metadata
    * @param source_code - the original source code string
    * @param file_path - the absolute path to the file being transformed
    */
   transform_source_code(
      metadata: ReadonlyMap<string, MetadataClassExtracted>,
      source_code: string,
      file_path: string
   ): Promise<{
      code: string;
      imports: Set<string>;
      internal_imports: Set<string>;
   }>;

   /**
    * recursively generates (or retrieves from a cache) a complete IView class and its schema for a given complex type string
    *
    * @param type_string - the type to generate a view for
    * @param context_path - optional absolute file path to use as context for resolving the type
    * @param options - configuration options for the generation
    *
    * @returns the generated class name and its schema
    */
   get_or_generate_view_and_schema_for_type(
      type_string: string,
      context_path?: string,
      options?: {
         use_deep_equality?: boolean;
      }
   ): {
      class_name: string;
      schema: SchemaLayout;
   };

   /**
    * retrieves the map of import names to package paths required by this strategy's runtime skeletons
    */
   get_import_map(): ReadonlyMap<string, string>;

   /**
    * generates a consistent, unique alias for a user-defined type when referenced from an internally generated view
    *
    * @param type_name - the original name of the user-defined type
    * @param context_path - optional absolute file path to use as context for resolving the type
    */
   get_alias_for_user_type(
      type_name: string,
      context_path?: string
   ): string | undefined;

   /**
    * gets the variable name for the abstract registry
    *
    * @param type_name - the original name of the user-defined type
    */
   get_abstract_registry_var_name(type_name: string): string;

   /**
    * gets the appropriate type name to use in generated code, handling aliases for internal views
    *
    * @param type_name - the original name of the type
    * @param context_path - optional absolute file path to use as context for resolving the type
    */
   get_type_name_for_codegen(
      type_name: string,
      context_path?: string
   ): string;

   /**
    * constructs a map of user-defined type names to their sanitized aliases for a given type string
    *
    * this is used to generate deterministic, unique names for internal helper views
    *
    * @param type_string - the guerrero type string to analyze
    */
   get_user_type_name_map_for_sanitization(
      type_string: string
   ): Map<string, string>;

   /**
    * generates the boilerplate constructor for the IView class
    *
    * @param layout - the schema layout for the class being generated
    * @param metadata - the extracted metadata for the class
    * @param extensions - an object containing additional code snippets to inject into the constructor
    * @param parent_class_name - the name of the parent class, if any
    *
    * @returns the constructor code string
    */
   generate_constructor_code(
      layout: SchemaLayout,
      metadata: MetadataClassExtracted,
      extensions?: {
         constructor_params: string;
         this_assignments: string;
         injected_properties: string;
      },
      parent_class_name?: string
   ): string;

   /**
    * generates the body of the method to initialize default values, if any
    *
    * @param layout - the schema layout
    * @param class_name - the name of the class being generated
    *
    * @returns the method code string, or null if no defaults are present
    */
   generate_initialize_defaults_method_code?(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates the body of the free method by iterating over properties
    *
    * @param layout - the schema layout
    * @param class_name - the name of the class being generated
    *
    * @returns the free method code string, or null if no freeing is needed
    */
   generate_free_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates the body of the copy_from method
    *
    * @param layout - the schema layout
    *
    * @returns the copy_from method code string
    */
   generate_copy_from_method_code(
      layout: SchemaLayout
   ): string;

   /**
    * generates the body of the hash method
    *
    * @param layout - the schema layout
    * @param class_name - the name of the parent class being generated
    *
    * @returns the hash method code string, or null if no hashable properties exist
    */
   generate_hash_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates the body of the equals method
    *
    * @param layout - the schema layout
    * @param class_name - the name of the parent class being generated
    *
    * @returns the equals method code string, or null if no comparable properties exist
    */
   generate_equals_method_code(
      layout: SchemaLayout,
      class_name: string
   ): string | undefined;

   /**
    * generates the string representation of a default value for the given property layout
    *
    * @param value - the default value to stringify
    * @param layout - the property layout context
    * @param collected_imports - optional set to collect required identifiers for imports
    */
   generate_default_value_string(
      value: any,
      layout: PropertyLayout,
      collected_imports?: Set<string>
   ): string;

   /**
    * resolves a type alias to its final target type string
    *
    * @param type_string - the type string to resolve
    * @param context_path - optional absolute file path to use as context for resolving the type
    */
   resolve_fully_qualified_type(
      type_string: string,
      context_path?: string
   ): string;

   /**
    * helper to generate middleware code for whichever type
    *
    * @param type - the codegen middleware type
    * @param layout - the property layout
    * @param class_name - the class name
    */
   generate_middleware_from_type(
      type: CodegenMiddlewareTypes,
      layout: PropertyLayout,
      class_name: string
   ): string;

   /**
    * helper to generate schema extensions from all middlewares and propgens
    *
    * @param layout - the property layout
    * @param class_name - the class name
    */
   generate_schema_extensions(
      layout: PropertyLayout,
      class_name: string
   ): string;

   /**
    * Generates a complete view class definition string from a schema layout
    *
    * this method orchestrates the generation of fields, accessors, constructor, and methods
    *
    * @param schema - the schema layout defining the class structure
    * @param class_name - the name of the class to generate
    * @param options - optional configuration
    */
   generate_view_class(
      schema: SchemaLayout,
      class_name: string,
      options?: {
         implements?: string[];
      }
   ): {
      code: string;
      imports: Set<string>;
      internal_dependencies: Set<string>;
   };
}