'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core-strategy-aos/src/inspector/index.ts
 */

import type { Pointer, SchemaLayout, PropertyLayout, IAllocator } from '@eldritch-engine/type-utils/guerrero/index';
import type { IViewInspector, InspectedNode, InspectionOptions } from '@eldritch-engine/type-utils/guerrero/inspector';
import type { ArrayTypeNode, IdentifierTypeNode } from '@eldritch-engine/type-utils/guerrero/parser';

import { NULLPTR, LITTLE_ENDIAN, POINTER_SIZE } from '@eldritch-engine/guerrero-core/runtime/allocator/constants';

import { TypeParser } from '@eldritch-engine/guerrero-core/layout/parser';
import { align_offset } from '@eldritch-engine/guerrero-core/layout/calculator';

import {
   OFFSET_CAPACITY as ARRAY_OFFSET_CAPACITY,
   OFFSET_ELEMENTS_PTR as ARRAY_OFFSET_ELEMENTS_PTR,
   OFFSET_LENGTH as ARRAY_OFFSET_LENGTH
} from '@self/runtime/skeletons/dynamic/array/dynamic-array';

import {
   OFFSET_COUNT as SWISS_OFFSET_COUNT,
   OFFSET_CAPACITY as SWISS_OFFSET_CAPACITY,
   OFFSET_DATA_START as SWISS_OFFSET_DATA_START,
   OFFSET_ENTRY_STRIDE as SWISS_OFFSET_ENTRY_STRIDE,
   HEADER_SIZE as SWISS_HEADER_SIZE,
   TAG_EMPTY as SWISS_TAG_EMPTY,
   TAG_DELETED as SWISS_TAG_DELETED
} from '@self/runtime/skeletons/dynamic/map/dynamic-map';

import {
   OFFSET_DENSE_PTR as SPARSESET_OFFSET_DENSE_PTR,
   OFFSET_SPARSE_PTR as SPARSESET_OFFSET_SPARSE_PTR,
   OFFSET_COUNT as SPARSESET_OFFSET_COUNT
} from '@self/runtime/skeletons/dynamic/dynamic-sparseset';

import { PRIMITIVE_TYPE_DETAILS, PRIMITIVE_TYPES } from '@self/metadata';

const ALL_AOS_TYPE_MARKERS = new Set([
   ...PRIMITIVE_TYPES,
   //
   'str',
   'blob',
   'sparseset',
   'map',
   'set',
   //
   'arr',
   'fixed_arr',
   'abstract_indexed_arr'
]);

export class ViewInspectorAos implements IViewInspector {
   inspect(
      allocator: IAllocator | undefined,
      buffer: ArrayBufferLike,
      pointer: Pointer,
      schema: SchemaLayout,
      options?: InspectionOptions
   ): InspectedNode {
      const name = schema.class_ctor?.name ?? schema.class_name ?? 'unknown';

      const root_node: InspectedNode = {
         name: name,
         type: name,
         offset: pointer,
         size: schema.total_size,
         value: `instance @0x${pointer.toString(16)}`,
         children: [],
      };

      this.z_$inspect_node_internal(root_node, buffer, pointer, schema, allocator, options);

      return root_node;
   }

   inspect_all_allocations(
      allocator: IAllocator,
      options?: InspectionOptions
   ): InspectedNode[] {
      /// #if IS_SAFETY_ENABLED
      const registry = allocator?.allocation_registry;

      if (!registry) {
         console.warn('cannot inspect all allocations: no AllocationRegistry was provided to the TlsfAllocator');

         return [];
      }

      const root_pointers = registry.get_root_pointers();
      const inspected_nodes: InspectedNode[] = [];

      for (const ptr of root_pointers) {
         const node = registry.get_node(ptr);

         if (node) {
            const schema = node.owner.z_$schema;

            if (schema) {
               inspected_nodes.push(this.inspect(allocator, allocator.buffer, ptr, schema, options));
            }
         }
      }

      return inspected_nodes;
      /// #else
      //@ts-expect-error
      console.warn('inspect_all_allocations is only available in builds with the IS_SAFETY_ENABLED build flag enabled');

      return [];
      /// #endif
   }

