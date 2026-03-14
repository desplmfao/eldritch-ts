'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/vec3_ops.ts
 */

import { EPSILON } from '@self/common';

import type { Mat3Like } from '@self/cpu/mat3';
import type { Vec3Like } from '@self/cpu/vec3';
import type { QuatLike } from '@self/cpu/quat';

/**
 * sets the components of a vec3 to the given values
 *
 * @param out - the receiving vector
 * @param x - component x
 * @param y - component y
 * @param z - component z
 *
 * @returns `out`
 */
export function set<T extends Vec3Like>(
   out: T,
   //
   x: number,
   y: number,
   z: number
): T {
   out[0] = x;
   out[1] = y;
   out[2] = z;

   return out;
}

/**
 * adds two vec3's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function add<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = (a[0] + b[0]);
   out[1] = (a[1] + b[1]);
   out[2] = (a[2] + b[2]);

   return out;
}

/**
 * subtracts vector b from vector a
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function subtract<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = (a[0] - b[0]);
   out[1] = (a[1] - b[1]);
   out[2] = (a[2] - b[2]);

   return out;
}

/**
 * multiplies two vec3's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function multiply<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = (a[0] * b[0]);
   out[1] = (a[1] * b[1]);
   out[2] = (a[2] * b[2]);

   return out;
}

/**
 * divides two vec3's component-wise
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function divide<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = (a[0] / b[0]);
   out[1] = (a[1] / b[1]);
   out[2] = (a[2] / b[2]);

   return out;
}

/**
 * scales a vec3 by a scalar number
 *
 * @param out - the receiving vector
 * @param a - the vector to scale
 * @param s - amount to scale the vector by
 *
 * @returns `out`
 */
export function scale<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   s: number
): T {
   out[0] = (a[0] * s);
   out[1] = (a[1] * s);
   out[2] = (a[2] * s);

   return out;
}

/**
 * calculates the dot product of two vec3's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns dot product of a and b
 */
export function dot(
   a: Vec3Like,
   b: Vec3Like
): number {
   return (
      a[0] * b[0]
      + a[1] * b[1]
      + a[2] * b[2]
   );
}

/**
 * computes the cross product of two vec3's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function cross<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   const ax = a[0];
   const ay = a[1];
   const az = a[2];

   const bx = b[0];
   const by = b[1];
   const bz = b[2];

   out[0] = (ay * bz - az * by);
   out[1] = (az * bx - ax * bz);
   out[2] = (ax * by - ay * bx);

   return out;
}

/**
 * calculates the length of a vec3
 *
 * @param a - the vector to calculate length of
 *
 * @returns length of a
 */
export function length(
   a: Vec3Like
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];

   return Math.sqrt(
      x * x
      + y * y
      + z * z
   );
}

/**
 * calculates the squared length of a vec3
 *
 * @param a - vector to calculate squared length of
 *
 * @returns squared length of a
 */
export function length_sq(
   a: Vec3Like
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];

   return (
      x * x
      + y * y
      + z * z
   );
}

/**
 * calculates the distance between two vec3's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns distance between a and b
 */
export function distance(
   a: Vec3Like,
   b: Vec3Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];
   const z = b[2] - a[2];

   return Math.sqrt(
      x * x
      + y * y
      + z * z
   );
}

/**
 * calculates the squared distance between two vec3's
 *
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns squared distance between a and b
 */
export function distance_sq(
   a: Vec3Like,
   b: Vec3Like
): number {
   const x = b[0] - a[0];
   const y = b[1] - a[1];
   const z = b[2] - a[2];

   return x * x + y * y + z * z;
}

/**
 * normalizes a vec3
 *
 * @param out - the receiving vector
 * @param a - the vector to normalize
 *
 * @returns `out`
 */
export function normalize<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like
): T {
   const len = length(a);

   if (len > 0) {
      const inv_len = 1 / len;

      out[0] = (a[0] * inv_len);
      out[1] = (a[1] * inv_len);
      out[2] = (a[2] * inv_len);
   }

   return out;
}

/**
 * negates the components of a vec3
 *
 * @param out - the receiving vector
 * @param a - the vector to negate
 *
 * @returns `out`
 */
export function negate<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like
): T {
   out[0] = -a[0];
   out[1] = -a[1];
   out[2] = -a[2];

   return out;
}

/**
 * copies the values from one vec3 to another
 *
 * @param out - the receiving vector
 * @param a - the source vector
 *
 * @returns `out`
 */
