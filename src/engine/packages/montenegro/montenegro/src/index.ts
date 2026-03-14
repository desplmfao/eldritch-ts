'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/index.ts
 */

import { default as path } from 'node:path';
import { default as fs } from 'node:fs/promises';

import * as swc from '@swc/core/index';

import type {
   MontenegroPlugin,
   MontenegroPluginContext,
   OnLoadArgs,
   OnLoadOptions,
   OnLoadResult,
   OnResolveOptions,
   OnResolveArgs,
   OnResolveResult,
   OnTransformOptions,
   OnTransformArgs,
   TransformResult
} from '@eldritch-engine/type-utils/montenegro/plugin';

import { type WasmInstruction, Valtype } from '@eldritch-engine/type-utils/montenegro/wasm';
import { Severity } from '@eldritch-engine/type-utils/miette/protocol';

import { BuildTimeRegistry } from '@eldritch-engine/guerrero-core/builder/registry';
import { TypeResolver } from '@eldritch-engine/guerrero-core/layout/resolver';
import { SchemaLayoutCalculator } from '@eldritch-engine/guerrero-core/layout/calculator';
import { SWC_PARSER_OPTIONS } from '@eldritch-engine/guerrero-core/builder/utils';

import { eldritch_builder_unplugin } from '@eldritch-engine/builder-core-unplugin/index';

import { discover_file_dependencies, create_guerrero_strategy_instance } from '@eldritch-engine/builder-core/build_orchestrator';
import { resolve_all_packages } from '@eldritch-engine/builder-core/index';

import { ENV } from '@eldritch-engine/utils/env';
import { find_git_root, normalize_path } from '@eldritch-engine/utils/misc';

import { Report } from '@eldritch-engine/montenegro-meitte/report';

import { MontenegroContext } from '@self/analyzer/context';
import { MontenegroVisitor } from '@self/analyzer/visitors/index';
import { WasmEmitter } from '@self/emitter/wasm/index';
import { Bundler } from '@self/bundler';

export interface MontenegroCompileOptions {
   /** */
   entry_point: string;
   /** */
   out_path?: string;
   /** */
   plugins?: MontenegroPlugin[];
   /** */
   verbose?: boolean;
   /** defaults to true */
   write_to_disk?: boolean;
   /** defaults to false */
   skip_optimizations?: boolean;
}

export class PluginContextImpl implements MontenegroPluginContext {
   initialOptions = {
      define: {},
      loader: { '.ts': 'ts' },
      platform: 'neutral'
   };

   readonly load_hooks: {
      options: OnLoadOptions;
      callback: (args: OnLoadArgs) => Promise<OnLoadResult | null | undefined> | OnLoadResult | null | undefined;
   }[] = [];

   readonly resolve_hooks: {
      options: OnResolveOptions;
      callback: (args: OnResolveArgs) => Promise<OnResolveResult | null | undefined> | OnResolveResult | null | undefined;
   }[] = [];

   readonly transform_hooks: {
      options: OnTransformOptions;
      callback: (args: OnTransformArgs) => Promise<TransformResult | string | null | undefined> | TransformResult | string | null | undefined;
   }[] = [];

   readonly visit_module_hooks: ((module: swc.Module) => void)[] = [];
   readonly emit_instr_hooks: ((instr: WasmInstruction) => void)[] = [];
   readonly emit_func_start_hooks: ((name: string, params: Valtype[], ret?: Valtype) => void)[] = [];
   readonly emit_func_end_hooks: ((name: string) => void)[] = [];

   onLoad(options: OnLoadOptions, callback: (args: OnLoadArgs) => Promise<OnLoadResult | null | undefined> | OnLoadResult | null | undefined): void {
      this.load_hooks.push({ options, callback });
   }

   onResolve(options: OnResolveOptions, callback: (args: OnResolveArgs) => Promise<OnResolveResult | null | undefined> | OnResolveResult | null | undefined): void {
      this.resolve_hooks.push({ options, callback });
   }