   z_$inspect_node_internal(
      parent_node: InspectedNode,
      buffer: ArrayBufferLike,
      base_pointer: Pointer,
      schema: SchemaLayout,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      for (const prop_layout of schema.properties) {
         const prop_offset = base_pointer + prop_layout.offset;

         const child_node: InspectedNode = {
            name: String(prop_layout.property_key),
            type: prop_layout.type,
            offset: prop_offset,
            size: prop_layout.size,
            value: undefined,
            children: [],
         };

         this.z_$dispatch_property_inspection(child_node, prop_layout, buffer, base_pointer, allocator, options);

         parent_node.children!.push(child_node);
      }
   }

   z_$dispatch_property_inspection(
      node: InspectedNode,
      prop: PropertyLayout,
      buffer: ArrayBufferLike,
      base_ptr: Pointer,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      const view = new DataView(buffer);
      const prop_ptr = base_ptr + prop.offset;

      switch (true) {
         case (prop.bit_width != null && prop.bit_offset != null): {
            this.z_$inspect_bitfield(node, prop, view, prop_ptr);

            break;
         }

         case prop.binary_info.is_abstract_type: {
            this.z_$inspect_abstract_type(node, prop, view, prop_ptr, buffer, allocator, options);

            break;
         }

         case prop.binary_info.is_dynamic: {
            this.z_$inspect_dynamic_property(node, prop, view, prop_ptr, allocator, options);

            break;
         }

         case prop.binary_info.is_union: {
            this.z_$inspect_union(node, prop, buffer, prop_ptr, allocator, options);

            break;
         }

         case (prop.binary_info.element_count != null): {
            this.z_$inspect_fixed_array(node, prop, buffer, prop_ptr, allocator, options);

            break;
         }

         case prop.binary_info.is_nested_struct: {
            this.z_$inspect_nested_struct(node, prop, buffer, prop_ptr, allocator, options);

            break;
         }

         case prop.binary_info.is_enum: {
            this.z_$inspect_enum(node, prop, view, prop_ptr);

            break;
         }

         default: {
            this.z_$inspect_primitive(node, prop, view, prop_ptr);

            break;
         }
      }
   }

   z_$inspect_primitive(
      node: InspectedNode,
      prop: PropertyLayout,
      view: DataView,
      ptr: Pointer
   ): void {
      const details = PRIMITIVE_TYPE_DETAILS.get(prop.type);

      if (details) {
         // @ts-expect-error
         const value = view[details.getter](ptr, details.needs_little_endian_arg ? LITTLE_ENDIAN : undefined);

         node.value = details.data_type === 'boolean' ? !!value : value;
      } else {
         node.is_error = true;
         node.error_message = `unknown primitive type '${prop.type}'`;
      }
   }

   z_$inspect_enum(
      node: InspectedNode,
      prop: PropertyLayout,
      view: DataView,
      ptr: Pointer
   ): void {
      const base_type = prop.enum_base_type ?? 'u8';
      const details = PRIMITIVE_TYPE_DETAILS.get(base_type)!;

      // @ts-expect-error
      const value = view[details.getter](ptr, details.needs_little_endian_arg ? LITTLE_ENDIAN : undefined);
      const member = prop.enum_members?.find(m => m.value === value);

      node.value = member ? `${member.name} (${value})` : value;

      if (!member) {
         node.is_error = true;
         node.error_message = `invalid enum value (${value}) for ${prop.type}`;
      }
   }

   z_$inspect_bitfield(
      node: InspectedNode,
      prop: PropertyLayout,
      view: DataView,
      ptr: Pointer
   ): void {
      const container_value = view.getUint32(ptr, LITTLE_ENDIAN);
      const value = (container_value >> prop.bit_offset!) & ((1 << prop.bit_width!) - 1);

      node.value = prop.type === 'bool' ? !!value : value;
   }

   z_$inspect_nested_struct(
      node: InspectedNode,
      prop: PropertyLayout,
      buffer: ArrayBufferLike,
      ptr: Pointer,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      const nested_schema = prop.get_struct_schema?.();

      if (nested_schema) {
         node.value = `struct @0x${ptr.toString(16)}`;

         this.z_$inspect_node_internal(node, buffer, ptr, nested_schema, allocator, options);
      } else {
         node.is_error = true;
         node.error_message = `schema not found for nested struct '${prop.type}'`;
      }
   }

