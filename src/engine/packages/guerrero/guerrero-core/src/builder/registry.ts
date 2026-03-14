'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/builder/registry.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

import * as swc from '@swc/core/index';

import { default_logger } from '@eldritch-engine/logger-core/logger';

import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';
import type { MetadataClassExtracted, SchemaLayout, RegistryRequest, FunctionMetadata, InterfaceMetadata, TypeAliasMetadata, ConstantMetadata } from '@eldritch-engine/type-utils/guerrero/index';

import type { IBuildTimeRegistry, TypeIdentifier, DistributedEnumBucket } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';
import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';
import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';

import { ImportVisitor } from '@self/builder/visitors/import_visitor';
import { BuilderMiddlewareScannerVisitor } from '@self/builder/visitors/middleware_scanner';
import { resolve_type_marker_recursive_sync, map_dist_to_src, SWC_PARSER_OPTIONS } from '@self/builder/utils';

import { ReflectMetadataVisitor } from '@self/visitors/reflect_metadata_visitor';
import { SchemaLayoutCalculator } from '@self/layout/calculator';

import { find_source_files_recursive, normalize_path } from '@eldritch-engine/utils/misc';
import { ENV } from '@eldritch-engine/utils/env';

export class BuildTimeRegistry implements IBuildTimeRegistry {
   readonly project_root_path: string;
   readonly source_roots: readonly string[];
   readonly package_paths_map: Map<string, string>;

   calculator!: SchemaLayoutCalculator;
   resolver!: ITypeResolver;

   readonly asts = new Map<string, swc.Module>();

   readonly import_maps = new Map<string, Map<string, ImportInfo>>();

   readonly metadata = new Map<string, Map<string, MetadataClassExtracted>>();
   readonly functions = new Map<string, Map<string, FunctionMetadata>>();
   readonly interfaces = new Map<string, Map<string, InterfaceMetadata>>();
   readonly type_aliases = new Map<string, Map<string, TypeAliasMetadata>>();
   readonly constants = new Map<string, Map<string, ConstantMetadata>>();

   readonly layouts = new Map<string, Map<string, SchemaLayout>>();
   readonly aliases = new Map<string, Map<string, string>>();
   readonly enum_definitions = new Map<string, Map<string, Map<string, number>>>();
   readonly abstract_implementations = new Map<string, Map<string, TypeIdentifier[]>>();

   readonly tddi_marker_cache = new Map<string, boolean>();
   readonly file_origins = new Map<string, FileOrigin>();
   readonly registry_requests = new Map<string, RegistryRequest[]>();

   readonly distributed_enums = new Map<string, DistributedEnumBucket>();
   readonly distributed_definitions = new Map<string, string>();

   readonly generated_internal_views = new Map<
      string,
      {
         code: string;
         imports: Set<TypeIdentifier>;
         internal_dependencies?: Set<string>;
      }
   >();

   readonly resolved_import_paths = new Map<string, string>();

   constructor(
      project_root_path: string,
      source_roots?: readonly string[],
      package_paths_map?: Map<string, string>
   ) {
      this.project_root_path = normalize_path(project_root_path);
      this.source_roots = source_roots ?? [normalize_path(path.join(project_root_path, 'src'))];
      this.package_paths_map = package_paths_map ?? new Map();
   }

   register_distributed_enum_member(aggregator_name: string, canonical_key: string): void {
      let bucket = this.distributed_enums.get(aggregator_name);

      if (!bucket) {
         bucket = {
            name: aggregator_name,
            members: new Set()
         };
         this.distributed_enums.set(aggregator_name, bucket);
      }

      bucket.members.add(canonical_key);
   }

   mark_enum_as_distributed(file_path: string, enum_name: string, aggregator_name: string): void {
      const id = `${normalize_path(file_path)}::${enum_name}`;
      this.distributed_definitions.set(id, aggregator_name);
   }