   onTransform(options: OnTransformOptions, callback: (args: OnTransformArgs) => Promise<TransformResult | string | null | undefined> | TransformResult | string | null | undefined): void {
      this.transform_hooks.push({ options, callback });
   }

   on_visit_module(callback: (module: swc.Module) => void): void {
      this.visit_module_hooks.push(callback);
   }

   on_emit_instruction(callback: (instr: WasmInstruction) => void): void {
      this.emit_instr_hooks.push(callback);
   }

   on_emit_function_start(callback: (name: string, params: Valtype[], ret?: Valtype) => void): void {
      this.emit_func_start_hooks.push(callback);
   }

   on_emit_function_end(callback: (name: string) => void): void {
      this.emit_func_end_hooks.push(callback);
   }
}

async function get_files_recursive(dir: string): Promise<string[]> {
   const entries = await fs.readdir(dir, { withFileTypes: true });
   const files: string[] = [];

   for (const entry of entries) {
      const full_path = path.join(dir, entry.name);

      if (entry.isDirectory()) {
         files.push(...await get_files_recursive(full_path));
      } else if (
         entry.isFile()
         && entry.name.endsWith('.ts')
      ) {
         files.push(full_path);
      }
   }

   return files;
}

async function resolve_builtins_dir(project_root: string): Promise<string> {
   // TODO: this is horrible, make this better please - do something like what the guerrero registry does
   const candidates: string[] = [
      path.join(project_root, 'src/engine/packages/montenegro/montenegro/src/builtins'),
      path.join(import.meta.dir, 'builtins'),
      path.join(import.meta.dir, '../src/builtins')
   ];

   for (const candidate of candidates) {
      try {
         const stats = await fs.stat(candidate);

         if (stats.isDirectory()) {
            return candidate;
         }
      } catch {
         continue;
      }
   }

   throw new Error(
      `could not locate builtins directory. checked candidates:\n`
      + candidates.map(c => ` - ${c}`).join('\n')
   );
}

