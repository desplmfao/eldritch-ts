'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/tests/cpu/quat.test.ts
 */

import { describe, it, expect, before_each } from '@eldritch-engine/test/index';

import { Reflectable } from '@eldritch-engine/guerrero-core/reflect/decorators';
import { TlsfAllocator } from '@eldritch-engine/guerrero-core/runtime/allocator/allocator';
import type { t } from '@eldritch-engine/type-utils/guerrero/markers';

import type { quat } from '@self/markers';
import { Quat, type QuatLike } from '@self/cpu/quat';
import { Mat3 } from '@self/cpu/mat3';

@Reflectable()
export class QuatTestStruct {
   q!: t<quat>;
}

describe('quat (exhaustive)', () => {
   let buffer: ArrayBuffer;
   let allocator: TlsfAllocator;
   let struct: QuatTestStruct;

   before_each(() => {
      buffer = new ArrayBuffer(16384);
      allocator = new TlsfAllocator(buffer);

      // @ts-expect-error - constructor injected by build system
      struct = new QuatTestStruct(buffer, 0, allocator);
   });

   describe('basic operations', () => {
      it('should initialize to identity (0, 0, 0, 1)', () => {
         struct.q.identity();
         expect(struct.q.x).to_be(0);
         expect(struct.q.y).to_be(0);
         expect(struct.q.z).to_be(0);
         expect(struct.q.w).to_be(1);
      });

      it('should sync .x/.y/.z/.w with index [0]/[1]/[2]/[3]', () => {
         struct.q[0] = 0.1;
         struct.q[1] = 0.2;
         struct.q[2] = 0.3;
         struct.q[3] = 0.4;

         expect(struct.q.x).to_be_close_to(0.1, 5);
         expect(struct.q.y).to_be_close_to(0.2, 5);
         expect(struct.q.z).to_be_close_to(0.3, 5);
         expect(struct.q.w).to_be_close_to(0.4, 5);

         struct.q.w = 1.0;
         expect(struct.q[3]).to_be(1.0);
      });

      it('should copy values', () => {
         const source = [0.5, 0.5, 0.5, 0.5] as QuatLike;
         struct.q.copy(source);

         expect(struct.q.w).to_be(0.5);
      });
   });

   describe('constructors & conversions', () => {
      it('should set from axis angle', () => {
         struct.q.set_axis_angle([1, 0, 0], Math.PI);

         expect(struct.q.x).to_be_close_to(1, 5);
         expect(struct.q.y).to_be_close_to(0, 5);
         expect(struct.q.z).to_be_close_to(0, 5);
         expect(struct.q.w).to_be_close_to(0, 5);
      });

      it('should convert from euler angles', () => {
         struct.q.from_euler(0, Math.PI / 2, 0);

         expect(struct.q.y).to_be_close_to(0.7071, 4);
         expect(struct.q.w).to_be_close_to(0.7071, 4);
      });

      it('should convert to euler angles', () => {
         struct.q.set_axis_angle([0, 1, 0], Math.PI / 2);

         const euler = [0, 0, 0] as [number, number, number];
         struct.q.to_euler(euler);

         expect(euler[1]).to_be_close_to(Math.PI / 2, 3);
      });

      it('should convert from Mat3 rotation', () => {
         const m3 = new Mat3().identity();
         m3.from_rotation(Math.PI / 2);

         struct.q.from_mat3(m3);

         expect(struct.q.z).to_be_close_to(0.7071, 4);
         expect(struct.q.w).to_be_close_to(0.7071, 4);
      });
   });

   describe('math operations', () => {
      it('should multiply quaternions (combine rotations)', () => {
         struct.q.set_axis_angle([1, 0, 0], Math.PI / 2);

         const q2 = new Quat().set_axis_angle([0, 1, 0], Math.PI / 2);
         struct.q.multiply(q2);

         expect(struct.q.magnitude_sq()).to_be_close_to(1, 5);
      });

      it('should invert', () => {
         struct.q.set_axis_angle([1, 1, 1], 1.5);
         struct.q.normalize();

         const original = new Quat().copy(struct.q);

         struct.q.invert();
         struct.q.multiply(original);

         expect(struct.q.x).to_be_close_to(0, 5);
         expect(struct.q.w).to_be_close_to(1, 5);
      });

      it('should calculate conjugate', () => {
         struct.q.copy([1, 2, 3, 4]);
         struct.q.conjugate();

         expect(struct.q.x).to_be(-1);
         expect(struct.q.y).to_be(-2);
         expect(struct.q.z).to_be(-3);
         expect(struct.q.w).to_be(4);
      });

      it('should normalize', () => {
         struct.q.copy([10, 0, 0, 0]);
         struct.q.normalize();

         expect(struct.q.x).to_be(1);
         expect(struct.q.magnitude()).to_be(1);
      });
   });

   describe('rotations', () => {
      it('should rotate_x', () => {
         struct.q.identity();
         struct.q.rotate_x(Math.PI / 2);

         expect(struct.q.x).to_be_close_to(0.7071, 4);
         expect(struct.q.w).to_be_close_to(0.7071, 4);
      });

      it('should rotate_y', () => {
         struct.q.identity();
         struct.q.rotate_y(Math.PI);

         expect(struct.q.y).to_be_close_to(1, 5);
         expect(struct.q.w).to_be_close_to(0, 5);
      });

      it('should rotate_z', () => {
         struct.q.identity();
         struct.q.rotate_z(Math.PI / 2);

         expect(struct.q.z).to_be_close_to(0.7071, 4);
      });
   });

   describe('interpolation', () => {
      it('should slerp (spherical linear interpolation)', () => {
         const q1 = new Quat().identity();
         const q2 = new Quat().set_axis_angle([0, 1, 0], Math.PI);

         Quat.slerp(struct.q, q1, q2, 0.5);

         expect(struct.q.y).to_be_close_to(0.7071, 4);
         expect(struct.q.w).to_be_close_to(0.7071, 4);
      });

      it('should lerp (linear interpolation)', () => {
         struct.q.copy([0, 0, 0, 0]);
         const target = [2, 2, 2, 2] as QuatLike;

         struct.q.lerp(target, 0.5);

         expect(struct.q.x).to_be(1);
         expect(struct.q.w).to_be(1);
      });
   });

   describe('equality', () => {
      it('should check exact equality', () => {
         struct.q.copy([1, 2, 3, 4]);
         expect(struct.q.equals([1, 2, 3, 4])).to_be(true);
         expect(struct.q.equals([1, 2, 3, 5])).to_be(false);
      });

      it('should check approximate equality', () => {
         struct.q.copy([1, 0, 0, 0]);
         expect(struct.q.equals_approximately([1.0000001, 0, 0, 0])).to_be(true);
      });
   });
});