   resolve_import_path_to_absolute(import_path: string): string {
      if (this.resolved_import_paths.has(import_path)) {
         return this.resolved_import_paths.get(import_path)!;
      }

      if (import_path.startsWith('.')) {
         return normalize_path(import_path);
      }

      if (this.package_paths_map.size > 0) {
         for (const [pkg_name, pkg_root] of this.package_paths_map) {
            if (import_path === pkg_name) {
               return normalize_path(path.join(pkg_root, 'src'));
            }

            if (import_path.startsWith(pkg_name + '/')) {
               const subpath = import_path.slice(pkg_name.length + 1);
               return normalize_path(path.join(pkg_root, 'src', subpath));
            }
         }
      }

      return import_path;
   }

   z_$populate_import_resolution_map(source_files: string[]): void {
      this.resolved_import_paths.clear();

      const sorted_packages = [...this.package_paths_map.entries()]
         .sort((a, b) => b[1].length - a[1].length);

      for (const file_path of source_files) {
         const normalized_file_path = normalize_path(file_path);

         for (const [pkg_name, pkg_root] of sorted_packages) {
            const pkg_src_root = normalize_path(path.join(pkg_root, 'src'));

            if (normalized_file_path.startsWith(pkg_src_root)) {
               const relative_from_src = normalized_file_path.slice(pkg_src_root.length);

               const clean_relative = relative_from_src.startsWith('/')
                  ? relative_from_src.slice(1)
                  : relative_from_src;

               const ext = path.extname(clean_relative);
               const name_no_ext = clean_relative.slice(0, -ext.length);
               const import_path = `${pkg_name}/${name_no_ext}`;

               this.resolved_import_paths.set(import_path, normalized_file_path);

               if (name_no_ext === 'index') {
                  this.resolved_import_paths.set(pkg_name, normalized_file_path);
               }

               break;
            }
         }
      }
   }

