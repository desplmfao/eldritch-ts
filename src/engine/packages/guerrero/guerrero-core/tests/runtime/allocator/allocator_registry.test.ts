'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/guerrero/guerrero-core/tests/runtime/allocator/allocator_registry.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import type { IAllocator, IView, Pointer, SchemaLayout } from '@eldritch-engine/type-utils/guerrero/index';
import type { IMemoryViews } from '@eldritch-engine/type-utils/guerrero/views';

import { AllocationRegistry } from '@self/runtime/allocator/registry';
import { TlsfAllocator } from '@self/runtime/allocator/allocator';
import { NULLPTR } from '@self/runtime/allocator/constants';

class RootOwner implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: RootOwner.name,
      total_size: 16,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator?: IAllocator;
}

class ChildOwner implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: ChildOwner.name,
      total_size: 8,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator?: IAllocator;
}

class GrandchildOwner implements IView {
   static readonly z_$schema: SchemaLayout = {
      class_name: GrandchildOwner.name,
      total_size: 4,
      alignment: 4,
      has_dynamic_data: false,
      properties: []
   };

   readonly z_$view!: DataView;
   readonly z_$views!: IMemoryViews;
   readonly z_$buffer!: ArrayBufferLike;
   readonly z_$byte_offset!: Pointer;
   readonly z_$allocator?: IAllocator;
}