   z_$is_dynamic_collection(type_string: string): boolean {
      if (type_string.endsWith('[]')) {
         return true;
      }

      const generic_match = type_string.match(/^(\w+)</);

      if (
         generic_match
         && ALL_AOS_TYPE_MARKERS.has(generic_match[1]!)
      ) {
         return true;
      }

      if (ALL_AOS_TYPE_MARKERS.has(type_string)) {
         return true;
      }

      return false;
   }

   z_$inspect_abstract_type(
      node: InspectedNode,
      prop: PropertyLayout,
      view: DataView,
      ptr: Pointer,
      buffer: ArrayBufferLike,
      allocator?: IAllocator,
      options?: InspectionOptions,
      override_type_id?: number
   ): void {
      const heap_ptr = view.getUint32(ptr, LITTLE_ENDIAN);

      if (heap_ptr === NULLPTR) {
         node.value = undefined;

         return;
      }

      node.value = `pointer @0x${heap_ptr.toString(16)}`;

      const header_view = new DataView(buffer);
      const type_id = override_type_id ?? header_view.getUint16(heap_ptr, LITTLE_ENDIAN);

      let resolve_fn = prop.resolve_abstract_type ?? prop.binary_info.element_schema?.resolve_abstract_type;

      if (
         !resolve_fn
         && prop.binary_info.element_schema?.properties[0]?.binary_info?.element_schema?.resolve_abstract_type
      ) {
         resolve_fn = prop.binary_info.element_schema.properties[0].binary_info.element_schema.resolve_abstract_type;
      }

      const concrete_schema = resolve_fn?.(type_id);

      if (!concrete_schema) {
         node.children?.push({
            name: '<inspection_failure>',
            type: 'schema_missing_error',
            offset: heap_ptr,
            size: 0,
            value: null,
            is_error: true,
            error_message: `unknown type id ${type_id} for abstract base '${prop.type}'`
         });

         return;
      }

      const concrete_type_name = concrete_schema.class_name
         ?? concrete_schema.class_ctor?.name
         ?? 'unknown';

      const is_indexed = override_type_id != null;
      const raw_header_size = is_indexed ? 0 : 2;
      const payload_alignment = concrete_schema.alignment;
      const payload_offset = (raw_header_size + (payload_alignment - 1)) & ~(payload_alignment - 1);
      const payload_ptr = heap_ptr + payload_offset;

      const instance_node: InspectedNode = {
         name: concrete_type_name,
         type: concrete_type_name,
         offset: payload_ptr,
         size: concrete_schema.total_size,
         value: `instance of ${concrete_type_name}`,
         children: []
      };

      const array_type_suffix = prop.binary_info.element_type?.endsWith('[]')
         ? '[]'
         : '';

      if (
         this.z_$is_dynamic_collection(concrete_type_name)
         || array_type_suffix
      ) {
         const synthetic_type = (
            array_type_suffix
            && !concrete_type_name.endsWith('[]')
         )
            ? `${concrete_type_name}[]`
            : concrete_type_name;

         const synthetic_prop: PropertyLayout = {
            property_key: synthetic_type,
            type: synthetic_type,
            offset: 0,
            size: 4,
            alignment: 4,
            order: 0,
            binary_info: {
               is_dynamic: true,
               has_dynamic_data: true,
               element_type: ((new TypeParser(synthetic_type).parse() as ArrayTypeNode).element_type as IdentifierTypeNode | undefined)?.name ?? 'any',
               element_schema: concrete_schema,
               is_ptr: true,
               is_nested_struct: !this.z_$is_dynamic_collection(synthetic_type)
                  && !PRIMITIVE_TYPES.has(synthetic_type),
               is_abstract_type: false,
               is_indexed_abstract: false
            },
            resolve_abstract_type: prop.resolve_abstract_type
         } as PropertyLayout;

         if (synthetic_prop.binary_info.is_nested_struct) {
            synthetic_prop.get_struct_schema = () => concrete_schema;
         }

         const synth_buffer = new ArrayBuffer(4);

         // TODO: make this not do this
         new DataView(synth_buffer).setUint32(0, new DataView(buffer).getUint32(payload_ptr, LITTLE_ENDIAN), LITTLE_ENDIAN);

         this.z_$inspect_dynamic_property(
            instance_node,
            synthetic_prop, new
            DataView(synth_buffer),
            0,
            allocator,
            options
         );
      } else {
         this.z_$inspect_node_internal(
            instance_node,
            buffer,
            payload_ptr,
            concrete_schema,
            allocator,
            options
         );
      }

      node.children?.push(instance_node);
   }