   async analyze_project(
      options: {
         verbose?: boolean,
         guerrero_internal_views_path?: string,
         scope_to_dirs?: readonly string[];
         files_to_analyze?: readonly string[];
         exclude_tests?: boolean;
         capture_docs?: boolean;
         builder_middlewares?: IBuilderMiddleware[];
      }
   ): Promise<void> {
      const logger = default_logger.get_namespaced_logger('<namespace>');

      const { verbose = false, guerrero_internal_views_path, scope_to_dirs, files_to_analyze, exclude_tests, capture_docs, builder_middlewares = [] } = options;

      let source_files: string[];

      if (files_to_analyze) {
         source_files = [...new Set(files_to_analyze.map(normalize_path))];

         if (verbose) {
            logger.info(`analyzing ${source_files.length} source files from discovered dependency graph...`);
         }
      } else {
         const dirs_to_scan = scope_to_dirs ?? this.source_roots;
         const source_files_promises = dirs_to_scan.map(dir => find_source_files_recursive(dir, ['.ts', '.tsx']));
         const source_files_nested = await Promise.all(source_files_promises);

         source_files = [...new Set(source_files_nested.flat().map(normalize_path))];

         if (verbose) {
            logger.info(`analyzing ${source_files.length} source files from ${dirs_to_scan.length} scoped root(s)...`);
         }
      }

      this.z_$populate_import_resolution_map(source_files);

      const absolute_internal_views_path = guerrero_internal_views_path
         ? normalize_path(path.resolve(this.project_root_path, guerrero_internal_views_path))
         : null;

      for (const file_path of source_files) {
         const normalized_file_path = normalize_path(file_path);

         if (exclude_tests) {
            if (
               normalized_file_path.includes('/tests/')
               || normalized_file_path.endsWith('.test.ts')
            ) {
               continue;
            }
         }

         if (normalized_file_path === absolute_internal_views_path) {
            if (verbose) {
               logger.debug(`skipping analysis of generated file: ${normalized_file_path}`);
            }

            continue;
         }

         try {
            const code = await fs.readFile(file_path, 'utf-8');

            if (code.includes('\0')) {
               logger.critical(`detected null bytes in file '${file_path}'. this indicates a file write race condition`);

               process.exit(1);
            }

            const ast = await swc.parse(code, SWC_PARSER_OPTIONS);

            this.asts.set(normalized_file_path, ast);

            const import_visitor = new ImportVisitor();
            import_visitor.visitModule(ast);

            await this.z_$resolve_imports(import_visitor, file_path);
            this.import_maps.set(normalized_file_path, import_visitor.imports_map);

            let origin: FileOrigin;

            switch (true) {
               case (
                  absolute_internal_views_path
                  && normalized_file_path === absolute_internal_views_path
               ): {
                     origin = FileOrigin.Generated;

                     break;
                  }

               case (normalized_file_path.startsWith(normalize_path(this.source_roots[0]!))): {
                  origin = FileOrigin.User;

                  break;
               }

               default: {
                  origin = FileOrigin.Engine;

                  break;
               }
            }

            this.file_origins.set(normalized_file_path, origin);

            if (builder_middlewares.length > 0) {
               const scanner = new BuilderMiddlewareScannerVisitor(
                  this,
                  builder_middlewares,
                  normalized_file_path,
                  import_visitor.imports_map
               );

               scanner.visitModule(ast);
            }

            const metadata_visitor = new ReflectMetadataVisitor(
               code,
               import_visitor.imports_map,
               normalized_file_path,
               (message: string) => console.warn(`warning in ${file_path}: ${message}`),
               (message: string) => { logger.trace(message); },
               verbose,
               origin,
               this,
               capture_docs
            );

            metadata_visitor.visitModule(ast);

            const collected_aliases_in_file = metadata_visitor.get_collected_aliases();

            for (const [alias_name, target_type] of collected_aliases_in_file) {
               this.register_type_alias(alias_name, target_type, normalized_file_path);

               if (verbose) {
                  logger.info(`registered type alias in ${path.relative(this.project_root_path, normalized_file_path)}: '${alias_name}' -> '${target_type}'`);
               }
            }

            const collected_requests = metadata_visitor.get_collected_requests();

            if (collected_requests.length > 0) {
               this.registry_requests.set(normalized_file_path, collected_requests);
            }

            const collected_metadata_in_file = metadata_visitor.get_collected_metadata();

            let reflectable_in_file = 0;
            let enums_in_file = 0;

            if (!this.metadata.has(normalized_file_path)) {
               this.metadata.set(normalized_file_path, new Map());
            }

            const file_metadata_map = this.metadata.get(normalized_file_path)!;

            for (const [class_name, new_metadata] of collected_metadata_in_file) {
               file_metadata_map.set(class_name, new_metadata);

               if (new_metadata.is_reflectable) {
                  reflectable_in_file++;
               } else if (new_metadata.definition_type === 'enum') {
                  enums_in_file++;
               }

               if (
                  new_metadata.definition_type === 'enum'
                  && new_metadata.enum_members
               ) {
                  if (!this.enum_definitions.has(normalized_file_path)) {
                     this.enum_definitions.set(normalized_file_path, new Map());
                  }

                  const file_enums = this.enum_definitions.get(normalized_file_path)!;
                  const member_map = new Map<string, number>();

                  for (const member of new_metadata.enum_members) {
                     member_map.set(member.name, member.value);
                  }

                  file_enums.set(class_name, member_map);
               }
            }

            const collected_type_aliases = metadata_visitor.collected_type_aliases;

            if (collected_type_aliases.length > 0) {
               if (!this.type_aliases.has(normalized_file_path)) {
                  this.type_aliases.set(normalized_file_path, new Map());
               }

               const file_aliases = this.type_aliases.get(normalized_file_path)!;

               for (const alias of collected_type_aliases) {
                  file_aliases.set(alias.name, alias);
               }
            }

            const docs = metadata_visitor.get_collected_docs();

            if (docs.functions.length > 0) {
               const map = new Map();

               for (const c of docs.functions) {
                  map.set(c.name, c);
               }

               this.functions.set(normalized_file_path, map);
            }

            if (docs.interfaces.length > 0) {
               const map = new Map();

               for (const c of docs.interfaces) {
                  map.set(c.name, c);
               }

               this.interfaces.set(normalized_file_path, map);
            }

            if (docs.constants.length > 0) {
               const map = new Map();

               for (const c of docs.constants) {
                  map.set(c.name, c);
               }

               this.constants.set(normalized_file_path, map);
            }

            if (
               verbose
               && (
                  reflectable_in_file > 0
                  || enums_in_file > 0
               )
            ) {
               logger.info(`processed '${path.relative(this.project_root_path, file_path)}': found ${reflectable_in_file} reflectable(s), ${enums_in_file} enum(s)`);
            }
         } catch (e) {
            throw new Error(`failed to analyze file ${file_path}`, { cause: e });
         }
      }

      for (const [file_path, file_meta] of this.metadata) {
         for (const metadata of file_meta.values()) {
            if (metadata.alias_for) {
               this.register_type_alias(metadata.class_name, metadata.alias_for, file_path);

               if (verbose) {
                  logger.info(`registered decorator alias in ${path.relative(this.project_root_path, file_path)}: '${metadata.class_name}' -> '${metadata.alias_for}'`);
               }
            }
         }
      }

      this.abstract_implementations.clear();

      const abstract_classes = new Map<string, Set<string>>();

      for (const [file_path, file_meta] of this.metadata.entries()) {
         for (const [class_name, meta] of file_meta.entries()) {
            if (
               meta.is_abstract
               && meta.definition_type === 'struct'
            ) {
               if (!abstract_classes.has(file_path)) {
                  abstract_classes.set(file_path, new Set());

                  this.abstract_implementations.set(file_path, new Map());
               }

               abstract_classes.get(file_path)!.add(class_name);

               this.abstract_implementations.get(file_path)!.set(class_name, []);
            }
         }
      }

      for (const [child_file_path, file_meta] of this.metadata.entries()) {
         for (const [child_key, meta] of file_meta.entries()) {
            const parents = [
               ...(meta.extends_type_names ?? []),
               ...(meta.implements_type_names ?? [])
            ];

            if (parents.length === 0) {
               continue;
            }

            const queue = [
               ...parents
                  .map((p) => ({
                     name: p,
                     context: child_file_path
                  }))
            ];

            const visited_ancestors = new Set<string>();

            while (queue.length > 0) {
               const { name: parent_name, context: current_context_path } = queue.shift()!;

               const resolved_parent = this.resolve_canonical_identifier(parent_name, current_context_path);
               const parent_uid = `${resolved_parent.file_path}::${resolved_parent.name}`;

               if (visited_ancestors.has(parent_uid)) {
                  continue;
               }

               visited_ancestors.add(parent_uid);

               const parent_file_abstracts = abstract_classes.get(resolved_parent.file_path);

               if (
                  parent_file_abstracts
                  && parent_file_abstracts.has(resolved_parent.name)
               ) {
                  const impls_map = this.abstract_implementations.get(resolved_parent.file_path)!;
                  const impls_list = impls_map.get(resolved_parent.name)!;

                  const exists = impls_list
                     .some((id) => id.file_path === child_file_path
                        && id.name === child_key);

                  if (
                     !exists
                     && !child_file_path.endsWith('.bench.ts')
                     && !child_file_path.endsWith('.test.ts')
                  ) {
                     impls_list.push({
                        file_path: child_file_path,
                        name: child_key
                     });
                  }
               }

               const parent_meta = this.get_class_metadata(resolved_parent.name, resolved_parent.file_path);

               if (parent_meta) {
                  const next_parents = [
                     ...(parent_meta.extends_type_names ?? []),
                     ...(parent_meta.implements_type_names ?? [])
                  ];

                  for (const np of next_parents) {
                     queue.push({
                        name: np,
                        context: resolved_parent.file_path
                     });
                  }
               }
            }
         }
      }

      for (const file_map of this.abstract_implementations.values()) {
         for (const list of file_map.values()) {
            list.sort((a, b) => {
               if (a.file_path !== b.file_path) {
                  return (a.file_path < b.file_path)
                     ? -1
                     : 1;
               }

               return (a.name < b.name)
                  ? -1 : (a.name > b.name)
                     ? 1 : 0;
            });
         }
      }

      let total_reflectable_found = 0;
      let total_enums_found = 0;

      for (const file_meta of this.metadata.values()) {
         for (const meta of file_meta.values()) {
            if (meta.is_reflectable) {
               total_reflectable_found++;
            } else if (meta.definition_type === 'enum') {
               total_enums_found++;
            }
         }
      }

      logger.info(`analysis complete. found ${total_reflectable_found} reflectable classes and ${total_enums_found} enums`);
   }

