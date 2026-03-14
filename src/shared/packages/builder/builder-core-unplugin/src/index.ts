'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/builder/builder-core-unplugin/src/index.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import { createUnplugin } from 'unplugin';
import type { UnpluginBuildContext, UnpluginContext, UnpluginOptions } from 'unplugin';

import * as swc from '@swc/core/index';

import type { MetadataClassExtracted } from '@eldritch-engine/type-utils/guerrero/index';
import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { IInjectionGenerator } from '@eldritch-engine/type-utils/tddi/generator';
import type { IBuilderMiddleware } from '@eldritch-engine/type-utils/builder/middleware';

import { format_content_stack } from '@eldritch-engine/builder-core-ifdef/formatter';
import { REG_EXPS as IFDEF_REG_EXPS, PLUGIN_NAME as IFDEF_PLUGIN_NAME } from '@eldritch-engine/builder-core-ifdef/constants';
import { DirectiveError, type PluginLogicSettings, type WarnCallback } from '@eldritch-engine/builder-core-ifdef/types';
import { parse_ifdef_filter_rules } from '@eldritch-engine/builder-core-ifdef/rules';

import { apply_namespace_transform } from '@eldritch-engine/builder-core-logger-namespace/transform';
import type { PackageInfo } from '@eldritch-engine/builder-core-logger-namespace/types';

import { DEFAULT_LOG_FILTER_DEFAULT_LEVEL } from '@eldritch-engine/builder-core-logger-filter/constants';
import { parse_log_filter_rules } from '@eldritch-engine/builder-core-logger-filter/parser';
import { apply_log_filter_transform } from '@eldritch-engine/builder-core-logger-filter/transform';
import type { LogFilterSettings, LogFilterTransformOptions } from '@eldritch-engine/builder-core-logger-filter/types';

import { apply_tddi_transform } from '@eldritch-engine/builder-core-tddi/transform';
import { TDDI_MARKER_PROP_NAME } from '@eldritch-engine/builder-core-tddi/swc/visitor';

import { apply_distributed_enum_transform } from '@eldritch-engine/builder-core-middleware-runner/transform';

import { TypeParser, stringify_type_node } from '@eldritch-engine/guerrero-core/layout/parser';
import { SchemaLayoutCalculator } from '@eldritch-engine/guerrero-core/layout/calculator';
import { TypeResolver } from '@eldritch-engine/guerrero-core/layout/resolver';

import { ArrayAbstractEmplaceValidator } from '@eldritch-engine/guerrero-core/builder/visitors/validation/array_abstract_emplace';

import { BuildTimeRegistry } from '@eldritch-engine/guerrero-core/builder/registry';
import { generate_internal_views_source, apply_index_accessor_transform } from '@eldritch-engine/guerrero-core/builder/generator';
import { SWC_PARSER_OPTIONS } from '@eldritch-engine/guerrero-core/builder/utils';

import { find_git_root } from '@eldritch-engine/utils/misc';
import { ENV } from '@eldritch-engine/utils/env';

import { ALL_LOG_LEVELS, LOG_LEVEL_HIERARCHY } from '@self/log_levels';

export interface TransformResult {
   code: string;
   map?: unknown;
}

/** settings for the eldritch builder unplugin */
export interface PluginSettings {
   /** enable verbose logging from the plugin and core modules */
   verbose?: boolean;
   /** regular expression to filter files processed by this plugin. defaults to `/\.[jt]sx?/` */
   file_path_filter?: RegExp;