   z_$inspect_union(
      node: InspectedNode,
      prop: PropertyLayout,
      buffer: ArrayBufferLike,
      ptr: Pointer,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      const view = new DataView(buffer);
      const tag = view.getUint8(ptr);
      const data_offset = align_offset(ptr + 1, prop.alignment);

      if (tag === 0) {
         node.value = undefined;

         return;
      }

      const variant = prop.variants?.find((v) => v.tag === tag);

      if (!variant) {
         node.is_error = true;
         node.error_message = `unknown union tag '${tag}' for type '${prop.type}'`;

         return;
      }

      node.value = `variant '${variant.type_string}' (tag ${tag})`;

      const variant_prop_layout: PropertyLayout = {
         ...prop,
         type: variant.type_string,
         binary_info: variant.binary_info,
         offset: data_offset - ptr
      };

      if (variant.schema) {
         variant_prop_layout.get_struct_schema = () => variant.schema;
      }

      this.z_$dispatch_property_inspection(node, variant_prop_layout, buffer, ptr, allocator, options);
   }

   z_$inspect_fixed_array(
      node: InspectedNode,
      prop: PropertyLayout,
      buffer: ArrayBufferLike,
      ptr: Pointer,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      const count = prop.binary_info.element_count!;
      const element_schema = prop.binary_info.element_schema!;
      const stride = element_schema.total_size;

      for (let i = 0; i < count; i++) {
         const element_ptr = ptr + i * stride;

         const child_node: InspectedNode = {
            name: `[${i}]`,
            type: prop.binary_info.element_type!,
            offset: element_ptr,
            size: stride,
            value: undefined,
            children: []
         };

         const element_prop_layout: PropertyLayout = {
            ...prop,
            type: prop.binary_info.element_type!,
            binary_info: {
               ...element_schema.properties[0]?.binary_info,
               size: element_schema.total_size,
               alignment: element_schema.alignment,
               is_dynamic: element_schema.has_dynamic_data,
               has_dynamic_data: element_schema.has_dynamic_data,
               is_nested_struct: !this.z_$is_dynamic_collection(prop.binary_info.element_type!)
                  && !PRIMITIVE_TYPES.has(prop.binary_info.element_type!),
               is_ptr: element_schema.has_dynamic_data,
               is_abstract_type: element_schema.is_abstract_type,
               is_indexed_abstract: false,
               element_schema: element_schema.properties[0]?.binary_info.element_schema,
               element_type: element_schema.properties[0]?.binary_info.element_type
            },
            resolve_abstract_type: prop.resolve_abstract_type,
            offset: 0
         };

         if (element_prop_layout.binary_info.is_nested_struct) {
            element_prop_layout.get_struct_schema = () => element_schema;
         }

         this.z_$dispatch_property_inspection(child_node, element_prop_layout, buffer, element_ptr, allocator, options);

         node.children?.push(child_node);
      }
   }

   z_$inspect_dynamic_property(
      node: InspectedNode,
      prop: PropertyLayout,
      view: DataView,
      ptr: Pointer,
      allocator?: IAllocator,
      options?: InspectionOptions
   ): void {
      if (!allocator) {
         node.is_error = true;
         node.error_message = 'allocator required to inspect dynamic types';

         return;
      }

      const control_ptr = view.getUint32(ptr, LITTLE_ENDIAN);

      node.value = `pointer @0x${control_ptr.toString(16)}`;

      if (control_ptr === 0) {
         if (prop.binary_info.is_optional) {
            node.value = undefined;
         }

         return;
      }

      const type_node = new TypeParser(prop.type).parse();

      switch (type_node.kind) {
         case 'identifier': {
            switch (type_node.name) {
               case 'str': {
                  this.z_$inspect_dynamic_string_from_ptr(node, control_ptr, allocator);

                  break;
               }

               case 'blob': {
                  this.z_$inspect_blob_from_ptr(node, control_ptr, allocator);

                  break;
               }

               case 'sparseset': {
                  this.z_$inspect_sparseset_from_ptr(node, prop, control_ptr, allocator, options);

                  break;
               }

               default: {
                  if (type_node.name.endsWith('[]')) {
                     this.z_$inspect_dynamic_array_from_ptr(node, prop, control_ptr, allocator, options);
                  }

                  break;
               }
            }

            break;
         }

         case 'generic': {
            switch (type_node.name) {
               case 'blob': {
                  this.z_$inspect_blob_from_ptr(node, control_ptr, allocator);

                  break;
               }

               case 'arr':
               case 'abstract_indexed_arr': {
                  this.z_$inspect_dynamic_array_from_ptr(node, prop, control_ptr, allocator, options);

                  break;
               }

               case 'map': {
                  this.z_$inspect_map_from_ptr(node, prop, control_ptr, allocator, options);

                  break;
               }

               case 'set': {
                  this.z_$inspect_set_from_ptr(node, prop, control_ptr, allocator, options);

                  break;
               }
            }

            break;
         }

         case 'array': {
            this.z_$inspect_dynamic_array_from_ptr(node, prop, control_ptr, allocator, options);

            break;
         }

         default: {
            node.is_error = true;
            node.error_message = `unsupported dynamic type: ${type_node.kind}`;

            break;
         }
      }
   }