   async ensure_all_layouts_calculated(): Promise<void> {
      await this.calculator.execute_pipeline();

      /*
      for (const [file_path, file_meta] of this.metadata) {
         for (const class_name of file_meta.keys()) {
            this.get_schema_layout(class_name, file_path);
         }
      }
      */
   }

   reset_generated_state(): void {
      this.generated_internal_views.clear();

      this.layouts.set('__generated__', new Map());
   }

   async z_$resolve_imports(
      visitor: ImportVisitor,
      file_path: string
   ): Promise<void> {
      const resolution_promises = visitor.imports.map(
         async (imp) => {
            try {
               const resolved = require.resolve(
                  imp.source_path,
                  {
                     paths: [
                        path.dirname(file_path),
                        ...this.source_roots,
                        this.project_root_path,
                     ]
                  }
               );

               if (path.isAbsolute(resolved)) {
                  imp.resolved_path = normalize_path(resolved);
                  imp.resolved_source_path = normalize_path(map_dist_to_src(resolved));
               } else {
                  // builtin module or unresolved path
                  imp.resolved_path = resolved;
                  imp.resolved_source_path = resolved;
               }
            } catch (e) {
               if (imp.source_path.startsWith('.')) {
                  console.warn(`could not resolve import '${imp.source_path}' in '${file_path}'`);
               }
            }
         }
      );

      await Promise.all(resolution_promises);
   }

