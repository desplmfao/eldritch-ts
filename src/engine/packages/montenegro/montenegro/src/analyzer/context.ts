'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/montenegro/montenegro/src/analyzer/context.ts
 */

import type * as swc from '@swc/core/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver } from '@eldritch-engine/type-utils/builder/resolver';

import type { ControlFrame, FunctionSignature, IMontenegroContext, GlobalSymbol, WriteContext } from '@eldritch-engine/type-utils/montenegro/context';
import { WriteContext as WriteContextEnum } from '@eldritch-engine/type-utils/montenegro/context';
import type { IMontenegroVisitor } from '@eldritch-engine/type-utils/montenegro/visitor';
import type { IMontenegroOptimizer } from '@eldritch-engine/type-utils/montenegro/optimizer';
import type { IMontenegroEmitter } from '@eldritch-engine/type-utils/montenegro/emitter';
import type { Scope, LocalSymbol } from '@eldritch-engine/type-utils/montenegro/symbols';
import { Opcodes, Valtype, pack_typed_ref } from '@eldritch-engine/type-utils/montenegro/wasm';
import type { IMontenegroMiddleware } from '@eldritch-engine/type-utils/montenegro/middleware';
import { MontenegroCompilerError } from '@eldritch-engine/type-utils/montenegro/errors';

import type { Diagnostic, SourceCode } from '@eldritch-engine/type-utils/miette/protocol';

import type { BuildTimeRegistry } from '@eldritch-engine/guerrero-core/builder/registry';
import { SourceMap } from '@eldritch-engine/guerrero-core/visitors/utils/source_map';

import { NamedSource } from '@eldritch-engine/montenegro-meitte/source';

import { TypeMapper } from '@self/analyzer/type_mapper';
import { MontenegroOptimizer } from '@self/optimizer/index';

import { DiagnosticManager } from '@self/diagnostics/manager';
import { ExplicitAnyForbiddenError } from '@self/diagnostics/errors/types';
import { ResolutionFailedError } from '@self/diagnostics/errors/resolution';
import { GenericSpecializationFailedError } from '@self/diagnostics/errors/types';
import { InternalCompilerError } from '@self/diagnostics/errors/internal';

export class MontenegroContext implements IMontenegroContext {
   readonly registry: IBuildTimeRegistry;
   readonly resolver: ITypeResolver;

   readonly emitter: IMontenegroEmitter;
   readonly middlewares: IMontenegroMiddleware[];
   readonly optimizer: IMontenegroOptimizer;

   file_path: string;
   source_code: string;
   ast_start_offset: number;

   readonly file_source_contents: Map<string, string>;

   readonly protected_globals = new Set<string>();

   readonly function_registry = new Map<string, FunctionSignature>();
   readonly global_registry = new Map<string, GlobalSymbol>();
   readonly diagnostics: DiagnosticManager;
   readonly errors: MontenegroCompilerError[] = [];

   readonly class_templates = new Map<string, swc.ClassDeclaration>();
   readonly specialized_classes = new Set<string>();

   readonly type_alias_map = new Map<string, { original_name: string; file_path: string; }>();
   readonly reverse_type_alias_map = new Map<string, string>();
   readonly signature_type_map = new Map<string, number>();

   readonly builtin_map = new Map<string, string>();
   readonly builtin_file_paths: Set<string>;

   readonly z_$source_map_cache = new Map<string, SourceMap>();
   readonly z_$source_map: SourceMap;

   readonly z_$named_source_cache = new Map<string, NamedSource>();

   init_function_name = '___montenegro_init___';

   import_count = 0;
   global_count = 0;
   local_count = 0;

   current_scope!: Scope;

   type_stack: Valtype[] = [];
   control_stack: ControlFrame[] = [];
   virtual_stack: LocalSymbol[] = [];

   readonly pending_specializations: { node: swc.FunctionDeclaration; file_path: string; }[] = [];
   readonly pending_class_specializations: { node: swc.ClassDeclaration; file_path: string; name: string; }[] = [];