   z_$inspect_dynamic_string_from_ptr(
      node: InspectedNode,
      ptr: Pointer,
      allocator: IAllocator
   ): void {
      const string_data_view = new DataView(allocator.buffer);
      const length = string_data_view.getUint32(ptr, LITTLE_ENDIAN);

      if (length > 0) {
         const string_bytes = new Uint8Array(allocator.buffer, ptr + 4, length);

         node.children?.push({
            name: 'value',
            type: 'string',
            offset: ptr,
            size: length + 4,
            value: new TextDecoder().decode(string_bytes)
         });
      } else {
         node.children?.push({
            name: 'value',
            type: 'string',
            offset: ptr,
            size: 4,
            value: ''
         });
      }
   }

   z_$inspect_blob_from_ptr(
      node: InspectedNode,
      ptr: Pointer,
      allocator: IAllocator
   ): void {
      const blob_view = new DataView(allocator.buffer);
      const length = blob_view.getUint32(ptr, LITTLE_ENDIAN);

      node.value = `blob (${length} bytes)`;

      node.children?.push({
         name: 'length',
         type: 'u32',
         offset: ptr,
         size: 4,
         value: length
      });

      if (length > 0) {
         const preview_len = Math.min(length, 16);
         const bytes = new Uint8Array(allocator.buffer, ptr + 4, preview_len);
         const hex_preview = [...bytes].map(b => b.toString(16).padStart(2, '0')).join(' ');

         node.children?.push({
            name: 'preview',
            type: 'hex',
            offset: ptr + 4,
            size: preview_len,
            value: hex_preview + (length > preview_len ? '...' : '')
         });
      }
   }

