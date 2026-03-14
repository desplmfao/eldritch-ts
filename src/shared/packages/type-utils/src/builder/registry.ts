'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/builder/registry.ts
 */

import type * as swc from '@swc/core/index';

import type { MetadataClassExtracted, SchemaLayout, RegistryRequest, FunctionMetadata, InterfaceMetadata, TypeAliasMetadata, ConstantMetadata } from '@self/guerrero/index';
import type { ImportInfo } from '@self/tddi/index';

import { MockTypeResolver, type ITypeResolver } from '@self/builder/resolver';
import type { FileOrigin } from '@self/builder/origin';
import type { IBuilderMiddleware } from '@self/builder/middleware';

/**
 * represents a unique identifier for a type within the project
 *
 * composed of the absolute file path and the exported name
 */
export interface TypeIdentifier {
   /** */
   file_path: string;
   /** */
   name: string;
}

export interface DistributedEnumBucket {
   /** the name of the monolithic enum to generate */
   name: string;

   /**
    * the set of all unique member keys found across the project
    *
    * keys are typically sanitized strings containing the source path and member name
    */
   members: Set<string>;
}

/**
 * an interface defining the contract for a build-time registry that provides access to reflection metadata and calculated schema layouts for the entire project
 *
 * this is used by various build tools to resolve types and dependencies without creating circular package dependencies
 */
export interface IBuildTimeRegistry {
   /** */
   resolver: ITypeResolver;

   /** the root path of the project being analyzed */
   readonly project_root_path: string;
   /** */
   readonly source_roots: readonly string[];

   /** */
   readonly asts: Map<string, swc.Module>;

   /** a map of package names to their absolute root paths, used for resolving imports */
   readonly package_paths_map: Map<string, string>;

   /** maps file path -> import info map (local name -> info) */
   readonly import_maps: Map<string, Map<string, ImportInfo>>;

   /** maps file path -> class name -> metadata */
   readonly metadata: Map<string, Map<string, MetadataClassExtracted>>;

   /** maps file path -> function name -> metadata */
   readonly functions: Map<string, Map<string, FunctionMetadata>>;

   /** maps file path -> interface name -> metadata */
   readonly interfaces: Map<string, Map<string, InterfaceMetadata>>;

   /** maps file path -> alias name -> metadata */
   readonly type_aliases: Map<string, Map<string, TypeAliasMetadata>>;

   /** maps file path -> constant name -> metadata */
   readonly constants: Map<string, Map<string, ConstantMetadata>>;

   /** maps file path -> class name -> schema layout */
   readonly layouts: Map<string, Map<string, SchemaLayout>>;

   /** maps file path -> alias name -> target type string */
   readonly aliases: Map<string, Map<string, string>>;

   /** maps file path -> enum name -> (member name -> value) */
   readonly enum_definitions: Map<string, Map<string, Map<string, number>>>;

   /** maps file path (of abstract base) -> abstract class name -> list of concrete implementations */
   readonly abstract_implementations: Map<string, Map<string, TypeIdentifier[]>>;

   /** cache for tddi marker resolution checks */
   readonly tddi_marker_cache: Map<string, boolean>;

   /** maps file path to file origin type */
   readonly file_origins: Map<string, FileOrigin>;

   /**
    * maps a file path to a list of registry request markers found within it
    *
    * these requests indicate where `define_abstract_registry()` calls need to be replaced
    */
   readonly registry_requests: Map<string, RegistryRequest[]>;

   /**
    * stores the buckets for distributed enums
    * key: the generated enum name (e.g. 'GeneratedStates')
    */
   readonly distributed_enums: Map<string, DistributedEnumBucket>;

   /**
    * tracks which local enum definitions are part of a distributed enum system.
    * this allows the transformer to know which 'export enum X {}' blocks to delete ("zombify").
    * 
    * key: canonical identifier (file_path::EnumName)
    * value: the name of the distributed bucket it belongs to (e.g. 'GeneratedStates')
    */
   readonly distributed_definitions: Map<string, string>;