   /** regex for ifdef directives, defaults to triple slash `/// #directive` */
   ifdef_directive_regexp?: RegExp;
   /** replace pruned lines with spaces instead of removing them */
   ifdef_fill_with_spaces?: boolean;
   /** replace pruned lines with comments instead of removing them */
   ifdef_comment_out_lines?: boolean;
   /** prefix for commented out lines if `ifdef_comment_out_lines` is true */
   ifdef_comment_prefix?: string;
   /** variables accessible within ifdef expressions */
   ifdef_variables?: Record<string, unknown>;
   /** a comma-separated string of rules to determine log levels for ifdef compilation */
   ifdef_logger_rules?: string;
   /** the default log level to use for ifdef if no rule matches. defaults to 'warn' */
   ifdef_logger_default_level?: string;
   /** enable strict mode for ifdef expression evaluation */
   ifdef_strict?: boolean;
   /** custom helper functions for ifdef expressions */
   ifdef_expression_helpers?: Record<string, (...args: unknown[]) => unknown>;

   /** set to true to enable automatic logger namespacing using swc */
   logger_namespace_enable_injection?: boolean;

   /** enable compile-time log filtering */
   logger_filter_enable?: boolean;
   /** environment variable name to read log filter rules from */
   logger_filter_rules_env_var?: string;
   /** default log level to apply if no specific rule matches a namespace */
   logger_filter_default_level?: string;
   /** enable verbose logging for the plugin */
   logger_filter_verbose?: boolean;

   /** enable the guerrero code generation step */
   guerrero_enable?: boolean;
   /** a specific codegen strategy to use. if undefined, the original user-defined class is used */
   guerrero_strategy?: ICodegenStrategy;
   /** path to write the shared internal guerrero views file, relative to project root */
   guerrero_internal_views_path?: string;

   /** enable the tddi code generation step */
   tddi_enable?: boolean;
   /** an array of custom injection generator instances to extend the tddi system */
   tddi_custom_generators?: IInjectionGenerator[];
   /** global map of symbols to their providing package paths for TDDI injections */
   tddi_import_map?: Map<string, string>;

   /** an existing registry instance to share state across multiple builds */
   shared_build_registry?: IBuildTimeRegistry;

   /** a callback invoked after the build-time analysis is complete, providing access to the populated registry. */
   on_analysis_complete?: (registry: IBuildTimeRegistry) => void;

   /**
    * a list of source files to scope the build-time analysis to.
    * if not provided, all source roots discovered in the project will be analyzed.
    */
   analysis_scope_files?: string[];

   /**
    * controls the behavior of the guerrero step
    *
    * 'full' runs analysis and transform
    *
    * 'analyze' only collects internal views
    *
    * 'transform' only transforms source code, assuming internal views are already generated
    * 
    * 'read-only' assumes all views and layouts are pre-calculated in the shared registry and will not attempt to generate new ones
    */
   guerrero_build_mode?: 'full' | 'analyze' | 'transform' | 'read-only';

   /**
    * an optional shared cache map to store transformed results promises
    *
    * this prevents re-processing the same file multiple times across different build contexts
    *
    * key: absolute file path, value: Promise<{ code: string, map } | undefined>
    */
   shared_transform_cache?: Map<string, Promise<TransformResult | undefined>>;

   /** a map of package names to their absolute paths, used for resolving imports in the registry */
   package_paths_map?: Map<string, string>;

   /** */
   all_source_roots: string[];

   /** custom middleware for builder logic (e.g. distributed enums) */
   builder_middlewares?: IBuilderMiddleware[];
}

export const DEFAULT_FILE_PATH_REGEX: RegExp = /\.[jt]sx?/;
export const PLUGIN_NAME: string = 'eldritch-builder-core-unplugin';

const package_info_cache = new Map<string, PackageInfo | undefined>();