   local_index_counter: number = 0;
   is_discovery_pass: boolean = false;

   active_class_context?: string;
   active_member_context?: string;
   write_context: WriteContext = WriteContextEnum.Default;

   visitor?: IMontenegroVisitor;

   constructor(
      registry: IBuildTimeRegistry,
      resolver: ITypeResolver,
      emitter: IMontenegroEmitter,
      //
      file_path: string,
      source_code: string = '',
      ast_start_offset: number = 0,
      //
      middlewares: IMontenegroMiddleware[] = [],
      //
      type_alias_map?: Map<string, { original_name: string; file_path: string; }>,
      //
      file_source_contents: Map<string, string> = new Map(),
      //
      builtin_file_paths: Set<string> = new Set()
   ) {
      this.registry = registry;
      this.resolver = resolver;
      this.emitter = emitter;
      this.file_path = file_path;
      this.source_code = source_code;
      this.ast_start_offset = ast_start_offset;
      this.middlewares = middlewares;
      this.file_source_contents = file_source_contents;
      this.builtin_file_paths = builtin_file_paths;

      this.z_$source_map = new SourceMap(source_code);

      this.diagnostics = new DiagnosticManager(this);

      if (type_alias_map) {
         this.type_alias_map = type_alias_map;

         for (const [mangled, info] of type_alias_map) {
            const key = `${info.file_path}::${info.original_name}`;

            this.reverse_type_alias_map.set(key, mangled);
         }
      }

      this.optimizer = new MontenegroOptimizer();

      for (const middleware of this.middlewares) {
         if (middleware.get_globals) {
            const globals = middleware.get_globals();

            for (const global of globals) {
               this.protected_globals.add(global);
            }
         }
      }

      this.reset_scope();
   }

   raise(diagnostic: Diagnostic): void {
      this.diagnostics.add(diagnostic);
   }

   reset_scope(): void {
      this.current_scope = {
         symbols: new Map(),
         depth: 0
      };

      this.type_stack = [];
      this.control_stack = [];
      this.virtual_stack = [];
      this.local_index_counter = 0;
   }

   push_scope(): void {
      this.current_scope = {
         symbols: new Map(),
         parent: this.current_scope,
         depth: this.current_scope.depth + 1
      };
   }

   pop_scope(): void {
      this.spill_all();

      if (this.current_scope.parent) {
         this.current_scope = this.current_scope.parent;
      }
   }

   z_$save_temps(): {
      types: Valtype[],
      indices: number[];
   } {
      const types: Valtype[] = [];
      const indices: number[] = [];

      while (this.type_stack.length > 0) {
         const type = this.type_stack.pop()!;
         types.push(type);

         const temp_idx = this.local_index_counter++;

         this.emitter.add_local(type);
         this.emitter.emit_op(Opcodes.local_set, temp_idx);

         indices.push(temp_idx);
      }

      return { types, indices };
   }

   z_$save_temps_to_locals(count: number): number[] {
      const indices: number[] = [];

      for (let i = 0; i < count; i++) {
         const type = this.type_stack.pop()!;
         const temp_idx = this.local_index_counter++;

         this.emitter.add_local(type);
         this.emitter.emit_op(Opcodes.local_set, temp_idx);
         indices.push(temp_idx);
      }

      return indices.reverse();
   }

   z_$restore_temps(
      saved: {
         types: Valtype[],
         indices: number[];
      }
   ): void {
      while (saved.indices.length > 0) {
         const idx = saved.indices.pop()!;
         const type = saved.types.pop()!;

         this.emitter.emit_op(Opcodes.local_get, idx);
         this.type_stack.push(type);
      }
   }