   resolve_canonical_identifier(
      name: string,
      context_file_path: string,
      visited_files: Set<string> = new Set()
   ): TypeIdentifier {
      if (!context_file_path) {
         console.error(`attempted to use resolve_canonical_identifier without a file context for type '${name}'`);

         return {
            file_path: '',
            name
         };
      }

      const normalized_context_path = normalize_path(context_file_path);

      if (visited_files.has(`${normalized_context_path}::${name}`)) {
         return {
            file_path: normalized_context_path,
            name
         };
      }

      visited_files.add(`${normalized_context_path}::${name}`);

      if (
         name.includes('<')
         || name.includes('[')
      ) {
         return {
            file_path: normalized_context_path,
            name
         };
      }

      const import_map = this.import_maps.get(normalized_context_path);

      if (import_map) {
         const import_info = import_map.get(name);

         if (import_info) {
            const original_name = import_info.named_imports
               .find(i => i.local_name === name)?.original_name
               ?? name;

            if (
               import_info.resolved_source_path
               && path.isAbsolute(import_info.resolved_source_path)
            ) {
               const target_file = import_info.resolved_source_path;

               if (!this.metadata.get(target_file)?.has(original_name)) {
                  return this.resolve_canonical_identifier(original_name, target_file, visited_files);
               }

               return {
                  file_path: target_file,
                  name: original_name
               };
            }
         }
      }

      return {
         file_path: normalized_context_path,
         name
      };
   }

