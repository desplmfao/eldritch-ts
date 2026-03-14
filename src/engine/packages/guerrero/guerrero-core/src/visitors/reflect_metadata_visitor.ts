'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/src/visitors/reflect_metadata_visitor.ts
 */

import { Visitor } from '@swc/core/Visitor';
import type * as swc from '@swc/core/index';

import type {
   MetadataClassExtracted,
   RegistryRequest,
   FunctionMetadata,
   InterfaceMetadata,
   TypeAliasMetadata,
   ConstantMetadata
} from '@eldritch-engine/type-utils/guerrero/index';

import type { ImportInfo } from '@eldritch-engine/type-utils/tddi/index';

import type { IBuildTimeRegistry } from '@eldritch-engine/type-utils/builder/registry';
import { FileOrigin } from '@eldritch-engine/type-utils/builder/origin';

import { SourceMap } from '@self/visitors/utils/source_map';

import { handle_module } from '@self/visitors/metadata/handlers/module';
import { handle_class_declaration, handle_class_property } from '@self/visitors/metadata/handlers/class';
import { handle_enum_declaration } from '@self/visitors/metadata/handlers/enum';
import { handle_interface_declaration } from '@self/visitors/metadata/handlers/interface';
import { handle_function_declaration } from '@self/visitors/metadata/handlers/function';
import { handle_type_alias_declaration } from '@self/visitors/metadata/handlers/type_alias';

export class ReflectMetadataVisitor extends Visitor {
   source_code: string;

   collected_metadata: Map<string, MetadataClassExtracted> = new Map();
   collected_aliases: Map<string, string> = new Map();
   collected_requests: RegistryRequest[] = [];

   collected_functions: FunctionMetadata[] = [];
   collected_interfaces: InterfaceMetadata[] = [];
   collected_type_aliases: TypeAliasMetadata[] = [];
   collected_constants: ConstantMetadata[] = [];

   import_map: Map<string, ImportInfo>;
   registry: IBuildTimeRegistry;

   current_class_metadata?: MetadataClassExtracted;

   file_span_start: number = 0;
   file_path: string;
   file_origin: FileOrigin;

   source_map: SourceMap;

   warn_fn: (message: string) => void;
   log_fn: (message: string) => void;

   z_$verbose: boolean;
   z_$capture_docs: boolean;

   is_in_test_file: boolean;
   local_constants = new Map<string, any>();

   constructor(
      source_code: string,
      import_map: Map<string, ImportInfo>,
      file_path: string,
      warn_fn: (message: string) => void,
      log_fn: (message: string) => void,
      verbose: boolean,
      file_origin: FileOrigin,
      registry: IBuildTimeRegistry,
      capture_docs: boolean = false
   ) {
      super();

      this.source_code = source_code;
      this.import_map = import_map;
      this.file_path = file_path;
      this.warn_fn = warn_fn;
      this.log_fn = log_fn;
      this.file_origin = file_origin;
      this.registry = registry;

      this.z_$verbose = verbose;
      this.z_$capture_docs = capture_docs;

      this.is_in_test_file = file_path.includes('/tests/');
      this.source_map = new SourceMap(source_code);
   }

   get_collected_metadata(): ReadonlyMap<string, MetadataClassExtracted> {
      return this.collected_metadata;
   }

   get_collected_aliases(): ReadonlyMap<string, string> {
      return this.collected_aliases;
   }

   get_collected_requests(): RegistryRequest[] {
      return this.collected_requests;
   }

   get_collected_docs() {
      return {
         functions: this.collected_functions,
         interfaces: this.collected_interfaces,
         type_aliases: this.collected_type_aliases,
         constants: this.collected_constants
      };
   }

   override visitModule(module: swc.Module): swc.Module {
      return handle_module(this, module);
   }

   override visitScript(script: swc.Script): swc.Script {
      this.current_class_metadata = undefined;
      this.file_span_start = script.span.start;

      return super.visitScript(script);
   }

   override visitTsInterfaceDeclaration(decl: swc.TsInterfaceDeclaration): swc.TsInterfaceDeclaration {
      return handle_interface_declaration(this, decl);
   }

   override visitFunctionDeclaration(decl: swc.FunctionDeclaration): swc.FunctionDeclaration {
      return handle_function_declaration(this, decl);
   }

   override visitTsEnumDeclaration(decl: swc.TsEnumDeclaration): swc.TsEnumDeclaration {
      return handle_enum_declaration(this, decl);
   }

   override visitClassDeclaration(decl: swc.ClassDeclaration, is_exported: boolean = false): swc.Declaration {
      return handle_class_declaration(this, decl, is_exported);
   }

   override visitClassProperty(prop: swc.ClassProperty | swc.PrivateProperty): swc.ClassProperty | swc.PrivateProperty {
      return handle_class_property(this, prop);
   }

   override visitTsTypeAliasDeclaration(decl: swc.TsTypeAliasDeclaration): swc.TsTypeAliasDeclaration {
      return handle_type_alias_declaration(this, decl);
   }

   override visitStatement(stmt: swc.Statement): swc.Statement {
      // @ts-expect-error
      if (stmt.type === 'UsingDeclaration') {
         return stmt;
      }

      return super.visitStatement(stmt);
   }

   override visitTsType(node: swc.TsType): swc.TsType {
      return node;
   }
}