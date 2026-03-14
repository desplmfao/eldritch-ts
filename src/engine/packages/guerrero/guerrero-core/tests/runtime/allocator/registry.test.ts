'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/registry.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IView, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { AllocationRegistry } from '@self/runtime/allocator/registry';

class MockOwnerA implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockOwnerA.name,
      total_size: 0,
      alignment: 1,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator: any;
}

class MockOwnerB implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockOwnerB.name,
      total_size: 0,
      alignment: 1,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator: any;
}

class MockOwnerC implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: MockOwnerC.name,
      total_size: 0,
      alignment: 1,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator: any;
}

describe('TlsfAllocator - AllocationRegistry', () => {
   let registry: AllocationRegistry;

   before_each(() => {
      registry = new AllocationRegistry();
   });

   describe('register', () => {
      it('should register a root allocation', () => {
         const ptr: Pointer = 100;

         registry.register(ptr, MockOwnerA);

         const node = registry.get_node(ptr);
         expect(node).to_be_defined('node should be registered');
         expect(node?.owner).to_be(MockOwnerA, 'owner match');
         expect(node?.parent_ptr).to_be_undefined('root has no parent');
         expect(node?.children.size).to_be(0, 'initially no children');

         expect(registry.get_root_pointers()).to_contain(ptr, 'ptr should be in root set');
         expect(registry.get_root_pointers().size).to_be(1, 'one root registered');
      });

      it('should register a child allocation', () => {
         const parent_ptr: Pointer = 100;
         const child_ptr: Pointer = 200;

         registry.register(parent_ptr, MockOwnerA);
         registry.register(child_ptr, MockOwnerB, parent_ptr);

         const child_node = registry.get_node(child_ptr);
         expect(child_node).to_be_defined('child node registered');
         expect(child_node?.owner).to_be(MockOwnerB, 'child owner check');
         expect(child_node?.parent_ptr).to_be(parent_ptr, 'child points to parent');

         const parent_node = registry.get_node(parent_ptr);
         expect(parent_node?.children).to_contain(child_ptr, 'parent tracks child');

         expect(registry.get_root_pointers()).not.to_contain(child_ptr, 'child is not a root');
         expect(registry.get_root_pointers().size).to_be(1, 'only the original root exists');
      });

      it('should register a node as a root if its parent does not exist', () => {
         const ptr: Pointer = 300;
         const non_existent_parent_ptr: Pointer = 999;

         registry.register(ptr, MockOwnerC, non_existent_parent_ptr);

         const node = registry.get_node(ptr);
         expect(node).to_be_defined('node registered');
         expect(node?.parent_ptr).to_be(non_existent_parent_ptr, 'parent pointer stored despite non-existence');
         expect(registry.get_root_pointers()).to_contain(ptr, 'node treated as root');
      });

      it('should correctly re-register an existing pointer, unregistering it first', () => {
         const ptr: Pointer = 100;
         const new_parent_ptr: Pointer = 50;

         registry.register(ptr, MockOwnerA);
         expect(registry.get_root_pointers()).to_contain(ptr, 'initially a root');

         registry.register(new_parent_ptr, MockOwnerB);
         registry.register(ptr, MockOwnerC, new_parent_ptr);

         const node = registry.get_node(ptr);
         expect(node?.owner).to_be(MockOwnerC, 'owner updated');
         expect(node?.parent_ptr).to_be(new_parent_ptr, 'parent updated');

         expect(registry.get_root_pointers()).not.to_contain(ptr, 'no longer a root');
         expect(registry.get_root_pointers()).to_contain(new_parent_ptr, 'new parent is root');

         const parent_node = registry.get_node(new_parent_ptr);
         expect(parent_node?.children).to_contain(ptr, 'new parent tracks child');
      });
   });

   describe('unregister', () => {
      it('should unregister a leaf node', () => {
         registry.register(100, MockOwnerA);
         registry.register(200, MockOwnerB, 100);

         registry.unregister(200);

         expect(registry.get_node(200)).to_be_undefined('node removed from registry');
         const parent_node = registry.get_node(100);
         expect(parent_node?.children).not.to_contain(200, 'child removed from parent list');
      });

      it('should re-parent children when a middle node is unregistered', () => {
         registry.register(100, MockOwnerA);
         registry.register(200, MockOwnerB, 100);
         registry.register(300, MockOwnerC, 200);

         registry.unregister(200);

         expect(registry.get_node(200)).to_be_undefined('middle node removed');
         const child_node = registry.get_node(300);
         expect(child_node?.parent_ptr).to_be(100, 'child re-parented to grandparent');

         const parent_node = registry.get_node(100);
         expect(parent_node?.children).not.to_contain(200, 'removed child gone from grandparent');
         expect(parent_node?.children).to_contain(300, 'grandchild added to grandparent');
      });

      it('should promote children to roots when a root node is unregistered', () => {
         registry.register(100, MockOwnerA);
         registry.register(200, MockOwnerB, 100);
         registry.register(300, MockOwnerC, 100);

         registry.unregister(100);

         expect(registry.get_node(100)).to_be_undefined('root node removed');
         expect(registry.get_root_pointers()).not.to_contain(100, 'root ptr gone from roots set');

         expect(registry.get_node(200)?.parent_ptr).to_be_undefined('child1 parent cleared');
         expect(registry.get_node(300)?.parent_ptr).to_be_undefined('child2 parent cleared');

         expect(registry.get_root_pointers()).to_contain(200, 'child1 promoted to root');
         expect(registry.get_root_pointers()).to_contain(300, 'child2 promoted to root');
         expect(registry.get_root_pointers().size).to_be(2, 'root set size');
      });

      it('should handle unregistering a non-existent pointer gracefully', () => {
         registry.register(100, MockOwnerA);
         const initial_size = registry.nodes.size;

         registry.unregister(999);
         expect(registry.nodes.size).to_be(initial_size, 'registry size should not change');
      });
   });

   describe('getters', () => {
      before_each(() => {
         registry.register(100, MockOwnerA);
         registry.register(200, MockOwnerB, 100);
      });

      it('get_node should return the correct node', () => {
         const node = registry.get_node(100);
         expect(node).to_be_defined('node found');
         expect(node?.owner).to_be(MockOwnerA, 'node owner match');
      });

      it('get_owner should return the correct owner constructor', () => {
         const owner = registry.get_owner(200);
         expect(owner).to_be(MockOwnerB, 'owner ctor match');
      });

      it('get_all_allocations should return a flat map of pointers to owners', () => {
         const all_allocs = registry.get_all_allocations();
         expect(all_allocs.size).to_be(2, 'total allocations count');
         expect(all_allocs.get(100)).to_be(MockOwnerA, 'ptr 100 owner');
         expect(all_allocs.get(200)).to_be(MockOwnerB, 'ptr 200 owner');
      });

      it('get_root_pointers should return only the root pointers', () => {
         const roots = registry.get_root_pointers();
         expect(roots.size).to_be(1, 'only 1 root');
         expect(roots).to_contain(100, 'root set contains 100');
      });
   });

   describe('clear', () => {
      it('should clear all nodes and roots from the registry', () => {
         registry.register(100, MockOwnerA);
         registry.register(200, MockOwnerB, 100);

         expect(registry.nodes.size).to_be(2, 'sanity check: size 2');
         expect(registry.roots.size).to_be(1, 'sanity check: 1 root');

         registry.clear();

         expect(registry.nodes.size).to_be(0, 'nodes cleared');
         expect(registry.roots.size).to_be(0, 'roots cleared');
      });
   });
});