// TODO: make it so we only include the builtin import(s) if actually used in the codebase instead of just importing literally all of them
export async function compile_to_aot(
   options: MontenegroCompileOptions
) {
   const entry_abs_path = path.resolve(options.entry_point);
   const project_root = await find_git_root(path.dirname(entry_abs_path)) ?? process.cwd();

   const all_packages = await resolve_all_packages(project_root);

   const builtins_dir = await resolve_builtins_dir(project_root);
   const builtin_files = await get_files_recursive(builtins_dir);
   const builtin_set = new Set(builtin_files.map(normalize_path));

   if (options.verbose) {
      console.info(`detected ${builtin_files.length} builtin files from ${builtins_dir}`);
   }

   const registry = new BuildTimeRegistry(
      project_root,
      all_packages.all_source_roots,
      all_packages.package_paths_map
   );

   const strategy = await create_guerrero_strategy_instance(
      'aos',
      {},
      all_packages.package_paths_map,
      project_root
   );

   const resolver = new TypeResolver(registry, strategy);

   resolver.validation_mode = 'loose';

   registry.resolver = resolver;
   registry.calculator = new SchemaLayoutCalculator(registry, resolver);
   strategy.resolver = resolver;
   strategy.registry = registry;

   const plugin_ctx = new PluginContextImpl();

   const engine_core_plugin: MontenegroPlugin = {
      name: 'eldritch-engine-core',
      setup(build) {
         const unplugin_raw = eldritch_builder_unplugin.raw(
            {
               ifdef_variables: {
                  ...ENV,
                  ...process.env,
                  GUERRERO_STRATEGY: 'aos',
                  IS_MONTENEGRO: true
               },
               guerrero_enable: false,
               guerrero_strategy: strategy,
               tddi_enable: true,
               logger_namespace_enable_injection: true,
               shared_build_registry: registry,
               all_source_roots: all_packages.all_source_roots,
               package_paths_map: all_packages.package_paths_map,
               verbose: options.verbose
            },
            {
               framework: 'esbuild'
            }
         );

         const unplugin_options = Array.isArray(unplugin_raw)
            ? unplugin_raw[0]!
            : unplugin_raw!;

         const transform_fn = typeof unplugin_options.transform === 'function'
            ? unplugin_options.transform
            : unplugin_options.transform!.handler;

         build.onTransform(
            {
               filter: /\.[jt]s$/
            },
            async (args) => {
               const result = await transform_fn.call(
                  // @ts-expect-error
                  {
                     warn: (msg: unknown) => console.warn(msg),
                     error: (msg: unknown) => console.error(msg),
                     parse: (c: string) => swc.parseSync(c, SWC_PARSER_OPTIONS)
                  },
                  args.code,
                  args.path
               );

               if (result) {
                  return typeof result === 'string'
                     ? result
                     : {
                        code: result.code,
                        map: result.map
                     };
               }

               return null;
            }
         );
      }
   };

   const all_plugins = [
      ...(options.plugins ?? []),
      engine_core_plugin
   ];

   for (const plugin of all_plugins) {
      if (options.verbose) {
         console.info(`setting up plugin: ${plugin.name}`);
      }

      await plugin.setup(plugin_ctx);
   }

   const user_discovered_files = await discover_file_dependencies(
      [entry_abs_path],
      all_packages.all_source_roots
   );

   const combined_file_list = [
      ...new Set([
         ...builtin_files,
         ...user_discovered_files
      ])
   ]
      // this is temporary
      .filter((f) => !f.endsWith('type-utils/src/guerrero/views.ts'));

   if (options.verbose) {
      console.info(`priming registry with ${combined_file_list.length} total files (builtins + user code)...`);
   }

   await registry.analyze_project({
      verbose: options.verbose,
      files_to_analyze: combined_file_list
   });

   const builtin_redirection_map = new Map<string, { original_name: string; file_path: string; }>();

   for (const file_path of builtin_set) {
      const file_meta = registry.metadata.get(file_path);

      if (!file_meta) {
         continue;
      }

      for (const [class_name, meta] of file_meta) {
         meta.is_reflectable = true;

         builtin_redirection_map.set(
            class_name,
            {
               original_name: class_name,
               file_path: file_path
            }
         );
      }
   }

   resolver.alias_resolver = (name: string) => {
      return builtin_redirection_map.get(name);
   };

   await registry.ensure_all_layouts_calculated();

   const transformed_sources = new Map<string, string>();

   for (const file_path of combined_file_list) {
      let current_code = await fs.readFile(file_path, 'utf-8');

      for (const hook of plugin_ctx.transform_hooks) {
         if (hook.options.filter.test(file_path)) {
            const result = await hook.callback({
               path: file_path,
               code: current_code
            });

            if (result) {
               current_code = typeof result === 'string'
                  ? result
                  : result.code;
            }
         }
      }

      transformed_sources.set(file_path, current_code);

      const ast = await swc.parse(current_code, SWC_PARSER_OPTIONS);

      registry.asts.set(file_path, ast);
   }

   const emitter = new WasmEmitter();

   const original_emit_op = emitter.emit_op.bind(emitter);

   emitter.emit_op = (opcode, ...immediates) => {
      const instr = { opcode, immediates } as WasmInstruction;

      for (const hook of plugin_ctx.emit_instr_hooks) {
         hook(instr);
      }

      original_emit_op(opcode, ...immediates);
   };

   const original_start_function = emitter.start_function.bind(emitter);

   emitter.start_function = (name, type_index, params, return_type, force_inline) => {
      for (const hook of plugin_ctx.emit_func_start_hooks) {
         hook(name, params, return_type);
      }

      original_start_function(name, type_index, params, return_type, force_inline);
   };

   const bundler = new Bundler(registry, project_root);
   const bundled_ast = bundler.bundle(combined_file_list);
   const reverse_map = bundler.get_reverse_map();

   const original_alias_resolver = resolver.alias_resolver;

   resolver.alias_resolver = (name: string) => {
      if (reverse_map.has(name)) {
         return reverse_map.get(name);
      }

      return original_alias_resolver
         ? original_alias_resolver(name)
         : undefined;
   };

   emitter.define_memory(1);
   emitter.export_memory('memory');

   const aot_ctx = new MontenegroContext(
      registry,
      resolver,
      emitter,
      entry_abs_path,
      '<bundled>',
      0,
      [],
      reverse_map,
      transformed_sources,
      builtin_set
   );

   const analyzer = new MontenegroVisitor(aot_ctx);

   for (const hook of plugin_ctx.visit_module_hooks) {
      hook(bundled_ast);
   }

   try {
      analyzer.visitModule(bundled_ast);
   } catch (e) {
      if (aot_ctx.errors.length > 0) {
         const error_msg = aot_ctx.errors.map(err => err.message).join('\n');

         throw new Error(`bundling analysis failed with ${aot_ctx.errors.length} errors:\n${error_msg}`);
      }

      throw e;
   }

   const total_functions = emitter.imports.length + emitter.functions.length;
   emitter.define_table(total_functions, total_functions, Valtype.funcref);

   const report = new Report();

   for (const diag of aot_ctx.diagnostics.items) {
      report.add(diag);
   }

   if (report.has_errors()) {
      report.print('graphical');

      const errors = aot_ctx.diagnostics.items.filter(d => (d.severity?.() ?? Severity.Error) === Severity.Error);
      const error_count = errors.length;
      const error_messages = errors.map(e => e.message()).join('\n');

      throw new Error(`compilation failed with ${error_count} errors:\n${error_messages}`);
   }

   if (!options.skip_optimizations) {
      aot_ctx.optimizer.run_module_optimizations(emitter);
   }

   const wasm_bytes = emitter.get_bytecode();
   const final_out_path = options.out_path ?? entry_abs_path.replace(/\.ts$/, '.wasm');

   if (options.write_to_disk !== false) {
      if (options.verbose) {
         console.info(`bundle emitted to ${final_out_path} (${wasm_bytes.length} bytes)`);
      }

      await fs.mkdir(path.dirname(final_out_path), { recursive: true });
      await fs.writeFile(final_out_path, wasm_bytes);
   }

   return {
      registry,
      strategy,
      emitter
   };
}