   /**
    * registers a member to a distributed enum bucket
    *
    * @param aggregator_name - the name of the target monolithic enum (e.g. "GeneratedStates")
    * @param canonical_key - the unique key for the member (e.g. "src_game_states__GameState__Menu")
    */
   register_distributed_enum_member(aggregator_name: string, canonical_key: string): void;

   /**
    * marks a specific local enum definition as being part of a distributed system
    *
    * @param file_path - absolute path to the file defining the enum
    * @param enum_name - the local name of the enum
    * @param aggregator_name - the name of the distributed bucket
    */
   mark_enum_as_distributed(file_path: string, enum_name: string, aggregator_name: string): void;

   /**
    * a map of generated internal view class names to their source code and import dependencies
    *
    * this is populated during the build analysis phase
    *
    * internal views are generated on demand and stored flatly because they are unique by definition
    */
   readonly generated_internal_views: Map<
      string,
      {
         code: string;
         /**
          * strict set of type identifiers required by this view
          * 
          * storing full identifiers instead of just strings prevents ambiguity between local names, aliased names, and original names
          */
         imports: Set<TypeIdentifier>;
         internal_dependencies?: Set<string>;
      }
   >;

   /**
    * analyzes all source files within the configured scope to build a comprehensive, project-wide metadata registry
    *
    * @param options configuration for the analysis pass
    */
   analyze_project(
      options: {
         /** */
         verbose?: boolean;
         /** */
         guerrero_internal_views_path?: string;
         /** */
         scope_to_dirs?: readonly string[];
         /** */
         files_to_analyze?: readonly string[];
         /** */
         exclude_tests?: boolean;
         /** if true, the analysis will capture metadata for all exported symbols (functions, interfaces, etc.) for documentation purposes */
         capture_docs?: boolean;
         /** custom middleware for distributed enum detection and other build time logic */
         builder_middlewares?: IBuilderMiddleware[];
      }
   ): Promise<void>;

   /**
    * forces calculation of schema layouts for all registered reflectable classes
    * 
    * this effectively "warms up" the registry, resolving all types and dependencies ahead of time
    */
   ensure_all_layouts_calculated(): Promise<void>;

   /**
    * clears all generated internal views and layouts
    * 
    * used when switching strategies in a shared registry environment
    */
   reset_generated_state(): void;