   spill_all(): void {
      const saved = this.z_$save_temps();

      while (this.virtual_stack.length > 0) {
         const sym = this.virtual_stack.pop()!;
         sym.is_virtual = false;

         this.emitter.emit_op(Opcodes.local_set, sym.index);
      }

      this.z_$restore_temps(saved);
   }

   spill_until(target?: LocalSymbol): void {
      const saved = this.z_$save_temps();

      while (this.virtual_stack.length > 0) {
         const top = this.virtual_stack[this.virtual_stack.length - 1]!;

         if (
            target
            && top === target
         ) {
            break;
         }

         this.virtual_stack.pop();
         top.is_virtual = false;

         this.emitter.emit_op(Opcodes.local_set, top.index);
      }

      this.z_$restore_temps(saved);
   }

   push_control_frame(
      kind: ControlFrame['kind'],
      is_loop_instruction: boolean
   ): void {
      this.spill_all();

      this.control_stack.push({
         kind,
         is_loop_instruction
      });
   }

   pop_control_frame(): void {
      this.spill_all();
      this.control_stack.pop();
   }

   resolve_break_depth(): number {
      for (let i = this.control_stack.length - 1; i >= 0; i--) {
         const frame = this.control_stack[i]!;

         if (frame.kind === 'breakable') {
            return (this.control_stack.length - 1) - i;
         }
      }

      return -1;
   }

   resolve_continue_depth(): number {
      for (let i = this.control_stack.length - 1; i >= 0; i--) {
         const frame = this.control_stack[i]!;

         if (frame.kind === 'continuable') {
            return (this.control_stack.length - 1) - i;
         }
      }

      return -1;
   }

   is_protected(name: string): boolean {
      return this.protected_globals.has(name);
   }

   resolve_wasm_type(
      ts_type: string,
      //
      node: swc.Node
   ): Valtype | number | undefined {
      let normalized = ts_type.trim();

      const current_func = this.emitter.current_function;

      if (current_func) {
         const sig = this.function_registry.get(current_func.name);

         if (sig?.type_parameter_mapping?.has(normalized)) {
            normalized = sig.type_parameter_mapping.get(normalized)!;
         }
      }

      if (normalized.includes('<') && normalized.endsWith('>')) {
         const open_idx = normalized.indexOf('<');
         const name = normalized.substring(0, open_idx).trim();
         const args_str = normalized.substring(open_idx + 1, normalized.length - 1);
         const args = this.z_$split_type_args(args_str);

         if (this.class_templates.has(name)) {
            this.ensure_class_specialization(name, args);

            return Valtype.i32;
         }
      }

      if (normalized.toLowerCase() === 'void') {
         return;
      }

      if (normalized === 'this') {
         return Valtype.i32;
      }

      if (
         normalized.startsWith('new')
         && normalized.includes('=>')
      ) {
         return Valtype.i32;
      }

      if (normalized.startsWith('typeof ')) {
         return Valtype.i32;
      }

      if (
         normalized.includes('=>')
         || normalized === 'function'
      ) {
         if (this.visitor?.z_$parse_function_signature) {
            const sig = this.visitor.z_$parse_function_signature(normalized);
            const type_idx = this.register_signature(sig.params, sig.return_type);

            return pack_typed_ref(Valtype.ref_null, type_idx);
         }

         return Valtype.funcref;
      }

      if (
         normalized === 'any'
         || normalized === 'unknown'
      ) {
         // @ts-expect-error
         this.raise(new ExplicitAnyForbiddenError(this, node.span));

         return Valtype.i32;
      }

      switch (normalized.toLowerCase()) {
         case 'f64': {
            return Valtype.f64;
         }

         case 'f32': {
            return Valtype.f32;
         }

         case 'i64':
         case 'u64': {
            return Valtype.i64;
         }

         case 'v128':
         case 'vec4f':
         case 'vec4i': {
            return Valtype.v128;
         }

         case 'i32':
         case 'u32':
         case 'i16':
         case 'u16':
         case 'i8':
         case 'u8':
         case 'bool':
         case 'boolean': {
            return Valtype.i32;
         }
      }

      try {
         let name_to_resolve = normalized;
         let context_path = this.file_path;

         if (this.type_alias_map.has(normalized)) {
            const entry = this.type_alias_map.get(normalized)!;

            name_to_resolve = entry.original_name;
            context_path = entry.file_path;
         }

         if (
            name_to_resolve.includes('=>')
            || name_to_resolve.includes('(')
         ) {
            return Valtype.i32;
         }

         const resolved = this.resolver.resolve(name_to_resolve, false, undefined, context_path);
         const wasm_type = TypeMapper.get_wasm_type(resolved.binary_type_info, normalized);

         if (wasm_type === Valtype.i32) {
            const meta = this.registry.get_class_metadata(resolved.canonical_string, undefined, context_path);
            const schema = this.registry.get_schema_layout(resolved.canonical_string, undefined, context_path);

            if (
               meta
               || resolved.interface_metadata
               || schema
               || resolved.binary_type_info.is_union
            ) {
               return Valtype.i32;
            }
         }

         return wasm_type;
      } catch (e) {
         // @ts-expect-error
         this.raise(new ResolutionFailedError(this, node.span, normalized, e instanceof Error ? e.message : String(e)));

         return Valtype.i32;
      }
   }