   z_$inspect_dynamic_array_from_ptr(
      node: InspectedNode,
      prop: PropertyLayout,
      control_ptr: Pointer,
      allocator: IAllocator,
      options?: InspectionOptions
   ): void {
      const control_view = new DataView(allocator.buffer);

      const length = control_view.getUint32(control_ptr + ARRAY_OFFSET_LENGTH, LITTLE_ENDIAN);
      const capacity = control_view.getUint32(control_ptr + ARRAY_OFFSET_CAPACITY, LITTLE_ENDIAN);
      const elements_ptr = control_view.getUint32(control_ptr + ARRAY_OFFSET_ELEMENTS_PTR, LITTLE_ENDIAN);

      node.total_children_count = length;

      node.children?.push(
         {
            name: 'length',
            type: 'u32',
            offset: control_ptr + ARRAY_OFFSET_LENGTH,
            size: 4,
            value: length
         },
         {
            name: 'capacity',
            type: 'u32',
            offset: control_ptr + ARRAY_OFFSET_CAPACITY,
            size: 4,
            value: capacity
         },
         {
            name: 'elements_ptr',
            type: 'Pointer',
            offset: control_ptr + ARRAY_OFFSET_ELEMENTS_PTR,
            size: 4,
            value: `@0x${elements_ptr.toString(16)}`
         }
      );

      if (
         length === 0
         || elements_ptr === 0
      ) {
         return;
      }

      const element_schema = prop.binary_info.element_schema!;
      let stride = element_schema.total_size;

      if (element_schema.is_abstract_type) {
         stride = 4;
      }

      const start_index = options?.pagination?.start_index ?? 0;
      const count = options?.pagination?.count ?? 100;
      const end_index = Math.min(length, start_index + count);

      for (let i = start_index; i < end_index; i++) {
         const element_ptr = elements_ptr + i * stride;
         const element_type = prop.binary_info.element_type!;

         const child_node: InspectedNode = {
            name: `[${i}]`,
            type: element_type,
            offset: element_ptr,
            size: stride,
            value: undefined,
            children: []
         };

         if (prop.binary_info.is_indexed_abstract) {
            this.z_$inspect_abstract_type(
               child_node,
               prop,
               control_view,
               elements_ptr + (i * POINTER_SIZE),
               //
               allocator.buffer,
               allocator,
               options,
               i
            );
         } else {
            const is_coll = this.z_$is_dynamic_collection(element_type);
            const coll_bin_info = is_coll ? element_schema.properties[0]?.binary_info : undefined;

            const element_prop_layout: PropertyLayout = {
               ...prop,
               type: element_type,
               binary_info: {
                  ...coll_bin_info,
                  size: element_schema.total_size,
                  alignment: element_schema.alignment,
                  is_dynamic: element_schema.has_dynamic_data,
                  has_dynamic_data: element_schema.has_dynamic_data,
                  is_nested_struct: !is_coll
                     && !PRIMITIVE_TYPES.has(element_type),
                  is_ptr: element_schema.has_dynamic_data,
                  is_abstract_type: element_schema.is_abstract_type
                     || !!element_schema.resolve_abstract_type,
                  is_indexed_abstract: false,
                  element_schema: is_coll
                     ? coll_bin_info?.element_schema
                     : element_schema,
                  element_type: coll_bin_info?.element_type
               },
               resolve_abstract_type: prop.resolve_abstract_type,
               offset: 0
            };

            if (element_prop_layout.binary_info.is_nested_struct) {
               element_prop_layout.get_struct_schema = () => element_schema;
            }

            this.z_$dispatch_property_inspection(child_node, element_prop_layout, allocator.buffer, element_ptr, allocator, options);
         }

         node.children?.push(child_node);
      }
   }