   /**
    * retrieves the raw extracted metadata for a given class name
    *
    * @param name the name of the class
    * @param explicit_path optional absolute file path where the class is defined. if provided, lookup is direct
    * @param context_path optional absolute file path of the file requesting the metadata. used to resolve `name` if `explicit_path` is omitted
    *
    * @returns the extracted metadata, or undefined if not found
    */
   get_class_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): MetadataClassExtracted | undefined;

   /**
    * retrieves the raw extracted metadata for a given interface name
    *
    * @param name the name of the interface
    * @param explicit_path optional absolute file path where the interface is defined
    * @param context_path optional absolute file path of the file requesting the metadata
    */
   get_interface_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): InterfaceMetadata | undefined;

   /**
    * retrieves a pre-calculated or on-demand calculated schema layout for a given type name
    *
    * @param name the name of the user-defined type
    * @param explicit_path optional absolute file path where the type is defined
    * @param context_path optional absolute file path of the file requesting the layout
    *
    * @returns the schema layout
    */
   get_schema_layout(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): SchemaLayout | undefined;

   /**
    * registers a type alias
    *
    * @param alias_name the name of the alias
    * @param target_type_string the type string the alias expands to
    * @param file_path the file where this alias is defined
    */
   register_type_alias(
      alias_name: string,
      target_type_string: string,
      file_path: string
   ): void;

   /**
    * retrieves the target type string for a given alias name
    *
    * @param alias_name the name of the alias
    * @param file_path the file where the alias is being used
    *
    * @returns the target type string
    */
   get_type_alias_target(
      alias_name: string,
      file_path: string
   ): string | undefined;

   /**
    * retrieves the full metadata for a type alias, including generic parameters
    *
    * @param name the name of the type alias
    * @param context_path context file path
    */
   get_type_alias_metadata(
      name: string,
      context_path: string
   ): TypeAliasMetadata | undefined;

   /**
    * checks if a given type has a specific marker property by analyzing its source ast
    *
    * @param type_name the local name of the type to check
    * @param import_info the import information for this type
    * @param marker_key the name of the special property that identifies the marker
    */
   is_tddi_marker(
      type_name: string,
      import_info: ImportInfo,
      marker_key: string
   ): boolean;

   /**
    * retrieves the origin category of a file path
    *
    * @param file_path the absolute, normalized path of the file
    *
    * @returns the file's origin, or undefined if the file was not part of the analysis
    */
   get_file_origin(
      file_path: string
   ): FileOrigin | undefined;

   /**
    * retrieves the origin category of a type by its name
    *
    * @param name the name of the class or enum
    * @param explicit_path optional absolute file path
    * @param context_path optional context file path
    *
    * @returns the type's origin, or undefined if the type was not found in the metadata
    */
   get_type_origin(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): FileOrigin | undefined;

   /**
    * resolves a package import string to an absolute file path based on the registry's package map
    *
    * if the import path does not match a known package, it is returned as-is
    *
    * @param import_path the import string to resolve
    */
   resolve_import_path_to_absolute(
      import_path: string
   ): string;

   /**
    * resolves a local identifier to its canonical file location and original name based on the file context
    *
    * if the identifier is imported, it resolves to the original name of the export in the source file
    * if it's local, it returns the name and the context file path
    *
    * @param name the identifier name to resolve
    * @param context_file_path the absolute path of the file where the identifier is used
    */
   resolve_canonical_identifier(
      name: string,
      context_file_path: string
   ): TypeIdentifier;

   /**
    * finds the local identifier name used in 'context_file_path' that refers to the type defined by 'canonical_name' in 'canonical_file_path'
    *
    * this handles imports (renamed or not)
    * 
    * @returns the local name if found, or undefined
    */
   find_local_name_for_type(
      canonical_name: string,
      canonical_file_path: string,
      context_file_path: string
   ): string | undefined;

   /**
    * attempts to resolve an identifier to its actual type definition node (swc.TsType)
    * 
    * handles project-wide lookups for type aliases
    */
   resolve_type_definition(
      name: string,
      context_file_path: string
   ): swc.TsType | undefined;

   /**
    * stores a calculated schema layout in the registry
    * 
    * @param name the name of the type
    * @param file_path the file path where the type is defined
    * @param layout the calculated schema layout
    */
   store_layout(
      name: string,
      file_path: string,
      layout: SchemaLayout
   ): void;
}

/** a mock implementation of IBuildTimeRegistry for testing purposes */
export class MockBuildTimeRegistry implements IBuildTimeRegistry {
   package_paths_map = new Map<string, string>();
   abstract_implementations = new Map<string, Map<string, TypeIdentifier[]>>();
   registry_requests = new Map<string, RegistryRequest[]>();

   asts = new Map<string, swc.Module>();

   project_root_path: string = '';
   source_roots: readonly string[] = [];
   import_maps = new Map<string, Map<string, ImportInfo>>();

   metadata = new Map<string, Map<string, MetadataClassExtracted>>();
   functions = new Map<string, Map<string, FunctionMetadata>>();
   interfaces = new Map<string, Map<string, InterfaceMetadata>>();
   type_aliases = new Map<string, Map<string, TypeAliasMetadata>>();
   constants = new Map<string, Map<string, ConstantMetadata>>();

   layouts = new Map<string, Map<string, SchemaLayout>>();
   aliases = new Map<string, Map<string, string>>();

   enum_definitions = new Map<string, Map<string, Map<string, number>>>();
   file_origins = new Map<string, FileOrigin>();
   tddi_marker_cache = new Map<string, boolean>();

   distributed_enums = new Map<string, DistributedEnumBucket>();
   distributed_definitions = new Map<string, string>();

   resolver: ITypeResolver = new MockTypeResolver();
   generated_internal_views = new Map<string, { code: string; imports: Set<TypeIdentifier>; }>();

   // TODO: make interface type for this
   calculator?: any;