   z_$split_type_args(args_str: string): string[] {
      const args: string[] = [];
      let depth = 0;
      let current = '';

      for (let i = 0; i < args_str.length; i++) {
         const char = args_str[i];

         if (char === '<') {
            depth++;
         } else if (char === '>') {
            depth--;
         }

         if (
            char === ','
            && depth === 0
         ) {
            args.push(current.trim());
            current = '';
         } else {
            current += char;
         }
      }

      if (current.trim()) {
         args.push(current.trim());
      }

      return args;
   }

   z_$substitute_type_string(
      type_str: string | undefined,
      mapping: Map<string, string>
   ): string | undefined {
      if (!type_str) {
         return;
      }

      let result = type_str;

      for (const [param, concrete] of mapping) {
         const regex = new RegExp(`\\b${param}\\b`, 'g');
         result = result.replace(regex, concrete);
      }

      return result;
   }

   z_$substitute_class_types(
      node: swc.Node,
      mapping: Map<string, string>
   ) {
      const visitor = {
         visitTsTypeReference: (n: swc.TsTypeReference): swc.TsTypeReference => {
            if (
               n.typeName.type === 'Identifier'
               && mapping.has(n.typeName.value)
            ) {
               const concrete = mapping.get(n.typeName.value)!;
               n.typeName.value = concrete;
               n.typeParams = undefined;
            }

            if (n.typeParams) {
               for (const param of n.typeParams.params) {
                  this.z_$substitute_class_types(param, mapping);
               }
            }

            return n;
         },

         visit: (n: any) => {
            for (const key in n) {
               if (
                  n[key]
                  && typeof n[key] === 'object'
               ) {
                  if (n[key].type === 'TsTypeReference') {
                     visitor.visitTsTypeReference(n[key]);
                  } else {
                     visitor.visit(n[key]);
                  }
               }
            }
         }
      };

      visitor.visit(node);
   }