async function find_package_info(file_path: string): Promise<PackageInfo | undefined> {
   let current_dir = path.dirname(file_path);
   const { root } = path.parse(current_dir);

   while (current_dir !== root) {
      const cached = package_info_cache.get(current_dir);

      if (cached != null) {
         return cached;
      }

      const pkg_json_path = path.join(current_dir, 'package.json');

      try {
         await fs.access(pkg_json_path);

         const content = await fs.readFile(pkg_json_path, 'utf-8');
         const pkg = JSON.parse(content);

         if (pkg.name && typeof pkg.name === 'string') {
            const info: PackageInfo = { name: pkg.name, root_path: current_dir };

            package_info_cache.set(current_dir, info);

            let parent_dir = path.dirname(file_path);

            while (parent_dir.startsWith(current_dir) && parent_dir !== current_dir) {
               if (!package_info_cache.has(parent_dir)) {
                  package_info_cache.set(parent_dir, info);
               }

               parent_dir = path.dirname(parent_dir);
            }

            return info;
         }
      } catch (e) {
         if (e.code !== 'ENOENT') {
            console.warn(`[${PLUGIN_NAME}] warning: error reading/parsing ${pkg_json_path}: ${e.message}`);
         }
      }

      current_dir = path.dirname(current_dir);
   }

   package_info_cache.set(path.dirname(file_path), undefined);

   return;
}

interface LogLevelIfdefRule {
   pattern: RegExp;
   level_numeric: number;
}

function parse_log_level_rules(
   rules_string?: string
): LogLevelIfdefRule[] {
   const rules: LogLevelIfdefRule[] = [];

   if (!rules_string) {
      return rules;
   }

   const parts = rules_string.split(',');

   for (const part of parts) {
      const rule_parts = part.trim().split('=');

      if (rule_parts.length !== 2) {
         console.warn(`[${PLUGIN_NAME}] invalid ifdef log rule: '${part}', skipping`);

         continue;
      }

      const pattern_str = rule_parts[0]!.trim();
      const level_str = rule_parts[1]!.trim().toLowerCase();

      try {
         const regex_match = pattern_str.match(/^\/(.+)\/([gimyus]*)$/);
         const regex = regex_match ? new RegExp(regex_match[1]!, regex_match[2]!) : new RegExp(pattern_str);
         const level_numeric = LOG_LEVEL_HIERARCHY.get(level_str);

         if (level_numeric == null) {
            console.warn(`[${PLUGIN_NAME}] invalid log level '${level_str}' in ifdef rule '${part}', skipping`);

            continue;
         }

         rules.push({
            pattern: regex,
            level_numeric
         });
      } catch (e) {
         console.warn(`[${PLUGIN_NAME}] invalid regex in ifdef log rule '${pattern_str}': ${e.message}, skipping`);
      }
   }

   return rules;
}

function get_ifdef_log_variables(
   package_name: string | undefined,
   rules: LogLevelIfdefRule[],
   default_level_numeric: number
): Record<string, boolean> {
   let effective_level = default_level_numeric;

   if (package_name) {
      for (const rule of rules) {
         if (rule.pattern.test(package_name)) {
            effective_level = rule.level_numeric;

            break;
         }
      }
   }

   const log_vars: Record<string, boolean> = {};

   for (const level_name of ALL_LOG_LEVELS) {
      const var_name = `LOGGER_HAS_${level_name}`;
      const level_numeric = LOG_LEVEL_HIERARCHY.get(level_name.toLowerCase())!;

      log_vars[var_name] = level_numeric >= effective_level;
   }

   return log_vars;
}

const view_write_locks = new Map<string, Promise<void>>();