export function copy<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like
): T {
   out[0] = a[0];
   out[1] = a[1];
   out[2] = a[2];

   return out;
}

/**
 * returns whether or not the vectors have approximately the same elements
 *
 * @param a - the first vector
 * @param b - the second vector
 *
 * @returns true if the vectors are approximately equal
 */
export function equals_approximately(
   a: Vec3Like,
   b: Vec3Like
): boolean {
   return (
      Math.abs(a[0] - b[0]) <= EPSILON * Math.max(1.0, Math.abs(a[0]), Math.abs(b[0]))
      && Math.abs(a[1] - b[1]) <= EPSILON * Math.max(1.0, Math.abs(a[1]), Math.abs(b[1]))
      && Math.abs(a[2] - b[2]) <= EPSILON * Math.max(1.0, Math.abs(a[2]), Math.abs(b[2]))
   );
}

/**
 * returns whether or not the vectors have exactly the same elements
 *
 * @param a - the first vector
 * @param b - the second vector
 *
 * @returns true if the vectors are equal
 */
export function equals(
   a: Vec3Like,
   b: Vec3Like
): boolean {
   return (
      a[0] === b[0]
      && a[1] === b[1]
      && a[2] === b[2]
   );
}

/**
 * performs a linear interpolation between two vec3's
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 * @param t - interpolation amount, in the range [0-1]
 *
 * @returns `out`
 */
export function lerp<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like,
   t: number
): T {
   out[0] = (a[0] + t * (b[0] - a[0]));
   out[1] = (a[1] + t * (b[1] - a[1]));
   out[2] = (a[2] + t * (b[2] - a[2]));

   return out;
}

/**
 * returns the component-wise minimum of two vectors
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function min<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = Math.min(a[0], b[0]);
   out[1] = Math.min(a[1], b[1]);
   out[2] = Math.min(a[2], b[2]);

   return out;
}

/**
 * returns the component-wise maximum of two vectors
 *
 * @param out - the receiving vector
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function max<T extends Vec3Like>(
   out: T,
   //
   a: Vec3Like,
   b: Vec3Like
): T {
   out[0] = Math.max(a[0], b[0]);
   out[1] = Math.max(a[1], b[1]);
   out[2] = Math.max(a[2], b[2]);

   return out;
}

/**
 * transforms the vec3 with a mat3
 *
 * @param out - the receiving vector
 * @param v - the vector to transform
 * @param m - matrix to transform with
 *
 * @returns `out`
 */
export function transform_mat3<T extends Vec3Like>(
   out: T,
   //
   v: Vec3Like,
   m: Mat3Like
): T {
   const x = v[0];
   const y = v[1];
   const z = v[2];

   out[0] = (x * m[0] + y * m[3] + z * m[6]);
   out[1] = (x * m[1] + y * m[4] + z * m[7]);
   out[2] = (x * m[2] + y * m[5] + z * m[8]);

   return out;
}

/**
 * transforms the vec3 with a quat
 *
 * @param out - the receiving vector
 * @param v - the vector to transform
 * @param q - quaternion to transform with
 *
 * @returns `out`
 */
export function transform_quat<T extends Vec3Like>(
   out: T,
   //
   v: Vec3Like,
   q: QuatLike
): T {
   // benchmarks: http://jsperf.com/quaternion-transform-vec3-implementations
   const qx = q[0];
   const qy = q[1];
   const qz = q[2];
   const qw = q[3];

   const x = v[0];
   const y = v[1];
   const z = v[2];

   // var qvec = [qx, qy, qz];
   // var uv = vec3.cross([], qvec, a);
   let uvx = qy * z - qz * y;
   let uvy = qz * x - qx * z;
   let uvz = qx * y - qy * x;

   // var uuv = vec3.cross([], qvec, uv);
   let uuvx = qy * uvz - qz * uvy;
   let uuvy = qz * uvx - qx * uvz;
   let uuvz = qx * uvy - qy * uvx;

   // vec3.scale(uv, uv, 2 * w);
   const w2 = qw * 2;

   uvx *= w2;
   uvy *= w2;
   uvz *= w2;

   // vec3.scale(uuv, uuv, 2);
   uuvx *= 2;
   uuvy *= 2;
   uuvz *= 2;

   // return vec3.add(out, a, vec3.add(out, uv, uuv));
   out[0] = (x + uvx + uuvx);
   out[1] = (y + uvy + uuvy);
   out[2] = (z + uvz + uuvz);

   return out;
}