'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/layout/resolver.ts
 */

// ./src/engine/packages/guerrero/guerrero-core/src/layout/resolver.ts
import type { MetadataProperty, BinaryTypeInfo, UnionVariantMetadata, SchemaLayout, InterfaceMetadata } from '@eldritch-engine/type-utils/guerrero/index';
import type { TypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import type { ITypeResolver, ResolvedTypeInfo } from '@eldritch-engine/type-utils/builder/resolver';
import type { ICodegenStrategy } from '@eldritch-engine/type-utils/guerrero/codegen';

import { ENV } from '@eldritch-engine/utils/env';

import { TypeParser, stringify_type_node } from '@self/layout/parser';

import { POINTER_SIZE } from '@self/runtime/allocator/constants';

export class TypeResolver implements ITypeResolver {
   readonly registry: IBuildTimeRegistry;
   strategy?: ICodegenStrategy;

   readonly cache = new Map<string, ResolvedTypeInfo>();
   readonly active_resolutions = new Set<string>();

   validation_mode: 'strict' | 'loose' = 'strict';

   alias_resolver?: (name: string) => {
      original_name: string;
      file_path: string;
   } | undefined;

   constructor(
      registry: IBuildTimeRegistry,
      strategy?: ICodegenStrategy
   ) {
      this.registry = registry;
      this.strategy = strategy;
   }

   resolve(
      type_string: string,
      is_optional_from_prop: boolean = false,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): ResolvedTypeInfo {
      if (type_string.startsWith('unknown_')) {
         console.error(`type '${type_string}' starts with unknown, returning mock data; you should probably fix this. originated from '${context_file_path}' (not the cause of)`);

         return {
            type_node: {
               kind: 'identifier',
               name: type_string
            },
            binary_type_info: {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_ptr: true,
               is_dynamic: true,
               has_dynamic_data: true,
               is_optional: true
            },
            canonical_string: type_string,
            is_builtin: false,
            is_branded: false
         };
      }
      const effective_context_path = context_file_path
         ?? this.strategy?.current_file_path;

      const resolution_key = `${type_string}|${is_optional_from_prop}|${effective_context_path}`;

      if (this.active_resolutions.has(resolution_key)) {
         if (ENV.VERBOSE_BUILDTIME) {
            console.warn(`recursion detected for type: '${type_string}'. breaking loop with pointer fallback`);
         }

         return {
            type_node: {
               kind: 'identifier',
               name: type_string
            },
            binary_type_info: {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_ptr: true,
               is_dynamic: true,
               has_dynamic_data: true
            },
            canonical_string: type_string,
            is_builtin: false,
            is_branded: false
         };
      }

      this.active_resolutions.add(resolution_key);

      try {
         let node: TypeNode;

         try {
            node = new TypeParser(type_string.trim()).parse();
         } catch (e) {
            throw new Error(`failed to parse type string '${type_string}'. reason: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
         }

         if (effective_context_path) {
            node = this.z_$expand_typeof_nodes_recursively(node, effective_context_path);
         }

         if (is_optional_from_prop) {
            switch (node.kind) {
               case 'null': {
                  break;
               }

               case 'union': {
                  if (!node.variants.some((v) => v.kind === 'null')) {
                     node.variants.push(
                        {
                           kind: 'null'
                        }
                     );
                  }

                  break;
               }

               default: {
                  node = {
                     kind: 'union',
                     variants: [
                        node,
                        {
                           kind: 'null'
                        }
                     ],
                  };

                  break;
               }
            }
         }

         let resolved_source_path: string | undefined;

         if (effective_context_path) {
            this.z_$resolve_identifiers_in_node(node, effective_context_path);

            if (
               node.kind === 'identifier'
               && node.path
            ) {
               resolved_source_path = node.path;
            }
         }

         let binary_type_info: BinaryTypeInfo | undefined;
         let is_builtin = false;

         const canonical_name_pre = node.kind === 'identifier'
            ? node.name
            : undefined;

         const meta_pre = canonical_name_pre
            ? this.registry.get_class_metadata(
               canonical_name_pre,
               node.kind === 'identifier' ? node.path : undefined,
               effective_context_path
            )
            : undefined;

         const is_explicit_reflectable_struct = meta_pre?.is_reflectable === true
            && meta_pre?.definition_type === 'struct';

         if (
            this.strategy
            && !is_explicit_reflectable_struct
         ) {
            binary_type_info = this.strategy.get_binary_info_for_node(
               this,
               //
               node,
               prop_metadata,
               effective_context_path
            );

            if (binary_type_info) {
               is_builtin = true;
            }
         }

         if (!is_builtin) {
            const lookup_name = node.kind === 'generic'
               ? node.name
               : (
                  node.kind === 'identifier'
                     ? node.name : undefined
               );

            if (
               lookup_name
               && effective_context_path
            ) {
               const alias_meta = this.registry.get_type_alias_metadata(lookup_name, effective_context_path);

               if (
                  alias_meta?.params
                  && alias_meta.params.length > 0
               ) {
                  const mapping = new Map<string, TypeNode>();
                  const provided_args = node.kind === 'generic' ? node.type_arguments : [];

                  let can_substitute = true;

                  for (let i = 0; i < alias_meta.params.length; i++) {
                     const param = alias_meta.params[i]!;
                     const arg = provided_args[i] ?? param.default;

                     if (!arg) {
                        if (node.kind !== 'generic') {
                           can_substitute = false;

                           break;
                        }

                        throw new Error(`type alias '${lookup_name}' requires ${alias_meta.params.length} type arguments, but only ${provided_args.length} were provided and no default exists. context: '${effective_context_path}'`);
                     }

                     mapping.set(param.name, arg);
                  }

                  if (can_substitute) {
                     const substituted_node = this.z_$substitute_generics(alias_meta.target_type_node, mapping);
                     const substituted_string = stringify_type_node(substituted_node);

                     if (ENV.VERBOSE_BUILDTIME) {
                        console.info(`resolved generic alias '${lookup_name}' -> '${substituted_string}'`);
                     }

                     const result = this.resolve(substituted_string, false, prop_metadata, alias_meta.file_path);

                     if (this.z_$get_marker_kind(result.type_node)) {
                        return {
                           ...result,
                           canonical_string: stringify_type_node(node),
                           type_node: node
                        };
                     }

                     return result;
                  }
               }
            }

            let alias_target = effective_context_path
               ? this.registry.get_type_alias_target(type_string, effective_context_path)
               : undefined;

            let alias_context_path = effective_context_path;

            if (
               !alias_target
               && effective_context_path
               && node.kind === 'identifier'
            ) {
               const resolved_id = this.registry.resolve_canonical_identifier(type_string, effective_context_path);

               if (
                  resolved_id
                  && resolved_id.file_path !== effective_context_path
               ) {
                  alias_target = this.registry.get_type_alias_target(resolved_id.name, resolved_id.file_path);

                  if (alias_target) {
                     alias_context_path = resolved_id.file_path;
                  }
               }
            }

            if (alias_target) {
               const result = this.resolve(alias_target, false, prop_metadata, alias_context_path);

               if (this.z_$get_marker_kind(result.type_node)) {
                  return {
                     ...result,
                     canonical_string: stringify_type_node(node),
                     type_node: node
                  };
               }

               return result;
            }
         }

         if (
            node.kind === 'identifier'
            && effective_context_path
         ) {
            const resolved_id = this.registry.resolve_canonical_identifier(node.name, effective_context_path);
            const canonical_id = `${resolved_id.file_path}::${resolved_id.name}`;

            if (this.registry.distributed_definitions.has(canonical_id)) {
               const aggregator_name = this.registry.distributed_definitions.get(canonical_id)!;

               return this.resolve(aggregator_name, false, prop_metadata, effective_context_path);
            }
         }

         const cache_key = `${type_string}|${is_optional_from_prop}|${prop_metadata?.enum_base_type ?? ''}|${effective_context_path ?? ''}`;

         if (this.cache.has(cache_key)) {
            const cached = this.cache.get(cache_key)!;

            if (
               cached.schema_layout
               && cached.schema_layout.total_size === -1
            ) {
               const lookup_name = node.kind === 'identifier'
                  ? node.name
                  : cached.canonical_string;

               const target_path = node.kind === 'identifier'
                  ? node.path
                  : undefined;

               const real_layout = this.registry.get_schema_layout(
                  lookup_name,
                  target_path,
                  effective_context_path
               );

               if (
                  real_layout
                  && real_layout.total_size !== -1
               ) {
                  const updated: ResolvedTypeInfo = {
                     ...cached,
                     schema_layout: real_layout,
                     binary_type_info: {
                        ...cached.binary_type_info,
                        size: real_layout.total_size,
                        alignment: real_layout.alignment,
                        has_dynamic_data: real_layout.has_dynamic_data,
                        element_count: cached.binary_type_info.element_count
                     }
                  };

                  this.cache.set(cache_key, updated);

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`refreshed placeholder for '${type_string}' with valid layout (size=${real_layout.total_size})`);
                  }

                  return updated;
               }
            }

            if (
               node.kind === 'identifier'
               && cached.schema_layout
            ) {
               const lookup_name = node.name;
               const target_path = node.path;

               const real_layout = this.registry.get_schema_layout(
                  lookup_name,
                  target_path,
                  effective_context_path
               );

               if (
                  real_layout
                  && real_layout !== cached.schema_layout
                  && real_layout.total_size !== -1
               ) {
                  const updated: ResolvedTypeInfo = {
                     ...cached,
                     schema_layout: real_layout,
                     binary_type_info: {
                        ...cached.binary_type_info,
                        size: real_layout.total_size,
                        alignment: real_layout.alignment,
                        has_dynamic_data: real_layout.has_dynamic_data,
                        is_nested_struct: true,
                        is_ptr: false
                     }
                  };

                  this.cache.set(cache_key, updated);

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`updated cached layout for '${type_string}' with definitive registry layout (size=${real_layout.total_size}, props=${real_layout.properties.length})`);
                  }

                  return updated;
               }
            }

            return cached;
         }

         if (ENV.VERBOSE_BUILDTIME) {
            console.info(`received resolve request for type string: '${type_string}' (in ${effective_context_path ?? 'unknown'})`);
         }

         if (
            this.alias_resolver
            && node.kind === 'identifier'
         ) {
            const alias_hit = this.alias_resolver(node.name);

            if (alias_hit) {
               node.name = alias_hit.original_name;
               node.path = alias_hit.file_path;
               resolved_source_path = alias_hit.file_path;
            }
         }

         if (node.kind === 'intersection') {
            const flattened_parts = this.z_$flatten_intersection(node);
            const marker_kind = this.z_$get_marker_kind(node);

            if (marker_kind) {
               const significant_parts = flattened_parts.filter(n => !this.z_$is_marker_node(n));

               if (significant_parts.length >= 1) {
                  const implementation_type_str = stringify_type_node(significant_parts[0]!);

                  const implementation_result = this.resolve(
                     implementation_type_str,
                     false,
                     prop_metadata,
                     effective_context_path
                  );

                  const final_result: ResolvedTypeInfo = {
                     ...implementation_result,
                     type_node: node,
                     canonical_string: stringify_type_node(node),
                     is_branded: true
                  };

                  this.cache.set(cache_key, final_result);

                  return final_result;
               }
            }

            const is_guerrero_branded = flattened_parts.some(n => this.z_$is_marker_node(n));
            const significant_parts = flattened_parts.filter(n => !this.z_$is_marker_node(n));

            if (
               is_guerrero_branded
               && significant_parts.length >= 1
            ) {
               let layout_node: TypeNode | undefined;
               let logic_node: TypeNode | undefined;

               for (const part of significant_parts) {
                  const can_be_layout = this.strategy?.propgens
                     .some((p) => p.can_handle_as_standalone?.(part));

                  if (can_be_layout) {
                     layout_node = part;
                  } else if (part.kind === 'identifier') {
                     logic_node = part;
                  }
               }

               const target_node = layout_node ?? significant_parts[0]!;

               const resolved_layout = this.resolve(
                  stringify_type_node(target_node),
                  false,
                  prop_metadata,
                  effective_context_path
               );

               let is_builtin = resolved_layout.is_builtin;

               if (
                  logic_node
                  && this.strategy
               ) {
                  const logic_info = this.strategy.get_binary_info_for_node(
                     this,
                     //
                     logic_node,
                     undefined,
                     effective_context_path
                  );

                  is_builtin = !!logic_info;
               }

               if (
                  logic_node
                  && logic_node.kind === 'identifier'
                  && resolved_layout.schema_layout
               ) {
                  const meta = this.registry.get_class_metadata(logic_node.name, logic_node.path, effective_context_path);

                  if (meta) {
                     const layout_to_store = {
                        ...resolved_layout.schema_layout,
                        class_name: logic_node.name
                     };

                     this.registry.store_layout(logic_node.name, meta.file_path, layout_to_store);
                  }
               }

               const final_result: ResolvedTypeInfo = {
                  ...resolved_layout,
                  canonical_string: logic_node
                     ? stringify_type_node(logic_node)
                     : resolved_layout.canonical_string,
                  is_builtin: is_builtin,
                  is_branded: true
               };

               this.cache.set(cache_key, final_result);

               return final_result;
            }

            if (significant_parts.length === 1) {
               const inner_type_str = stringify_type_node(significant_parts[0]!);
               const result = this.resolve(inner_type_str, false, prop_metadata, effective_context_path);

               this.cache.set(cache_key, result);

               return result;
            }

            if (significant_parts.length > 1) {
               node = {
                  kind: 'intersection',
                  types: significant_parts
               };
            }
         }

         if (!binary_type_info) {
            binary_type_info = this.z_$get_binary_type_info_fallback(node, prop_metadata, effective_context_path);
            is_builtin = false;
         }

         const canonical_string = stringify_type_node(node);

         let schema_layout: SchemaLayout | undefined;
         let interface_metadata: InterfaceMetadata | undefined;

         switch (true) {
            case (
               !is_builtin
               && node.kind === 'identifier'
            ): {
                  let lookup_name = node.name;
                  let target_path = node.path;

                  if (this.alias_resolver) {
                     const resolved = this.alias_resolver(node.name);

                     if (resolved) {
                        lookup_name = resolved.original_name;
                        target_path = resolved.file_path;
                        resolved_source_path = target_path;
                     }
                  }

                  if (ENV.VERBOSE_BUILDTIME) {
                     console.log(`lookup schema for ${lookup_name}`);
                  }

                  schema_layout = this.registry.get_schema_layout(
                     lookup_name,
                     target_path,
                     effective_context_path
                  );

                  if (ENV.VERBOSE_BUILDTIME) {
                     if (schema_layout) {
                        console.log(`layout for ${lookup_name} has ${schema_layout.properties.length} props`);
                     } else {
                        console.log(`no layout for ${lookup_name}`);
                     }
                  }

                  if (!schema_layout) {
                     interface_metadata = this.registry.get_interface_metadata(
                        lookup_name,
                        target_path,
                        effective_context_path
                     );

                     if (interface_metadata) {
                        binary_type_info = {
                           size: POINTER_SIZE,
                           alignment: POINTER_SIZE,
                           is_ptr: true,
                           is_dynamic: true,
                           has_dynamic_data: true
                        };
                     }
                  }

                  break;
               }

            case (
               is_builtin
               && !!this.strategy
               && this.strategy.propgens.some(p => p.can_handle_as_standalone?.(node))
            ): {
                  const view_info = this.strategy.get_or_generate_view_and_schema_for_type(
                     type_string,
                     effective_context_path
                  );

                  schema_layout = view_info.schema;

                  break;
               }

            default: {
               if (
                  is_builtin
                  || node.kind !== 'identifier'
               ) {
                  schema_layout = {
                     class_name: canonical_string,
                     total_size: binary_type_info.size,
                     alignment: binary_type_info.alignment,
                     has_dynamic_data: binary_type_info.has_dynamic_data ?? false,
                     properties: []
                  };
               }

               break;
            }
         }

         const result: ResolvedTypeInfo = {
            type_node: node,
            binary_type_info,
            canonical_string,
            schema_layout,
            interface_metadata,
            is_builtin,
            source_path: resolved_source_path,
            is_branded: is_explicit_reflectable_struct
               || this.z_$is_marker_node(node)
               || !!this.z_$get_marker_kind(node)
         };

         this.cache.set(cache_key, result);

         return result;
      } finally {
         this.active_resolutions.delete(resolution_key);
      }
   }

   z_$expand_typeof_nodes_recursively(
      node: TypeNode,
      context_path: string
   ): TypeNode {
      switch (node.kind) {
         case 'typeof': {
            let lookup_name = node.name;
            let target_path = context_path;

            if (this.alias_resolver) {
               const resolved_alias = this.alias_resolver(node.name);

               if (resolved_alias) {
                  lookup_name = resolved_alias.original_name;
                  target_path = resolved_alias.file_path;
               }
            }

            const resolved_id = this.registry.resolve_canonical_identifier(lookup_name, target_path);
            const constant_meta = this.registry.constants.get(resolved_id.file_path)?.get(resolved_id.name);

            if (
               !constant_meta
               || !constant_meta.has_value
            ) {
               throw new Error(`failed to resolve 'typeof ${node.name}': symbol not found or has no static value in context ${resolved_id.file_path}`);
            }

            const val = constant_meta.value;
            let replacement: TypeNode;

            switch (typeof val) {
               case 'string': {
                  try {
                     replacement = new TypeParser(val).parse();

                     this.z_$resolve_identifiers_in_node(replacement, resolved_id.file_path);
                  } catch {
                     replacement = {
                        kind: 'string_literal',
                        value: val
                     };
                  }

                  break;
               }

               case 'number':
               case 'boolean':
               case 'bigint': {
                  replacement = {
                     kind: 'identifier',
                     name: String(val)
                  };

                  break;
               }

               default: {
                  throw new Error(`'typeof ${node.name}' resolved to unsupported value type: ${typeof val}`);
               }
            }

            return this.z_$expand_typeof_nodes_recursively(replacement, resolved_id.file_path);
         }

         case 'generic': {
            return {
               ...node,
               type_arguments: node.type_arguments
                  .map((arg) => this.z_$expand_typeof_nodes_recursively(arg, context_path))
            };
         }

         case 'array': {
            return {
               ...node,
               element_type: this.z_$expand_typeof_nodes_recursively(node.element_type, context_path)
            };
         }

         case 'union': {
            return {
               ...node,
               variants: node.variants
                  .map((v) => this.z_$expand_typeof_nodes_recursively(v, context_path))
            };
         }

         case 'intersection': {
            return {
               ...node,
               types: node.types
                  .map((t) => this.z_$expand_typeof_nodes_recursively(t, context_path))
            };
         }

         case 'tuple': {
            return {
               ...node,
               element_types: node.element_types
                  .map((e) => this.z_$expand_typeof_nodes_recursively(e, context_path))
            };
         }

         default: {
            return node;
         }
      }
   }

   z_$substitute_generics(
      node: TypeNode,
      mapping: Map<string, TypeNode>
   ): TypeNode {
      switch (node.kind) {
         case 'identifier': {
            if (mapping.has(node.name)) {
               return structuredClone(mapping.get(node.name))!;
            }

            return {
               ...node
            };
         }

         case 'array': {
            return {
               ...node,
               element_type: this.z_$substitute_generics(node.element_type, mapping)
            };
         }

         case 'generic': {
            return {
               ...node,
               type_arguments: node.type_arguments
                  .map((arg) => this.z_$substitute_generics(arg, mapping))
            };
         }

         case 'union': {
            return {
               ...node,
               variants: node.variants
                  .map((v) => this.z_$substitute_generics(v, mapping))
            };
         }

         case 'intersection': {
            return {
               ...node,
               types: node.types
                  .map((t) => this.z_$substitute_generics(t, mapping))
            };
         }

         case 'tuple': {
            return {
               ...node,
               element_types: node.element_types
                  .map((e) => this.z_$substitute_generics(e, mapping))
            };
         }

         default: {
            return {
               ...node
            };
         }
      }
   }

   z_$flatten_intersection(node: TypeNode): TypeNode[] {
      if (node.kind === 'intersection') {
         return node.types
            .flatMap((t) => this.z_$flatten_intersection(t));
      }

      return [node];
   }

   z_$is_marker_node(node: TypeNode): boolean {
      if (node.kind === 'object') {
         return node.properties
            .some((p) => (p.key === 'z_$guerrero' || p.key === 'z_$tddi')
               && p.value === true);
      }

      return false;
   }

   z_$get_marker_kind(node: TypeNode): string | undefined {
      if (node.kind === 'object') {
         const kind_prop = node.properties.find(p => p.key === 'z_$kind');

         if (
            kind_prop
            && typeof kind_prop.value === 'string'
         ) {
            return kind_prop.value;
         }
      }

      if (node.kind === 'intersection') {
         for (const part of node.types) {
            const kind = this.z_$get_marker_kind(part);

            if (kind) {
               return kind;
            }
         }
      }

      return;
   }

   z_$has_marker_kind(node: TypeNode): boolean {
      return this.z_$get_marker_kind(node) != null;
   }

   z_$resolve_identifiers_in_node(
      node: TypeNode,
      context_file_path: string
   ): void {
      switch (node.kind) {
         case 'identifier': {
            let lookup_name = node.name;
            let target_path = context_file_path;

            if (this.alias_resolver) {
               const resolved_alias = this.alias_resolver(node.name);

               if (resolved_alias) {
                  lookup_name = resolved_alias.original_name;
                  target_path = resolved_alias.file_path;
               }
            }

            const resolved = this.registry.resolve_canonical_identifier(lookup_name, target_path);

            if (
               resolved
               && resolved.name
            ) {
               node.name = resolved.name;

               if (resolved.file_path) {
                  node.path = resolved.file_path;
               }
            }

            break;
         }

         case 'generic': {
            for (const arg of node.type_arguments) {
               this.z_$resolve_identifiers_in_node(arg, context_file_path);
            }

            break;
         }

         case 'array': {
            this.z_$resolve_identifiers_in_node(node.element_type, context_file_path);

            break;
         }

         case 'tuple': {
            for (const el of node.element_types) {
               this.z_$resolve_identifiers_in_node(el, context_file_path);
            }

            break;
         }

         case 'union': {
            for (const v of node.variants) {
               this.z_$resolve_identifiers_in_node(v, context_file_path);
            }

            break;
         }

         case 'intersection': {
            for (const t of node.types) {
               this.z_$resolve_identifiers_in_node(t, context_file_path);
            }

            break;
         }

         case 'typeof': {
            let lookup_name = node.name;
            let target_path = context_file_path;

            if (this.alias_resolver) {
               const resolved_alias = this.alias_resolver(node.name);

               if (resolved_alias) {
                  lookup_name = resolved_alias.original_name;
                  target_path = resolved_alias.file_path;
               }
            }

            const resolved = this.registry.resolve_canonical_identifier(lookup_name, target_path);

            node.name = resolved.name;
            node.path = resolved.file_path;

            break;
         }
      }
   }

   z_$get_binary_type_info_fallback(
      node: TypeNode,
      prop_metadata?: MetadataProperty,
      context_file_path?: string
   ): BinaryTypeInfo {
      switch (node.kind) {
         case 'null': {
            return {
               size: 0,
               alignment: 1,
               is_optional: true
            };
         }

         case 'string_literal': {
            return {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_dynamic: true,
               has_dynamic_data: true,
               is_ptr: true
            };
         }

         case 'array': {
            return {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_dynamic: true,
               has_dynamic_data: true,
               is_ptr: true,
               element_type: stringify_type_node(node.element_type)
            };
         }

         case 'generic': {
            return {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_dynamic: true,
               has_dynamic_data: true,
               is_ptr: true
            };
         }

         case 'union': {
            const non_null_variants = node.variants
               .filter(s => s.kind !== 'null')
               .map(
                  (variant_node) => {
                     const variant_type_str = stringify_type_node(variant_node);

                     const info = this.resolve(
                        variant_type_str,
                        false,
                        // @ts-expect-error
                        {
                           ...prop_metadata,
                           type: variant_type_str
                        },
                        context_file_path
                     );

                     return {
                        node: variant_node,
                        binary_info: info.binary_type_info,
                        schema: info.schema_layout
                     };
                  }
               );

            if (non_null_variants.every(v => v.binary_info.is_ptr)) {
               const variants_meta: UnionVariantMetadata[] = non_null_variants
                  .map((v, i) => ({
                     type_string: stringify_type_node(v.node),
                     tag: i + 1,
                     binary_info: v.binary_info,
                     schema: v.schema,
                  }));

               const has_dynamic_data = non_null_variants
                  .some((v) => v.binary_info.has_dynamic_data);

               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_dynamic: true,
                  has_dynamic_data: has_dynamic_data,
                  is_ptr: true,
                  is_optional: true,
                  is_union: true,
                  variants: variants_meta,
               };
            }

            let max_size = 0;
            let max_alignment = 1;
            let has_dynamic_data = false;

            const final_variants_meta: UnionVariantMetadata[] = non_null_variants
               .map(
                  (v, i) => {
                     max_size = Math.max(max_size, v.binary_info.size);
                     max_alignment = Math.max(max_alignment, v.binary_info.alignment);

                     if (v.binary_info.has_dynamic_data) {
                        has_dynamic_data = true;
                     }

                     return {
                        type_string: stringify_type_node(v.node),
                        tag: i + 1,
                        binary_info: v.binary_info,
                        schema: v.schema,
                     };
                  }
               );

            const data_offset = (1 + (max_alignment - 1)) & ~(max_alignment - 1);
            const total_size = data_offset + max_size;

            return {
               is_union: true,
               size: total_size,
               alignment: max_alignment,
               variants: final_variants_meta,
               has_dynamic_data: has_dynamic_data,
               is_optional: true,
            };
         }

         case 'function': {
            return {
               size: POINTER_SIZE,
               alignment: POINTER_SIZE,
               is_dynamic: true,
               has_dynamic_data: true,
               is_ptr: true
            };
         }

         case 'identifier': {
            const name = node.name;

            if (
               name === 'true'
               || name === 'false'
            ) {
               return {
                  size: 1,
                  alignment: 1,
                  is_optional: false
               };
            }

            // TODO: don't hard code this shit
            if (
               name === 'boolean'
               || name === 'number'
               || name === 'string'
               || name === 'any'
               || name === 'unknown'
            ) {
               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_ptr: true,
                  is_dynamic: true,
                  has_dynamic_data: true
               };
            }

            if (!Number.isNaN(Number(name))) {
               return {
                  size: 4,
                  alignment: 4
               };
            }

            if (name.startsWith('___intr_')) {
               return {
                  size: 0,
                  alignment: 1,
                  is_nested_struct: true
               };
            }

            if (name === 'Struct') {
               return {
                  size: 0,
                  alignment: 1,
                  is_nested_struct: true
               };
            }

            if (name === 'PointerView') {
               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_ptr: true,
                  has_dynamic_data: false
               };
            }

            if (this.registry.distributed_enums.has(name)) {
               const bucket = this.registry.distributed_enums.get(name)!;
               const count = bucket.members.size;

               let size = 1;

               if (count > 255) {
                  size = 2;
               }

               if (count > 65535) {
                  size = 4;
               }

               return {
                  size: size,
                  alignment: size,
                  is_enum: true
               };
            }

            let lookup_name = name;
            let target_path = context_file_path;

            if (this.alias_resolver) {
               const resolved_alias = this.alias_resolver(name);

               if (resolved_alias) {
                  lookup_name = resolved_alias.original_name;
                  target_path = resolved_alias.file_path;
               }
            }

            const enum_meta = this.registry.get_class_metadata(lookup_name, undefined, target_path);

            if (enum_meta?.definition_type === 'enum') {
               throw new Error(`strategy failed to provide binary info for enum '${name}'. ensure the appropriate propgen is active`);
            }

            if (enum_meta?.is_abstract) {
               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_abstract_type: true,
                  has_dynamic_data: true,
                  is_ptr: true,
                  is_dynamic: true
               };
            }

            const layout = this.registry.get_schema_layout(lookup_name, node.path, target_path);

            if (layout) {
               return {
                  size: layout.total_size,
                  alignment: layout.alignment,
                  is_nested_struct: true,
                  has_dynamic_data: layout.has_dynamic_data
               };
            }

            const interface_meta = this.registry.get_interface_metadata(lookup_name, node.path, target_path);

            if (interface_meta) {
               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_ptr: true,
                  is_dynamic: true,
                  has_dynamic_data: true
               };
            }

            if (
               this.validation_mode === 'loose'
               || ENV.BUILDTIME_GUERRERO_IGNORE_TYPE_ERRORS
               || !context_file_path
            ) {
               return {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE,
                  is_ptr: true,
                  is_dynamic: true,
                  has_dynamic_data: true
               };
            }

            throw new Error(`unknown struct type '${stringify_type_node(node)}' in file '${context_file_path}'`);
         }

         case 'typeof': {
            throw new Error(`internal error: 'typeof' node reached binary info fallback`);
         }
      }

      throw new Error(`unsupported structural type '${stringify_type_node(node)}' at core level`);
   }
}