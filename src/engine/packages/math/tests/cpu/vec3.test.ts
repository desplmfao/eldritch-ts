'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/vec3.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { vec3, vec3i, vec3u } from '@self/markers';
import { Vec3, type Vec3Like } from '@self/cpu/vec3';
import { Mat3 } from '@self/cpu/mat3';
import { Quat } from '@self/cpu/quat';

@Reflectable()
export class Vec3TestStruct {
   f!: t<vec3>;
   i!: t<vec3i>;
   u!: t<vec3u>;
}

describe('vec3', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: Vec3TestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error - constructor is injected by build system
      struct = new Vec3TestStruct(buffer, 0, allocator);
   });

   describe('property getters & setters', () => {
      it('should sync .x/.y/.z with index [0]/[1]/[2]', () => {
         struct.f[0] = 10;
         struct.f[1] = 20;
         struct.f[2] = 30;
         expect(struct.f.x).to_be(10);
         expect(struct.f.y).to_be(20);
         expect(struct.f.z).to_be(30);

         struct.f.x = 40;
         struct.f.y = 50;
         struct.f.z = 60;
         expect(struct.f[0]).to_be(40);
         expect(struct.f[1]).to_be(50);
         expect(struct.f[2]).to_be(60);
      });
   });

   describe('static math operations', () => {
      it('should perform addition (static)', () => {
         struct.f.copy([1, 2, 3]);

         const b = [4, 5, 6] as Vec3Like;
         Vec3.add(struct.f, struct.f, b);

         expect(struct.f.x).to_be_close_to(5, 5);
         expect(struct.f.y).to_be_close_to(7, 5);
         expect(struct.f.z).to_be_close_to(9, 5);
      });

      it('should perform subtraction (static)', () => {
         struct.f.copy([10, 10, 10]);
         Vec3.subtract(struct.f, struct.f, [1, 2, 3]);

         expect(struct.f.x).to_be(9);
         expect(struct.f.y).to_be(8);
         expect(struct.f.z).to_be(7);
      });

      it('should perform multiplication (static)', () => {
         struct.f.copy([2, 3, 4]);
         Vec3.multiply(struct.f, struct.f, [2, 2, 2]);

         expect(struct.f.x).to_be(4);
         expect(struct.f.y).to_be(6);
         expect(struct.f.z).to_be(8);
      });

      it('should handle lerp (static)', () => {
         const a = [0, 0, 0] as Vec3Like;
         const b = [10, 20, 30] as Vec3Like;

         Vec3.lerp(struct.f, a, b, 0.5);

         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(10);
         expect(struct.f.z).to_be(15);
      });
   });

   describe('instance math operations (chainable)', () => {
      it('should perform chainable arithmetic', () => {
         struct.f.copy([1, 1, 1]);

         struct.f
            .add([1, 1, 1])
            .scale(5)
            .subtract([2, 3, 4]);

         expect(struct.f.x).to_be(8);
         expect(struct.f.y).to_be(7);
         expect(struct.f.z).to_be(6);
      });
   });

   describe('geometric operations', () => {
      it('should calculate dot product', () => {
         struct.f.copy([1, 2, 3]);
         expect(struct.f.dot([4, 5, 6])).to_be(32); // (1 * 4) + (2 * 5) + (3 * 6)
      });

      it('should calculate cross product', () => {
         const a = [1, 0, 0] as Vec3Like;
         const b = [0, 1, 0] as Vec3Like;

         Vec3.cross(struct.f, a, b);

         expect(struct.f.x).to_be(0);
         expect(struct.f.y).to_be(0);
         expect(struct.f.z).to_be(1);
      });

      it('should calculate magnitude and distance', () => {
         struct.f.copy([0, 3, 4]);

         expect(struct.f.magnitude()).to_be_close_to(5, 5);
         expect(struct.f.magnitude_sq()).to_be(25);

         const target = [0, 0, 0] as Vec3Like;
         expect(struct.f.distance(target)).to_be_close_to(5, 5);
      });

      it('should normalize a vector', () => {
         struct.f.copy([5, 0, 0]);
         struct.f.normalize();

         expect(struct.f.x).to_be(1);
         expect(struct.f.y).to_be(0);
         expect(struct.f.z).to_be(0);
      });

      it('should transform by mat3', () => {
         struct.f.copy([1, 0, 0]);

         const m = new Mat3().identity();
         m[0] = 0;
         m[2] = -1;
         m[6] = 0;
         m[8] = 0;

         struct.f.transform_mat3(m);
         expect(struct.f.z).to_be_close_to(-1, 5);
      });

      it('should transform by quat', () => {
         struct.f.copy([1, 0, 0]);

         const q = new Quat().identity();
         q.set_axis_angle([0, 1, 0], Math.PI);

         struct.f.transform_quat(q);

         expect(struct.f.x).to_be_close_to(-1, 5);
         expect(struct.f.y).to_be_close_to(0, 5);
         expect(struct.f.z).to_be_close_to(0, 5);
      });
   });

   describe('iteration protocols', () => {
      it('should support array spreading and for...of', () => {
         struct.f.copy([1.1, 2.2, 3.3]);

         const arr = [...struct.f];
         expect(arr.length).to_be(3);
         expect(arr[0]).to_be_close_to(1.1, 5);
         expect(arr[1]).to_be_close_to(2.2, 5);
         expect(arr[2]).to_be_close_to(3.3, 5);

         let count = 0;
         for (const _val of struct.f) {
            count++;
         }

         expect(count).to_be(3);
      });
   });

   describe('edge cases', () => {
      it('should handle normalize on a zero vector', () => {
         struct.f.copy([0, 0, 0]);

         expect(() => struct.f.normalize()).not.to_throw();
         expect(struct.f.x).to_be(0);
      });

      it('should handle min and max', () => {
         struct.f.copy([10, -10, 0]);
         struct.f.min([5, 5, -5]);

         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(-10);
         expect(struct.f.z).to_be(-5);

         struct.f.max([0, 0, 0]);
         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(0);
         expect(struct.f.z).to_be(0);
      });
   });

   describe('type-specific variants (vec3i, vec3u)', () => {
      it('should handle signed 32-bit limits in vec3i', () => {
         struct.i.x = -2147483648;
         expect(struct.i.x).to_be(-2147483648);

         struct.i.x -= 1;
         expect(struct.i.x).to_be(2147483647);
      });

      it('should handle unsigned 32-bit limits in vec3u', () => {
         const MAX_U32 = 4294967295;
         struct.u.x = MAX_U32;
         expect(struct.u.x).to_be(MAX_U32);

         struct.u.x += 1;
         expect(struct.u.x).to_be(0);
      });
   });
});