   ensure_class_specialization(
      class_name: string,
      type_args: string[]
   ): string {
      const template = this.class_templates.get(class_name);

      if (
         !template
         || !template.typeParams
      ) {
         return class_name;
      }

      const args_suffix = type_args.map(t => t.replace(/[^a-zA-Z0-9]/g, '_')).join('_');
      const specialized_name = `${class_name}_spec_${args_suffix}`;

      if (this.specialized_classes.has(specialized_name)) {
         return specialized_name;
      }

      this.specialized_classes.add(specialized_name);

      if (template.typeParams.parameters.length !== type_args.length) {
         this.raise(new GenericSpecializationFailedError(this, template.span, `expected ${template.typeParams.parameters.length} type arguments, got ${type_args.length}`, class_name));

         return class_name;
      }

      const type_mapping = new Map<string, string>();

      for (let i = 0; i < type_args.length; i++) {
         type_mapping.set(template.typeParams.parameters[i]!.name.value, type_args[i]!);
      }

      const template_alias = this.type_alias_map.get(class_name);

      const lookup_path = template_alias
         ? template_alias.file_path
         : this.file_path;
      const lookup_name = template_alias
         ? template_alias.original_name
         : class_name;

      const template_meta = this.registry.get_class_metadata(lookup_name, undefined, lookup_path);

      const ctor_meta = template_meta?.members.get('constructor');

      if (ctor_meta?.parameters) {
         const spec_params = [Valtype.i32];

         for (const p of ctor_meta.parameters) {
            const concrete_ts = this.z_$substitute_type_string(p.type, type_mapping)!;
            spec_params.push(this.resolve_wasm_type(concrete_ts, template) ?? Valtype.i32);
         }

         this.register_local(`${specialized_name}_constructor`, spec_params, undefined);
         this.register_local(`${specialized_name}_factory`, spec_params.slice(1), Valtype.i32);
      } else {
         this.register_local(`${specialized_name}_constructor`, [Valtype.i32], undefined);
         this.register_local(`${specialized_name}_factory`, [], Valtype.i32);
      }

      const cloned_ast = structuredClone(template);

      cloned_ast.identifier.value = specialized_name;
      cloned_ast.typeParams = undefined;

      this.z_$substitute_class_types(cloned_ast, type_mapping);

      if (template_meta) {
         const spec_meta = structuredClone(template_meta);

         spec_meta.class_name = specialized_name;
         spec_meta.type_params = undefined;

         for (const prop of spec_meta.properties) {
            prop.type = this.z_$substitute_type_string(prop.type, type_mapping)!;

            if (prop.fqt) {
               prop.fqt = this.z_$substitute_type_string(prop.fqt, type_mapping);
            }
         }

         for (const member of spec_meta.members.values()) {
            if (member.type) {
               member.type = this.z_$substitute_type_string(member.type, type_mapping);
            }

            if (member.return_type) {
               member.return_type = this.z_$substitute_type_string(member.return_type, type_mapping);
            }

            if (member.parameters) {
               for (const p of member.parameters) {
                  p.type = this.z_$substitute_type_string(p.type, type_mapping)!;
               }
            }
         }

         if (!this.registry.metadata.has(lookup_path)) {
            this.registry.metadata.set(lookup_path, new Map());
         }

         this.registry.metadata.get(lookup_path)!.set(specialized_name, spec_meta);

         const spec_layout = (this.registry as BuildTimeRegistry).calculator.calculate_schema_layout(specialized_name, spec_meta);
         this.registry.store_layout(specialized_name, lookup_path, spec_layout);
      }

      this.type_alias_map.set(
         specialized_name,
         {
            original_name: specialized_name,
            file_path: lookup_path
         }
      );

      this.reverse_type_alias_map.set(`${lookup_path}::${specialized_name}`, specialized_name);

      if (this.visitor) {
         this.visitor.z_$discover_class_members(specialized_name, cloned_ast);

         this.pending_class_specializations.push({
            node: cloned_ast,
            file_path: this.file_path,
            name: specialized_name
         });
      } else {
         throw new InternalCompilerError(this, template.span, 'ensure_class_specialization called without active visitor');
      }

      return specialized_name;
   }

   get_signature_key(
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): string {
      return `${params.join(',') || 'void'}->${return_type ?? 'void'}`;
   }

   register_signature(
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): number {
      const type_idx = this.emitter.register_signature(params as Valtype[], return_type as Valtype);
      const key = this.get_signature_key(params as Valtype[], return_type as Valtype);

      this.signature_type_map.set(key, type_idx);

      return type_idx;
   }