   resolve_canonical_name(
      name: string,
      context_file_path: string
   ): string {
      const id = this.resolve_canonical_identifier(name, context_file_path);

      return id.name;
   }

   find_local_name_for_type(
      canonical_name: string,
      canonical_file_path: string,
      context_file_path: string
   ): string | undefined {
      const normalized_context = normalize_path(context_file_path);
      const normalized_target_path = normalize_path(canonical_file_path);

      const import_map = this.import_maps.get(normalized_context);

      if (!import_map) {
         return;
      }

      for (const [local_name, info] of import_map) {
         if (info.resolved_source_path === normalized_target_path) {
            const named = info.named_imports.find(ni => ni.local_name === local_name);

            if (
               named
               && named.original_name === canonical_name
            ) {
               return local_name;
            }

            if (
               info.default_import?.local_name === local_name
               && canonical_name === 'default'
            ) {
               return local_name;
            }
         }
      }

      return;
   }

   get_file_origin(
      file_path: string
   ): FileOrigin | undefined {
      return this.file_origins.get(normalize_path(file_path));
   }

   get_type_origin(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): FileOrigin | undefined {
      const resolved = explicit_path
         ? {
            file_path: normalize_path(explicit_path),
            name
         }
         : this.resolve_canonical_identifier(name, context_path!);

      return this.file_origins.get(resolved.file_path);
   }

