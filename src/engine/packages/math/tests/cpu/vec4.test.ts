'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/vec4.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { vec4, vec4i, vec4u } from '@self/markers';
import { Vec4, type Vec4Like } from '@self/cpu/vec4';
import { Mat4 } from '@self/cpu/mat4';

@Reflectable()
export class Vec4TestStruct {
   f!: t<vec4>;
   i!: t<vec4i>;
   u!: t<vec4u>;
}

describe('vec4', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: Vec4TestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error - constructor injected by build system
      struct = new Vec4TestStruct(buffer, 0, allocator);
   });

   describe('property getters & setters', () => {
      it('should sync .x/.y/.z/.w with index [0]/[1]/[2]/[3]', () => {
         struct.f[0] = 0.1;
         struct.f[1] = 0.2;
         struct.f[2] = 0.3;
         struct.f[3] = 0.4;
         expect(struct.f.x).to_be_close_to(0.1, 5);
         expect(struct.f.y).to_be_close_to(0.2, 5);
         expect(struct.f.z).to_be_close_to(0.3, 5);
         expect(struct.f.w).to_be_close_to(0.4, 5);

         struct.f.x = 0.5;
         struct.f.y = 0.6;
         struct.f.z = 0.7;
         struct.f.w = 0.8;
         expect(struct.f[0]).to_be_close_to(0.5, 5);
         expect(struct.f[1]).to_be_close_to(0.6, 5);
         expect(struct.f[2]).to_be_close_to(0.7, 5);
         expect(struct.f[3]).to_be_close_to(0.8, 5);
      });
   });

   describe('static math operations', () => {
      it('should perform addition (static)', () => {
         struct.f.copy([1, 2, 3, 4]);
         const b = [5, 6, 7, 8] as Vec4Like;
         Vec4.add(struct.f, struct.f, b);

         expect(struct.f.x).to_be_close_to(6, 5);
         expect(struct.f.y).to_be_close_to(8, 5);
         expect(struct.f.z).to_be_close_to(10, 5);
         expect(struct.f.w).to_be_close_to(12, 5);
      });

      it('should perform subtraction (static)', () => {
         struct.f.copy([10, 10, 10, 10]);
         Vec4.subtract(struct.f, struct.f, [1, 2, 3, 4]);

         expect(struct.f.x).to_be(9);
         expect(struct.f.y).to_be(8);
         expect(struct.f.z).to_be(7);
         expect(struct.f.w).to_be(6);
      });

      it('should handle lerp (static)', () => {
         const a = [0, 0, 0, 0] as Vec4Like;
         const b = [1, 2, 4, 8] as Vec4Like;

         Vec4.lerp(struct.f, a, b, 0.5);

         expect(struct.f.x).to_be_close_to(0.5, 5);
         expect(struct.f.y).to_be_close_to(1, 5);
         expect(struct.f.z).to_be_close_to(2, 5);
         expect(struct.f.w).to_be_close_to(4, 5);
      });

      it('should handle negate (static)', () => {
         struct.f.copy([1, -2, 3, -4]);
         Vec4.negate(struct.f, struct.f);

         expect(struct.f.x).to_be(-1);
         expect(struct.f.y).to_be(2);
         expect(struct.f.z).to_be(-3);
         expect(struct.f.w).to_be(4);
      });
   });

   describe('instance math operations (chainable)', () => {
      it('should perform chainable arithmetic', () => {
         struct.f.copy([1, 1, 1, 1]);

         struct.f
            .add([1, 1, 1, 1])
            .scale(2)
            .subtract([1, 2, 3, 4]);

         expect(struct.f.x).to_be(3);
         expect(struct.f.y).to_be(2);
         expect(struct.f.z).to_be(1);
         expect(struct.f.w).to_be(0);
      });
   });

   describe('geometric operations', () => {
      it('should calculate dot product', () => {
         struct.f.copy([1, 2, 3, 4]);
         expect(struct.f.dot([2, 3, 4, 5])).to_be(40); // (1 * 2) + (2 * 3) + (3 * 4) + (4 * 5)
      });

      it('should calculate magnitude and distance', () => {
         struct.f.copy([1, 1, 1, 1]);

         expect(struct.f.magnitude()).to_be_close_to(2, 5); // sqrt(1 + 1 + 1 + 1)
         expect(struct.f.magnitude_sq()).to_be(4);

         const target = [2, 2, 2, 2] as Vec4Like;
         expect(struct.f.distance(target)).to_be_close_to(2, 5);
      });

      it('should normalize a vector', () => {
         struct.f.copy([0, 5, 0, 0]);
         struct.f.normalize();

         expect(struct.f.x).to_be(0);
         expect(struct.f.y).to_be(1);
         expect(struct.f.z).to_be(0);
         expect(struct.f.w).to_be(0);
      });

      it('should transform by mat4', () => {
         struct.f.copy([1, 2, 3, 1]); // Point at 1,2,3

         const m = new Mat4().identity();
         m[12] = 10;
         m[13] = 20;
         m[14] = 30;

         struct.f.transform_mat4(m);

         expect(struct.f.x).to_be_close_to(11, 5);
         expect(struct.f.y).to_be_close_to(22, 5);
         expect(struct.f.z).to_be_close_to(33, 5);
         expect(struct.f.w).to_be_close_to(1, 5);
      });
   });

   describe('iteration protocols', () => {
      it('should support spreading and for...of', () => {
         struct.f.copy([0.1, 0.2, 0.3, 0.4]);

         const arr = [...struct.f];
         expect(arr.length).to_be(4);
         expect(arr[3]).to_be_close_to(0.4, 5);

         let sum = 0;
         for (const val of struct.f) {
            sum += val;
         }

         expect(sum).to_be_close_to(1.0, 5);
      });
   });

   describe('edge cases', () => {
      it('should handle equality checks (f32 tolerance)', () => {
         struct.f.copy([1, 1, 1, 1]);

         expect(struct.f.equals([1, 1, 1, 1])).to_be(true);
         expect(struct.f.equals_approximately([1.0000001, 1, 1, 1])).to_be(true);
      });

      it('should handle min and max', () => {
         struct.f.copy([10, 10, 10, 10]);
         struct.f.min([5, 15, 5, 15]);

         expect(struct.f.x).to_be(5);
         expect(struct.f.y).to_be(10);
         expect(struct.f.z).to_be(5);
         expect(struct.f.w).to_be(10);
      });
   });

   describe('type-specific variants (vec4i, vec4u)', () => {
      it('should handle negative numbers in vec4i', () => {
         struct.i.copy([0, 0, 0, 0]);
         struct.i.w = -100;
         expect(struct.i[3]).to_be(-100);

         Vec4.add(struct.i, struct.i, [0, 0, 0, 50]);
         expect(struct.i.w).to_be(-50);
      });

      it('should handle unsigned 32-bit limits in vec4u', () => {
         const MAX_U32 = 4294967295;
         struct.u.w = MAX_U32;
         expect(struct.u.w).to_be(MAX_U32);

         struct.u.w += 1;
         expect(struct.u.w).to_be(0);
      });
   });
});