   z_$inspect_map_from_ptr(
      node: InspectedNode,
      prop: PropertyLayout,
      control_ptr: Pointer,
      allocator: IAllocator,
      options?: InspectionOptions
   ): void {
      const control_view = new DataView(allocator.buffer);

      const size = control_view.getUint32(control_ptr + SWISS_OFFSET_COUNT, LITTLE_ENDIAN);
      const capacity = control_view.getUint32(control_ptr + SWISS_OFFSET_CAPACITY, LITTLE_ENDIAN);
      const data_offset = control_view.getUint32(control_ptr + SWISS_OFFSET_DATA_START, LITTLE_ENDIAN);
      const entry_stride = control_view.getUint32(control_ptr + SWISS_OFFSET_ENTRY_STRIDE, LITTLE_ENDIAN);

      node.total_children_count = size;

      node.children?.push(
         {
            name: 'size',
            type: 'u32',
            offset: control_ptr + SWISS_OFFSET_COUNT,
            size: 4,
            value: size
         },
         {
            name: 'capacity',
            type: 'u32',
            offset: control_ptr + SWISS_OFFSET_CAPACITY,
            size: 4,
            value: capacity
         }
      );

      if (size === 0) {
         return;
      }

      const key_type_string = prop.binary_info.key_type!;
      const key_schema = prop.binary_info.key_schema;
      const key_binary_info = key_schema
         ? {
            size: key_schema.total_size,
            alignment: key_schema.alignment
         }
         : PRIMITIVE_TYPE_DETAILS.get(key_type_string)
         ?? (
            key_type_string === 'str'
               ? {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE
               }
               : {
                  size: 0,
                  alignment: 0
               }
         );

      const value_type_string = prop.binary_info.element_type!;
      const value_schema = prop.binary_info.element_schema;
      const value_binary_info = value_schema
         ? {
            size: value_schema.total_size,
            alignment: value_schema.alignment
         }
         : PRIMITIVE_TYPE_DETAILS.get(value_type_string)
         ?? (
            value_type_string === 'str'
               ? {
                  size: POINTER_SIZE,
                  alignment: POINTER_SIZE
               }
               : {
                  size: 0,
                  alignment: 0
               }
         );

      const key_prop_layout: PropertyLayout = {
         property_key: 'key',
         order: 0,
         type: key_type_string,
         offset: 0,
         size: key_binary_info.size,
         alignment: key_binary_info.alignment,
         binary_info: key_schema
            ? {
               ...key_binary_info,
               is_nested_struct: true
            }
            : {
               ...key_binary_info
            }
      } as PropertyLayout;

      if (key_schema) {
         key_prop_layout.get_struct_schema = () => key_schema;
      }

      const value_prop_layout: PropertyLayout = {
         property_key: 'value',
         order: 1,
         type: value_type_string,
         offset: align_offset(key_binary_info.size, value_binary_info.alignment),
         size: value_binary_info.size,
         alignment: value_binary_info.alignment,
         binary_info: value_schema
            ? {
               ...value_binary_info,
               is_nested_struct: true
            }
            : {
               ...value_binary_info
            }
      } as PropertyLayout;

      if (value_schema) {
         value_prop_layout.get_struct_schema = () => value_schema;
      }

      const start_index = options?.pagination?.start_index ?? 0;
      const count = options?.pagination?.count ?? 100;

      let current_count = 0;
      let items_added = 0;

      const metadata_ptr = control_ptr + SWISS_HEADER_SIZE;
      const entries_base_ptr = control_ptr + data_offset;

      for (let i = 0; i < capacity && items_added < count; i++) {
         const tag = control_view.getUint8(metadata_ptr + i);

         if (
            tag === SWISS_TAG_EMPTY
            || tag === SWISS_TAG_DELETED
         ) {
            continue;
         }

         if (current_count >= start_index) {
            const entry_ptr = entries_base_ptr + (i * entry_stride);

            const entry_node: InspectedNode = {
               name: `[${current_count}]`,
               type: 'map_entry',
               offset: entry_ptr,
               size: entry_stride,
               value: undefined,
               children: []
            };

            const key_node: InspectedNode = {
               name: 'key',
               type: key_prop_layout.type,
               offset: entry_ptr + key_prop_layout.offset,
               size: key_prop_layout.size,
               value: undefined,
               children: []
            };

            if (key_prop_layout.type === 'str') {
               const str_control_ptr = control_view.getUint32(key_node.offset, LITTLE_ENDIAN);

               key_node.value = `pointer @0x${str_control_ptr.toString(16)}`;

               if (str_control_ptr !== NULLPTR) {
                  this.z_$inspect_dynamic_string_from_ptr(
                     key_node,
                     str_control_ptr,
                     allocator
                  );
               }
            } else {
               this.z_$dispatch_property_inspection(
                  key_node,
                  key_prop_layout,
                  allocator.buffer,
                  entry_ptr,
                  allocator,
                  options
               );
            }

            entry_node.children!.push(key_node);

            const value_node: InspectedNode = {
               name: 'value',
               type: value_prop_layout.type,
               offset: entry_ptr + value_prop_layout.offset,
               size: value_prop_layout.size,
               value: undefined,
               children: []
            };

            this.z_$dispatch_property_inspection(
               value_node,
               value_prop_layout,
               allocator.buffer,
               entry_ptr,
               allocator,
               options
            );

            entry_node.children!.push(value_node);

            node.children?.push(entry_node);
            items_added++;
         }

         current_count++;
      }
   }