   register_import(
      name: string,
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): FunctionSignature {
      if (this.function_registry.has(name)) {
         return this.function_registry.get(name)!;
      }

      const type_index = this.register_signature(params, return_type);

      const sig: FunctionSignature = {
         name,
         index: this.import_count++,
         type_index,
         params: params as Valtype[],
         return_type: return_type as Valtype,
         is_import: true
      };

      this.function_registry.set(name, sig);

      let module = 'env';
      let field = name;

      if (name.includes('.')) {
         const parts = name.split('.');

         module = parts[0]!;
         field = parts.slice(1).join('.');
      }

      this.emitter.add_import(module, field, type_index, params, return_type);

      return sig;
   }

   register_local(
      name: string,
      params: (Valtype | number)[],
      return_type?: Valtype | number
   ): FunctionSignature {
      const type_index = this.register_signature(params, return_type);

      const sig: FunctionSignature = {
         name,
         index: 0,
         type_index,
         params: params as Valtype[],
         return_type: return_type as Valtype,
         is_import: false
      };

      this.function_registry.set(name, sig);

      return sig;
   }

   finalize_indices(): void {
      let current_local_idx = this.import_count;

      const init_sig = this.function_registry.get(this.init_function_name);

      if (init_sig) {
         init_sig.index = current_local_idx++;
         this.local_count++;

         this.emitter.set_start_function(init_sig.index - this.import_count);
      }

      for (const sig of this.function_registry.values()) {
         if (sig.name === this.init_function_name) {
            continue;
         }

         if (
            !sig.is_import
            && !sig.is_template
         ) {
            sig.index = current_local_idx++;

            this.local_count++;
         }
      }
   }

   resolve_local_symbol(name: string): LocalSymbol {
      let curr: Scope | undefined = this.current_scope;

      while (curr) {
         const sym = curr.symbols.get(name);

         if (sym) {
            return sym;
         }

         curr = curr.parent;
      }

      throw new Error(`undefined identifier: ${name}`);
   }

   resolve_global_symbol(name: string): GlobalSymbol | undefined {
      return this.global_registry.get(name);
   }

   try_resolve_external_import(name: string): boolean {
      for (const middleware of this.middlewares) {
         if (middleware.resolve_import) {
            const meta = middleware.resolve_import(name);

            if (meta) {
               this.register_import(name, meta.params, meta.return_type);

               return true;
            }
         }
      }

      return false;
   }

   z_$get_active_source_map(): SourceMap {
      const cached_source = this.file_source_contents.get(this.file_path);

      if (cached_source != null) {
         let sm = this.z_$source_map_cache.get(this.file_path);

         if (!sm) {
            sm = new SourceMap(cached_source);

            this.z_$source_map_cache.set(this.file_path, sm);
         }

         return sm;
      }

      if (
         this.source_code === '<bundled>'
         || !this.file_path
         || this.file_path === '<bundled>'
      ) {
         return this.z_$source_map;
      }

      let sm = this.z_$source_map_cache.get(this.file_path);

      if (!sm) {
         sm = new SourceMap(this.source_code);

         this.z_$source_map_cache.set(this.file_path, sm);
      }

      return sm;
   }

   z_$get_active_named_source(): NamedSource {
      if (this.z_$named_source_cache.has(this.file_path)) {
         return this.z_$named_source_cache.get(this.file_path)!;
      }

      const content = this.file_source_contents.get(this.file_path) ?? this.source_code;
      const src = new NamedSource(this.file_path, content);
      this.z_$named_source_cache.set(this.file_path, src);

      return src;
   }

   get_source_for_file(path: string): SourceCode | undefined {
      if (this.z_$named_source_cache.has(path)) {
         return this.z_$named_source_cache.get(path)!;
      }

      const content = this.file_source_contents.get(path);

      if (!content) {
         return;
      }

      const src = new NamedSource(path, content);
      this.z_$named_source_cache.set(path, src);

      return src;
   }
}