/// #if IS_SAFETY_ENABLED
describe('TlsfAllocator and AllocationRegistry integration', () => {
   let registry: AllocationRegistry;
   let allocator: IAllocator;

   before_each(() => {
      registry = new AllocationRegistry();
      const pool_buffer = new ArrayBuffer(1024 * 16);
      allocator = new TlsfAllocator(pool_buffer, 0, undefined, registry);
   });

   it('should correctly register a simple parent-child relationship on allocation', () => {
      const root_ptr = allocator.allocate(16, RootOwner);
      expect(root_ptr).not.to_be(NULLPTR, 'root allocation should succeed');

      const child_ptr = allocator.allocate(8, ChildOwner, root_ptr);
      expect(child_ptr).not.to_be(NULLPTR, 'child allocation should succeed');

      const root_node = registry.get_node(root_ptr);
      const child_node = registry.get_node(child_ptr);

      expect(root_node).to_be_defined('root node should be registered');
      expect(root_node?.parent_ptr).to_be_undefined('root node should have no parent');
      expect(root_node?.children.has(child_ptr)).to_be(true, 'root node should have child registered');
      expect(registry.get_root_pointers()).to_contain(root_ptr, 'root pointer should be in roots set');

      expect(child_node).to_be_defined('child node should be registered');
      expect(child_node?.parent_ptr).to_be(root_ptr, 'child node parent pointer should match');
      expect(registry.get_root_pointers()).not.to_contain(child_ptr, 'child pointer should not be in roots set');
   });

   it('should correctly handle freeing a child node', () => {
      const root_ptr = allocator.allocate(16, RootOwner);
      const child_ptr = allocator.allocate(8, ChildOwner, root_ptr);

      allocator.free(child_ptr);

      expect(registry.get_node(child_ptr)).to_be_undefined('child node should be removed from registry');
      const root_node = registry.get_node(root_ptr);
      expect(root_node?.children.has(child_ptr)).to_be(false, 'child should be removed from parent list');
   });

   it('should correctly re-parent children when a middle node is freed', () => {
      const root_ptr = allocator.allocate(32, RootOwner);
      const child_ptr = allocator.allocate(16, ChildOwner, root_ptr);
      const grandchild_ptr = allocator.allocate(8, GrandchildOwner, child_ptr);

      allocator.free(child_ptr);

      expect(registry.get_node(child_ptr)).to_be_undefined('child node removed');

      const grandchild_node = registry.get_node(grandchild_ptr);
      expect(grandchild_node?.parent_ptr).to_be(root_ptr, 'grandchild should be re-parented to grandparent');

      const root_node = registry.get_node(root_ptr);
      expect(root_node?.children.has(child_ptr)).to_be(false, 'deleted child removed from root list');
      expect(root_node?.children.has(grandchild_ptr)).to_be(true, 'grandchild added to root children list');
   });

   it('should promote children to roots when a root node is freed', () => {
      const root_ptr = allocator.allocate(32, RootOwner);
      const child1_ptr = allocator.allocate(16, ChildOwner, root_ptr);
      const child2_ptr = allocator.allocate(16, ChildOwner, root_ptr);

      allocator.free(root_ptr);

      expect(registry.get_node(root_ptr)).to_be_undefined('root node removed');
      expect(registry.get_root_pointers()).not.to_contain(root_ptr, 'root ptr removed from roots set');

      expect(registry.get_node(child1_ptr)?.parent_ptr).to_be_undefined('child1 parent cleared');
      expect(registry.get_node(child2_ptr)?.parent_ptr).to_be_undefined('child2 parent cleared');

      expect(registry.get_root_pointers()).to_contain(child1_ptr, 'child1 promoted to root');
      expect(registry.get_root_pointers()).to_contain(child2_ptr, 'child2 promoted to root');
   });

   it('should update registry correctly on reallocation (move)', () => {
      const root_ptr = allocator.allocate(32, RootOwner);
      const child_to_realloc_ptr = allocator.allocate(16, ChildOwner, root_ptr);
      const grandchild_ptr = allocator.allocate(8, GrandchildOwner, child_to_realloc_ptr);
      const obstacle_ptr = allocator.allocate(128, RootOwner);

      const reallocated_child_ptr = allocator.reallocate(child_to_realloc_ptr, 64, ChildOwner, root_ptr);

      expect(reallocated_child_ptr).not.to_be(child_to_realloc_ptr, 'should have moved memory');
      expect(reallocated_child_ptr).not.to_be(NULLPTR, 'reallocation should succeed');

      expect(registry.get_node(child_to_realloc_ptr)).to_be_undefined('old ptr removed from registry');

      const reallocated_node = registry.get_node(reallocated_child_ptr);
      expect(reallocated_node).to_be_defined('new node present in registry');
      expect(reallocated_node?.owner).to_be(ChildOwner, 'owner preserved');
      expect(reallocated_node?.parent_ptr).to_be(root_ptr, 'parent link preserved');

      const grandchild_node = registry.get_node(grandchild_ptr);
      expect(grandchild_node?.parent_ptr).to_be(reallocated_child_ptr, 'grandchild should now point to new child ptr');
      expect(reallocated_node?.children.has(grandchild_ptr)).to_be(true, 'new node should track its children');

      const root_node = registry.get_node(root_ptr);
      expect(root_node?.children.has(reallocated_child_ptr)).to_be(true, 'parent should track new child ptr');
      expect(root_node?.children.has(child_to_realloc_ptr)).to_be(false, 'parent should stop tracking old child ptr');
   });

   it('should maintain registry consistency during in-place reallocation (grow/shrink)', () => {
      const root_ptr = allocator.allocate(32, RootOwner);
      const child_to_realloc_ptr = allocator.allocate(64, ChildOwner, root_ptr);
      const grandchild_ptr = allocator.allocate(8, GrandchildOwner, child_to_realloc_ptr);

      const shrunk_child_ptr = allocator.reallocate(child_to_realloc_ptr, 32);
      expect(shrunk_child_ptr).to_be(child_to_realloc_ptr, 'shrink should be in-place');

      const shrunk_node = registry.get_node(shrunk_child_ptr);
      expect(shrunk_node).to_be_defined('shrunk node still registered');
      expect(shrunk_node?.parent_ptr).to_be(root_ptr, 'parent link preserved after shrink');
      expect(shrunk_node?.children.has(grandchild_ptr)).to_be(true, 'child tracking preserved after shrink');
      expect(registry.get_node(grandchild_ptr)?.parent_ptr).to_be(shrunk_child_ptr, 'child still points to same ptr');

      const grown_child_ptr = allocator.reallocate(shrunk_child_ptr, 48);
      expect(grown_child_ptr).to_be(shrunk_child_ptr, 'grow should be in-place (due to availability)');

      const grown_node = registry.get_node(grown_child_ptr);
      expect(grown_node).to_be_defined('grown node still registered');
      expect(grown_node?.parent_ptr).to_be(root_ptr, 'parent link preserved after grow');
      expect(grown_node?.children.has(grandchild_ptr)).to_be(true, 'child tracking preserved after grow');
      expect(registry.get_node(grandchild_ptr)?.parent_ptr).to_be(grown_child_ptr, 'child still points to same ptr after grow');
   });

   it('should handle reallocation of a root node (move)', () => {
      const root_ptr = allocator.allocate(16, RootOwner);
      const child_ptr = allocator.allocate(8, ChildOwner, root_ptr);
      const obstacle_ptr = allocator.allocate(128, RootOwner);

      const new_root_ptr = allocator.reallocate(root_ptr, 64);
      expect(new_root_ptr).not.to_be(root_ptr, 'root should have moved');
      expect(new_root_ptr).not.to_be(NULLPTR, 'reallocation success');

      expect(registry.get_node(root_ptr)).to_be_undefined('old root ptr removed');
      expect(registry.get_root_pointers()).not.to_contain(root_ptr, 'old root removed from root set');

      const new_root_node = registry.get_node(new_root_ptr);
      expect(new_root_node).to_be_defined('new root node present');
      expect(new_root_node?.parent_ptr).to_be_undefined('new root node should have no parent');
      expect(registry.get_root_pointers()).to_contain(new_root_ptr, 'new root ptr added to root set');

      const child_node = registry.get_node(child_ptr);
      expect(child_node?.parent_ptr).to_be(new_root_ptr, 'child should now point to new root ptr');
      expect(new_root_node?.children.has(child_ptr)).to_be(true, 'new root node tracks its child');
   });
});
/// #endif