   z_$inspect_set_from_ptr(
      node: InspectedNode,
      prop: PropertyLayout,
      control_ptr: Pointer,
      allocator: IAllocator,
      options?: InspectionOptions
   ): void {
      const control_view = new DataView(allocator.buffer);

      const size = control_view.getUint32(control_ptr + SWISS_OFFSET_COUNT, LITTLE_ENDIAN);
      const capacity = control_view.getUint32(control_ptr + SWISS_OFFSET_CAPACITY, LITTLE_ENDIAN);
      const data_offset = control_view.getUint32(control_ptr + SWISS_OFFSET_DATA_START, LITTLE_ENDIAN);
      const entry_stride = control_view.getUint32(control_ptr + SWISS_OFFSET_ENTRY_STRIDE, LITTLE_ENDIAN);

      node.total_children_count = size;

      node.children?.push(
         {
            name: 'size',
            type: 'u32',
            offset: control_ptr + SWISS_OFFSET_COUNT,
            size: 4,
            value: size
         },
         {
            name: 'capacity',
            type: 'u32',
            offset: control_ptr + SWISS_OFFSET_CAPACITY,
            size: 4,
            value: capacity
         }
      );

      if (size === 0) {
         return;
      }

      const element_type_str = prop.binary_info.element_type!;
      const element_schema = prop.binary_info.element_schema!;

      const element_prop_layout: PropertyLayout = {
         ...prop,
         type: element_type_str,
         size: element_schema.total_size,
         alignment: element_schema.alignment,
         offset: 0,
         binary_info: {
            ...element_schema,
            size: 0,
            is_nested_struct: !this.z_$is_dynamic_collection(element_type_str)
         }
      } as PropertyLayout;

      if (element_prop_layout.binary_info.is_nested_struct) {
         element_prop_layout.get_struct_schema = () => element_schema;
      }

      const start_index = options?.pagination?.start_index ?? 0;
      const count = options?.pagination?.count ?? 100;

      let current_count = 0;
      let items_added = 0;

      const metadata_ptr = control_ptr + SWISS_HEADER_SIZE;
      const entries_base_ptr = control_ptr + data_offset;

      for (let i = 0; i < capacity && items_added < count; i++) {
         const tag = control_view.getUint8(metadata_ptr + i);

         if (
            tag === SWISS_TAG_EMPTY
            || tag === SWISS_TAG_DELETED
         ) {
            continue;
         }

         if (current_count >= start_index) {
            const element_ptr = entries_base_ptr + (i * entry_stride);

            const child_node: InspectedNode = {
               name: `[${current_count}]`,
               type: element_type_str,
               offset: element_ptr,
               size: entry_stride,
               value: undefined,
               children: []
            };

            this.z_$dispatch_property_inspection(
               child_node,
               element_prop_layout,
               //
               allocator.buffer,
               element_ptr,
               allocator,
               options
            );

            node.children?.push(child_node);
            items_added++;
         }

         current_count++;
      }
   }

   z_$inspect_sparseset_from_ptr(
      node: InspectedNode,
      prop: PropertyLayout,
      control_ptr: Pointer,
      allocator: IAllocator,
      options?: InspectionOptions
   ): void {
      const control_view = new DataView(allocator.buffer);

      const count = control_view.getUint32(control_ptr + SPARSESET_OFFSET_COUNT, LITTLE_ENDIAN);

      const dense_ptr_location = control_ptr + SPARSESET_OFFSET_DENSE_PTR;
      const sparse_ptr_location = control_ptr + SPARSESET_OFFSET_SPARSE_PTR;
      const dense_control_ptr = control_view.getUint32(dense_ptr_location, LITTLE_ENDIAN);
      const sparse_control_ptr = control_view.getUint32(sparse_ptr_location, LITTLE_ENDIAN);

      node.total_children_count = count;

      node.children?.push(
         {
            name: 'size',
            type: 'u32',
            offset: control_ptr + SPARSESET_OFFSET_COUNT,
            size: 4,
            value: count
         },
         {
            name: 'dense_array_ptr',
            type: 'Pointer',
            offset: dense_ptr_location,
            size: 4,
            value: `@0x${dense_control_ptr.toString(16)}`
         },
         {
            name: 'sparse_array_ptr',
            type: 'Pointer',
            offset: sparse_ptr_location,
            size: 4,
            value: `@0x${sparse_control_ptr.toString(16)}`
         }
      );

      const u32_schema: SchemaLayout = {
         total_size: 4,
         alignment: 4,
         has_dynamic_data: false,
         properties: [],
         class_name: 'u32'
      };

      const array_prop_layout: PropertyLayout = {
         ...prop,
         type: 'u32[]',
         binary_info: {
            ...prop.binary_info,
            element_type: 'u32',
            element_schema: u32_schema,
         }
      } as PropertyLayout;

      const dense_node: InspectedNode = {
         name: 'elements',
         type: 'u32[]',
         offset: dense_ptr_location,
         size: 4,
         value: '...',
         children: []
      };

      this.z_$inspect_dynamic_array_from_ptr(
         dense_node,
         array_prop_layout,
         dense_control_ptr,
         //
         allocator,
         options
      );

      node.children?.push(dense_node);
   }
}