export async function run_aot_test(
   main_source: string,
   temp_dirs_to_clean: string[] = [],
   extra_files: Record<string, string> = {}
) {
   const temp_base = path.join(import.meta.dir, '../../src/__generated__/e2e_aot_test');
   await fs.mkdir(temp_base, { recursive: true });

   const run_id = Math.random().toString(36).substring(7);
   const test_dir = path.join(temp_base, run_id);
   temp_dirs_to_clean.push(test_dir);

   await fs.mkdir(test_dir, { recursive: true });

   for (const [rel_path, content] of Object.entries(extra_files)) {
      const full_path = path.join(test_dir, rel_path);

      await fs.mkdir(path.dirname(full_path), { recursive: true });
      await fs.writeFile(full_path, content, 'utf-8');
   }

   const entry_path = path.join(test_dir, 'main.ts');
   const wasm_path = path.join(test_dir, 'main.wasm');
   await fs.writeFile(entry_path, main_source, 'utf-8');

   const compiled = await compile_to_aot({
      entry_point: entry_path,
      out_path: wasm_path,
      verbose: false
   });

   const wasm_buffer = await fs.readFile(wasm_path);
   const wasm_bytes_serialized = JSON.stringify(wasm_buffer.toJSON().data);

   let wasm_module: WebAssembly.Module;

   // console.info(wasm_bytes_serialized);

   try {
      wasm_module = await WebAssembly.compile(wasm_buffer);
   } catch (err) {
      throw err;
   }

   const import_object = {
      env: {
         memory: new WebAssembly.Memory({ initial: 1 })
      }
   };

   return {
      compiled_meta: compiled,
      wasm_bytes: wasm_bytes_serialized,
      wasm: await WebAssembly.instantiate(wasm_module, import_object)
   };
}