   analyze_project = async () => { };
   is_tddi_marker = () => false;
   get_file_origin = () => undefined;
   get_type_origin = () => undefined;
   ensure_all_layouts_calculated = async () => { };
   reset_generated_state = () => { };

   register_distributed_enum_member(aggregator_name: string, canonical_key: string): void {
      if (!this.distributed_enums.has(aggregator_name)) {
         this.distributed_enums.set(aggregator_name, {
            name: aggregator_name,
            members: new Set()
         });
      }

      this.distributed_enums.get(aggregator_name)!.members.add(canonical_key);
   }

   mark_enum_as_distributed(file_path: string, enum_name: string, aggregator_name: string): void {
      this.distributed_definitions.set(`${file_path}::${enum_name}`, aggregator_name);
   }

   add_layout(name: string, layout: SchemaLayout) {
      if (!this.layouts.has('mock_file.ts')) {
         this.layouts.set('mock_file.ts', new Map());
      }

      this.layouts.get('mock_file.ts')!.set(name, layout);
   }

   store_layout(
      name: string,
      file_path: string,
      layout: SchemaLayout
   ): void {
      if (!this.layouts.has(file_path)) {
         this.layouts.set(file_path, new Map());
      }

      this.layouts.get(file_path)!.set(name, layout);
   }

   get_class_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ) {
      if (explicit_path) {
         return this.metadata.get(explicit_path)?.get(name);
      }

      for (const map of this.metadata.values()) {
         if (map.has(name)) {
            return map.get(name);
         }
      }

      return;
   }

   get_interface_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): InterfaceMetadata | undefined {
      if (explicit_path) {
         return this.interfaces.get(explicit_path)?.get(name);
      }

      for (const map of this.interfaces.values()) {
         if (map.has(name)) {
            return map.get(name);
         }
      }

      return;
   }

   get_schema_layout(
      name: string,
      explicit_path?: string,
      context_path?: string
   ) {
      const target_path = explicit_path ?? (context_path ? this.resolve_canonical_identifier(name, context_path).file_path : undefined);

      if (target_path) {
         const cached = this.layouts.get(target_path)?.get(name);

         if (
            cached
            && cached.total_size !== -1
         ) {
            return cached;
         }
      }

      const metadata = this.get_class_metadata(name, explicit_path, context_path);

      if (metadata && this.calculator) {
         const layout = this.calculator.calculate_schema_layout(name, metadata);

         if (target_path && layout.total_size !== -1) {
            this.store_layout(name, target_path, layout);
         }

         return layout;
      }

      for (const map of this.layouts.values()) {
         if (map.has(name)) {
            return map.get(name);
         }
      }

      return;
   }

   register_type_alias(
      alias: string,
      target: string,
      file_path: string = 'mock_file.ts'
   ) {
      if (!this.aliases.has(file_path)) {
         this.aliases.set(file_path, new Map());
      }

      this.aliases.get(file_path)!.set(alias, target);
   }

   get_type_alias_target(
      alias: string,
      file_path: string = 'mock_file.ts'
   ) {
      return this.aliases.get(file_path)?.get(alias);
   }

   get_type_alias_metadata(
      name: string,
      context_path: string
   ): TypeAliasMetadata | undefined {
      const id = this.resolve_canonical_identifier(name, context_path);

      return this.type_aliases.get(id.file_path)?.get(id.name);
   }

   resolve_import_path_to_absolute(import_path: string): string {
      return import_path;
   }

   resolve_canonical_identifier(name: string, context_file_path: string): TypeIdentifier {
      return {
         file_path: context_file_path,
         name
      };
   }

   find_local_name_for_type(
      canonical_name: string,
      canonical_file_path: string,
      context_file_path: string
   ): string | undefined {
      return;
   }

   resolve_type_definition(
      name: string,
      context_file_path: string
   ): swc.TsType | undefined {
      return;
   }

   clear() {
      this.layouts.clear();
      this.metadata.clear();
      this.functions.clear();
      this.interfaces.clear();
      this.type_aliases.clear();
      this.constants.clear();
      this.aliases.clear();
      this.enum_definitions.clear();
      this.distributed_enums.clear();
      this.distributed_definitions.clear();
   }
}