export const eldritch_builder_unplugin = createUnplugin(
   (options: PluginSettings | undefined): UnpluginOptions => {
      const settings = options ?? {} as PluginSettings;

      const enable_log_filtering: boolean = settings.logger_filter_enable ?? false;
      let parsed_log_filter_settings: LogFilterSettings;

      const enable_namespacing: boolean = settings.logger_namespace_enable_injection ?? true;
      const enable_guerrero: boolean = settings.guerrero_enable ?? true;
      const guerrero_strategy_instance: ICodegenStrategy | undefined = settings.guerrero_strategy;
      const guerrero_internal_views_path: string = settings.guerrero_internal_views_path ?? 'src/__generated__/guerrero_internal.ts';
      const guerrero_build_mode = settings.guerrero_build_mode ?? 'full';

      const enable_tddi: boolean = settings.tddi_enable ?? true;

      const ifdef_default_log_level_numeric = LOG_LEVEL_HIERARCHY.get(settings.ifdef_logger_default_level?.toLowerCase() ?? 'warn') ?? 3;
      const ifdef_log_rules = parse_log_level_rules(settings.ifdef_logger_rules);
      const ifdef_filter_rules = parse_ifdef_filter_rules(ENV.IFDEF_FILTERS);

      const ifdef_logic_settings: PluginLogicSettings = {
         verbose: settings.verbose,
         reg_exp: settings.ifdef_directive_regexp ?? IFDEF_REG_EXPS.triple,
         fill_with_spaces: settings.ifdef_fill_with_spaces,
         comment_out_lines: settings.ifdef_comment_out_lines,
         comment_prefix: settings.ifdef_comment_prefix,
         variables: {
            ...(process.env),
            ...(settings.ifdef_variables ?? {})
         },
         strict: settings.ifdef_strict,
         expression_helpers: settings.ifdef_expression_helpers
      };

      let project_root: string = '';
      let build_time_registry: BuildTimeRegistry | null = null;

      const format_build_error = async (error: Error): Promise<string> => {
         let message = error.message;
         let cause_message = error.cause instanceof Error ? `\n   -> caused by: ${error.cause.message}` : '';

         const location_match = message.match(/in file '([^':]+):(\d+)'/);

         if (location_match) {
            const file_path = location_match[1]!;
            const line_number = Number.parseInt(location_match[2]!, 10);
            message = message.replace(/ in file '.*?'/, '');

            try {
               const file_content = await fs.readFile(file_path, 'utf-8');
               const lines = file_content.split(/\r?\n/);
               const error_line = lines[line_number - 1];

               if (error_line) {
                  return `\
error: ${message}${cause_message}
--> ${file_path}:${line_number}
|
${line_number.toString().padStart(4, ' ')} | ${error_line}
|
`;
               }
            } catch (read_error) {
               // fallback
            }
         }

         return `error: ${message}${cause_message}\n   (could not retrieve source location for context)`;
      };

      return {
         name: PLUGIN_NAME,
         enforce: 'pre',

         async buildStart(this: UnpluginBuildContext) {
            try {
               if (settings.shared_build_registry) {
                  build_time_registry = settings.shared_build_registry as BuildTimeRegistry;
                  project_root = build_time_registry.project_root_path;

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.debug(`[${PLUGIN_NAME}] buildstart: using shared build registry`);
                  }
               } else {
                  project_root = await find_git_root(process.cwd()) ?? process.cwd();

                  if (settings.all_source_roots.length === 0) {
                     console.error(`[${PLUGIN_NAME}] could not locate any source directories. analysis cannot proceed`);

                     process.exit(1);
                  }

                  build_time_registry = new BuildTimeRegistry(project_root, settings.all_source_roots, settings.package_paths_map);
               }

               if (!build_time_registry) {
                  throw new Error('internal error: build_time_registry was not initialized');
               }

               if (!settings.shared_build_registry) {
                  const type_resolver = new TypeResolver(build_time_registry, guerrero_strategy_instance);

                  build_time_registry.resolver = type_resolver;
                  build_time_registry.calculator = new SchemaLayoutCalculator(build_time_registry, type_resolver);
               } else if (guerrero_strategy_instance) {
                  build_time_registry.resolver.strategy = guerrero_strategy_instance;
               }

               if (
                  enable_guerrero
                  && guerrero_strategy_instance
               ) {
                  guerrero_strategy_instance.project_root_path = project_root;
                  guerrero_strategy_instance.guerrero_internal_views_path = guerrero_internal_views_path;
                  guerrero_strategy_instance.registry = build_time_registry;
                  guerrero_strategy_instance.resolver = build_time_registry.resolver;
                  // @ts-expect-error
                  guerrero_strategy_instance.calculator = build_time_registry.calculator;
               } else if (
                  enable_guerrero
                  && !guerrero_strategy_instance
               ) {
                  console.error(`[${PLUGIN_NAME}] guerrero_enable is true, but no guerrero_strategy was provided`);

                  process.exit(1);
               }

               if (!settings.shared_build_registry) {
                  await build_time_registry.analyze_project({
                     verbose: ENV.VERBOSE_BUILDTIME,
                     guerrero_internal_views_path,
                     files_to_analyze: settings.analysis_scope_files,
                     builder_middlewares: settings.builder_middlewares
                  });
               }

               if (enable_log_filtering) {
                  parsed_log_filter_settings = parse_log_filter_rules(ENV.LOGGER_FILTERS, settings.logger_filter_default_level ?? DEFAULT_LOG_FILTER_DEFAULT_LEVEL);

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.debug(`[${PLUGIN_NAME}] log filter rules loaded: ${parsed_log_filter_settings!.rules.length} rules, default level: ${parsed_log_filter_settings!.default_level_numeric}`);
                  }
               }

               if (
                  enable_guerrero
                  && guerrero_strategy_instance
                  && guerrero_build_mode === 'full'
                  && build_time_registry
               ) {
                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`[${PLUGIN_NAME}] buildstart: running legacy full mode logic...`);
                  }

                  await build_time_registry.ensure_all_layouts_calculated();

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`[${PLUGIN_NAME}] buildstart: schema layout calculation complete`);
                     console.log(`[${PLUGIN_NAME}] buildstart: pre-generating all internal guerrero views...`);
                  }

                  const visited_types = new Set<string>();

                  const generate_views_for_type = (type_string: string, context_path?: string) => {
                     if (visited_types.has(type_string)) {
                        return;
                     }
                     visited_types.add(type_string);

                     try {
                        const node = new TypeParser(type_string).parse();

                        const visit = (n: TypeNode) => {
                           const propgen_for_node = guerrero_strategy_instance!.propgens.find(p => p.can_handle_as_standalone?.(n));

                           if (propgen_for_node) {
                              if (ENV.VERBOSE_BUILDTIME) {
                                 console.debug(`[builder-core-unplugin] pre-generating internal view for '${stringify_type_node(n)}'`);
                              }

                              guerrero_strategy_instance!.get_or_generate_view_and_schema_for_type(
                                 stringify_type_node(n),
                                 context_path,
                                 undefined
                              );

                              guerrero_strategy_instance!.get_or_generate_view_and_schema_for_type(
                                 stringify_type_node(n),
                                 context_path,
                                 { use_deep_equality: true }
                              );
                           }

                           if ('element_type' in n && n.element_type) {
                              visit(n.element_type as TypeNode);
                           }

                           if ('element_types' in n && Array.isArray(n.element_types)) {
                              for (const element of n.element_types) {
                                 visit(element as TypeNode);
                              }
                           }

                           if ('key_type' in n && n.key_type) {
                              visit(n.key_type as TypeNode);
                           }

                           if ('value_type' in n && n.value_type) {
                              visit(n.value_type as TypeNode);
                           }

                           if ('variants' in n && n.variants) {
                              for (const variant of (n.variants as TypeNode[])) {
                                 visit(variant);
                              }
                           }
                        };

                        visit(node);
                     } catch (e) {
                        // ignore
                     }
                  };

                  for (const [, file_meta] of build_time_registry.metadata) {
                     for (const metadata of file_meta.values()) {
                        if (metadata.is_reflectable) {
                           guerrero_strategy_instance.transformation_context_path = metadata.file_path;
                           guerrero_strategy_instance.current_file_path = metadata.file_path;
                           guerrero_strategy_instance.current_file_origin = metadata.origin;

                           for (const prop_meta of metadata.properties) {
                              generate_views_for_type(prop_meta.type, metadata.file_path);
                           }
                        }

                        if (metadata.alias_for) {
                           guerrero_strategy_instance.transformation_context_path = metadata.file_path;
                           guerrero_strategy_instance.current_file_path = metadata.file_path;
                           guerrero_strategy_instance.current_file_origin = metadata.origin;

                           generate_views_for_type(metadata.alias_for, metadata.file_path);
                        }
                     }
                  }

                  guerrero_strategy_instance.current_file_path = undefined;
                  guerrero_strategy_instance.current_file_origin = undefined;
                  guerrero_strategy_instance.transformation_context_path = undefined;

                  if (
                     build_time_registry.generated_internal_views.size > 0
                     || build_time_registry.abstract_implementations.size > 0
                  ) {
                     const absolute_write_path = path.join(project_root, guerrero_internal_views_path);

                     const existing_lock = view_write_locks.get(absolute_write_path);

                     if (existing_lock) {
                        await existing_lock;
                     } else {
                        const write_promise = generate_internal_views_source(
                           build_time_registry,
                           guerrero_strategy_instance,
                           project_root,
                           guerrero_internal_views_path
                        );

                        view_write_locks.set(absolute_write_path, write_promise);

                        try {
                           await write_promise;
                        } finally {
                           view_write_locks.delete(absolute_write_path);
                        }
                     }

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] buildstart: wrote ${build_time_registry.generated_internal_views.size} internal views and ${build_time_registry.abstract_implementations.size} abstract registries to ${guerrero_internal_views_path}`);
                     }
                  }
               }

               if (settings.on_analysis_complete) {
                  settings.on_analysis_complete(build_time_registry);
               }
            } catch (e) {
               const error_message = `[${PLUGIN_NAME}] build failed during initialization (buildStart) phase`;
               const formatted_error = await format_build_error(e);

               throw new Error(`${error_message}\n${formatted_error}`, { cause: e });
            }
         },

         async transform(
            this: UnpluginContext,
            code: string,
            id: string
         ) {
            if (!build_time_registry) {
               return;
            }

            const is_in_source_root = build_time_registry.source_roots
               .some((root) => path.normalize(id).startsWith(path.normalize(root)));

            if (
               !(settings.file_path_filter ?? DEFAULT_FILE_PATH_REGEX).test(id)
               || !is_in_source_root
            ) {
               return;
            }

            const normalized_id = id.split(path.sep).join('/');

            const strategy_name = guerrero_strategy_instance
               ? guerrero_strategy_instance.constructor.name
               : 'none';

            const cache_key = `${strategy_name}::${normalized_id}`;

            if (settings.shared_transform_cache) {
               const cached_promise = settings.shared_transform_cache.get(cache_key);

               if (cached_promise) {
                  if (ENV.VERBOSE_BUILDTIME) {
                     console.debug(`[${PLUGIN_NAME}] builder cache hit for ${normalized_id} (${strategy_name})`);
                  }

                  return await cached_promise;
               }
            }

            const execute_transform = async (): Promise<TransformResult | undefined> => {
               let package_info: PackageInfo | undefined;

               try {
                  package_info = await find_package_info(normalized_id);
               } catch (e) {
                  this.warn(`[${PLUGIN_NAME}] error finding package info for ${normalized_id}: ${e.message}. skipping namespacing for this file.`);
               }

               const file_path_for_logging = package_info
                  ? `${package_info.name}/${path.relative(package_info.root_path, normalized_id).split(path.sep).join('/')}`
                  : path.relative(project_root, normalized_id).split(path.sep).join('/');

               if (ENV.VERBOSE_BUILDTIME) {
                  console.debug(`[${PLUGIN_NAME}] transform: processing ${file_path_for_logging}`);
               }

               let transformed_code: string = code;
               let source_map: string | undefined = undefined;
               let current_stage = 'initial';

               if (ENV.BUILDTIME_GUERRERO_STRICT_VALIDATION) {
                  try {
                     const ast = await swc.parse(transformed_code, SWC_PARSER_OPTIONS);

                     const validator = new ArrayAbstractEmplaceValidator(
                        build_time_registry!,
                        build_time_registry!.resolver,
                        //
                        normalized_id,
                        transformed_code
                     );

                     validator.visitModule(ast);
                  } catch (e) {
                     if (e.message.includes('validation error')) {
                        this.error(e.message);

                        throw e;
                     }
                  }
               }

               try {
                  const file_metadata = new Map<string, MetadataClassExtracted>();
                  const file_specific_meta = build_time_registry!.metadata.get(normalized_id);

                  if (file_specific_meta) {
                     for (const [class_name, meta] of file_specific_meta) {
                        file_metadata.set(class_name, meta);
                     }
                  }

                  const has_guerrero_targets = file_metadata.size > 0
                     || (build_time_registry?.registry_requests.get(normalized_id)?.length ?? 0) > 0;

                  if (
                     guerrero_build_mode !== 'analyze'
                     && enable_guerrero
                     && guerrero_strategy_instance
                     && has_guerrero_targets
                  ) {
                     current_stage = `guerrero (${guerrero_strategy_instance.constructor.name})`;

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] transform: applying guerrero codegen strategy '${guerrero_strategy_instance.constructor.name}' to ${file_path_for_logging}`);
                     }

                     const guerrero_result = await guerrero_strategy_instance.transform_source_code(
                        file_metadata,
                        transformed_code,
                        normalized_id
                     );

                     if (guerrero_result) {
                        transformed_code = guerrero_result.code;

                        if (ENV.VERBOSE_BUILDTIME) {
                           console.debug(`[${PLUGIN_NAME}] transform: applied guerrero codegen strategy '${guerrero_strategy_instance.constructor.name}' to ${file_path_for_logging}`);
                        }

                        current_stage = 'registry-update-post-guerrero';
                     }
                  }

                  if (
                     settings.builder_middlewares
                     && settings.builder_middlewares.length > 0
                  ) {
                     current_stage = 'distributed-enums';

                     transformed_code = await apply_distributed_enum_transform(
                        transformed_code,
                        build_time_registry!,
                        normalized_id,
                        guerrero_internal_views_path,
                        {
                           parser_options: SWC_PARSER_OPTIONS,
                           verbose: ENV.VERBOSE_BUILDTIME
                        }
                     );
                  }

                  if (enable_tddi) {
                     current_stage = 'tddi';

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] transform: applying tddi transforms to ${file_path_for_logging}`);
                     }

                     const all_generators = settings.tddi_custom_generators ?? [];

                     const tddi_result = await apply_tddi_transform(
                        transformed_code,
                        {
                           absolute_file_path: normalized_id,
                           project_root_path: project_root,
                           verbose: ENV.VERBOSE_BUILDTIME,
                           underlying_name: TDDI_MARKER_PROP_NAME,
                           custom_generators: all_generators,
                           build_registry: build_time_registry!,
                           import_map: settings.tddi_import_map
                        }
                     );

                     if (tddi_result) {
                        transformed_code = tddi_result;

                        if (ENV.VERBOSE_BUILDTIME) {
                           console.debug(`[${PLUGIN_NAME}] transform: applied tddi transforms to ${file_path_for_logging}`);
                        }

                        current_stage = 'registry-update-post-tddi';
                     }
                  }

                  if (
                     enable_namespacing
                     && package_info
                  ) {
                     current_stage = 'logger-namespacing';

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] transform: applying string-based transforms (namespacing) to: ${file_path_for_logging}`);
                     }

                     transformed_code = await apply_namespace_transform(
                        transformed_code,
                        package_info,
                        normalized_id,
                        ENV.IS_DEBUG_ENABLED,
                        {
                           parser_options: SWC_PARSER_OPTIONS,
                           verbose: ENV.VERBOSE_BUILDTIME
                        }
                     );

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] transform: string-based transforms applied to ${file_path_for_logging}`);
                     }

                     current_stage = 'registry-update-post-logger-namespacing';
                  } else if (enable_namespacing && !package_info) {
                     this.warn(`[${PLUGIN_NAME}] skipping namespacing for ${normalized_id} as package info could not be determined`);
                  }

                  if (
                     enable_log_filtering
                     && parsed_log_filter_settings
                  ) {
                     current_stage = 'logger-filtering';

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.debug(`[${PLUGIN_NAME}] transform: applying swc transforms (log filtering) to: ${file_path_for_logging}`);
                     }

                     const log_filter_options: LogFilterTransformOptions = {
                        source_code: code,
                        absolute_file_path: normalized_id,
                        package_info: package_info,
                        project_root_path: project_root,
                        filter_settings: parsed_log_filter_settings,
                        parser_options: SWC_PARSER_OPTIONS,
                        verbose: settings.logger_filter_verbose,
                     };

                     const filter_result = await apply_log_filter_transform(transformed_code, log_filter_options);

                     transformed_code = filter_result;
                  }

                  if (enable_guerrero && guerrero_strategy_instance) {
                     current_stage = 'guerrero-index-optimization';

                     if (build_time_registry!.import_maps.has(normalized_id)) {
                        transformed_code = await apply_index_accessor_transform(
                           transformed_code,
                           build_time_registry!,
                           build_time_registry!.resolver,
                           normalized_id,
                           settings.verbose,
                           true
                        );
                     }
                  }

                  const warn_adapter: WarnCallback = (
                     message: string,
                     line_info?: {
                        line_index: number;
                        column: number;
                        length: number;
                        line_text: string;
                     }
                  ) => {
                     let warning_text = `[${IFDEF_PLUGIN_NAME}] ${message}`;

                     if (line_info) {
                        warning_text += ` (at ${file_path_for_logging}:${line_info.line_index + 1}:${line_info.column})`;
                     }

                     this.warn(warning_text);
                  };

                  {
                     current_stage = 'ifdef';

                     const ifdef_log_vars = get_ifdef_log_variables(package_info?.name, ifdef_log_rules, ifdef_default_log_level_numeric);

                     const ifdef_final_settings: PluginLogicSettings = {
                        ...ifdef_logic_settings,
                        package_name: package_info?.name,
                        ifdef_rules: ifdef_filter_rules,
                        variables: {
                           ...ifdef_log_vars,
                           ...ifdef_logic_settings.variables,
                        }
                     };

                     transformed_code = format_content_stack(
                        transformed_code,
                        normalized_id,
                        ifdef_final_settings,
                        warn_adapter
                     );

                     current_stage = 'registry-update-post-ifdef';
                  }

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.debug(`[${PLUGIN_NAME}] transform: completed for ${file_path_for_logging}`);
                  }

                  return {
                     code: transformed_code,
                     map: source_map ? JSON.parse(source_map) : undefined
                  };
               } catch (e) {
                  let error_message = `[${PLUGIN_NAME}] failed to process file ${file_path_for_logging} during stage: ${current_stage}`;

                  if (e instanceof DirectiveError) {
                     error_message = `[${IFDEF_PLUGIN_NAME}] ${e.message}`;

                     if (
                        e.line != null
                        && e.line >= 0
                     ) {
                        error_message += ` (at ${file_path_for_logging}:${e.line + 1}:${e.column ?? 0})`;
                     }
                  } else if (e instanceof Error) {
                     const formatted_error = await format_build_error(e);

                     error_message = `[${PLUGIN_NAME}] error processing ${file_path_for_logging}:\n${formatted_error}`;
                  } else {
                     error_message = `[${PLUGIN_NAME}] unknown error processing ${file_path_for_logging}: ${String(e)}`;
                  }

                  this.error(error_message);

                  throw new Error(error_message, { cause: e });
               }
            };

            const transform_promise = execute_transform();

            if (settings.shared_transform_cache) {
               settings.shared_transform_cache.set(cache_key, transform_promise);
            }

            return await transform_promise;
         },
      };
   }
);

export default eldritch_builder_unplugin;