   get_class_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): MetadataClassExtracted | undefined {
      if (name.startsWith('___intr_')) {
         return;
      }

      const resolved = explicit_path
         ? {
            file_path: normalize_path(explicit_path),
            name
         }
         : this.resolve_canonical_identifier(name, context_path!);

      return this.metadata.get(resolved.file_path)?.get(resolved.name);
   }

   get_interface_metadata(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): InterfaceMetadata | undefined {
      const resolved = explicit_path
         ? {
            file_path: normalize_path(explicit_path),
            name
         }
         : this.resolve_canonical_identifier(name, context_path!);

      return this.interfaces.get(resolved.file_path)?.get(resolved.name);
   }

   get_schema_layout(
      name: string,
      explicit_path?: string,
      context_path?: string
   ): SchemaLayout | undefined {
      if (name.startsWith('___intr_')) {
         return this.layouts.get('__generated__')?.get(name);
      }

      const resolved = explicit_path
         ? {
            file_path: normalize_path(explicit_path),
            name
         }
         : this.resolve_canonical_identifier(name, context_path ?? '');

      if (ENV.VERBOSE_BUILDTIME) {
         console.log(`${name} -> ${resolved.name} :: ${resolved.file_path}`);
      }

      if (resolved.file_path === '') {
         for (const file_layouts of this.layouts.values()) {
            if (file_layouts.has(resolved.name)) {
               console.error(`attempted to get '${resolved.name}' without a path in get_schema_layout`);

               return file_layouts.get(resolved.name);
            }
         }

         return;
      }

      const file_layouts = this.layouts.get(resolved.file_path);

      if (
         file_layouts
         && file_layouts.has(resolved.name)
      ) {
         const l = file_layouts.get(resolved.name)!;

         if (ENV.VERBOSE_BUILDTIME) {
            console.log(`${resolved.name} size=${l.total_size} props=${l.properties.length}`);
         }

         return l;
      }

      const metadata = this.get_class_metadata(resolved.name, resolved.file_path);

      if (metadata) {
         if (
            metadata.alias_for
            && metadata.alias_mode !== 'extend'
         ) {
            const resolved_alias = this.resolver.resolve(metadata.alias_for, false, undefined, metadata.file_path);

            if (resolved_alias.schema_layout) {
               const alias_schema = {
                  ...resolved_alias.schema_layout,
                  class_name: resolved.name
               };

               this.store_layout(resolved.name, resolved.file_path, alias_schema);

               return alias_schema;
            }
            return;
         }

         const layout = this.calculator.calculate_schema_layout(resolved.name, metadata);

         if (layout.total_size !== -1) {
            this.store_layout(resolved.name, resolved.file_path, layout);
         }

         return layout;
      }

      return;
   }

   get_type_alias_metadata(
      name: string,
      context_path: string
   ): TypeAliasMetadata | undefined {
      const id = this.resolve_canonical_identifier(name, context_path);

      return this.type_aliases.get(id.file_path)?.get(id.name);
   }

   store_layout(
      name: string,
      file_path: string,
      layout: SchemaLayout
   ) {
      if (!this.layouts.has(file_path)) {
         this.layouts.set(file_path, new Map());
      }

      if (ENV.VERBOSE_BUILDTIME) {
         const old = this.layouts.get(file_path)!.get(name);

         if (old) {
            console.log(`${name} (props: ${old.properties.length}) -> (props: ${layout.properties.length})`);
         } else {
            console.log(`${name} (props: ${layout.properties.length})`);
         }
      }

      this.layouts.get(file_path)!.set(name, layout);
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

   is_tddi_marker(
      type_name: string,
      import_info: ImportInfo,
      marker_key: string
   ): boolean {
      const cache_key = `${type_name}:${import_info.resolved_source_path}:${marker_key}`;

      if (this.tddi_marker_cache.has(cache_key)) {
         return this.tddi_marker_cache.get(cache_key)!;
      }

      if (!import_info.resolved_source_path) {
         this.tddi_marker_cache.set(cache_key, false);

         return false;
      }

      let source_file_ast = this.asts.get(import_info.resolved_source_path);

      if (!source_file_ast) {
         try {
            source_file_ast = swc.parseSync(readFileSync(import_info.resolved_source_path, 'utf-8'), SWC_PARSER_OPTIONS);

            this.asts.set(import_info.resolved_source_path, source_file_ast);
         } catch (e) {
            // ignore
         }
      }

      if (!source_file_ast) {
         console.warn(`ast not found for type marker check: ${import_info.resolved_source_path}`);

         this.tddi_marker_cache.set(cache_key, false);

         return false;
      }

      const import_resolver = (
         name_to_resolve: string,
         from_file_path: string
      ): [string, swc.Module, string] | undefined => {
         const import_map = this.import_maps.get(from_file_path);

         if (!import_map) {
            return;
         }

         const found_import = import_map?.get(name_to_resolve);

         if (found_import?.resolved_source_path) {
            const next_ast = this.asts.get(found_import.resolved_source_path);

            if (next_ast) {
               const original_name = found_import.named_imports.find(i => i.local_name === name_to_resolve)?.original_name ?? name_to_resolve;

               return [original_name, next_ast, found_import.resolved_source_path];
            }
         }

         const current_ast = this.asts.get(from_file_path);

         return current_ast
            ? [
               name_to_resolve,
               current_ast,
               from_file_path
            ]
            : undefined;
      };

      const original_name = import_info.named_imports
         .find(i => i.local_name === type_name)?.original_name
         ?? type_name;

      const result = resolve_type_marker_recursive_sync(
         original_name,
         source_file_ast,
         import_info.resolved_source_path,
         import_resolver,
         marker_key
      );

      this.tddi_marker_cache.set(cache_key, result);

      return result;
   }

   resolve_type_definition(
      name: string,
      context_file_path: string
   ): swc.TsType | undefined {
      const id = this.resolve_canonical_identifier(name, context_file_path);
      const ast = this.asts.get(id.file_path);

      if (!ast) {
         return;
      }

      for (const item of ast.body) {
         switch (true) {
            case (
               item.type === 'ExportDeclaration'
               && item.declaration.type === 'TsTypeAliasDeclaration'
               && item.declaration.id.value === id.name
            ): {
                  return item.declaration.typeAnnotation;
               }

            case (
               item.type === 'TsTypeAliasDeclaration'
               && item.id.value === id.name
            ): {
                  return item.typeAnnotation;
               }
         }
      }

      return;
   }
}