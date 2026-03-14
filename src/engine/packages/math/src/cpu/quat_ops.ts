'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/quat_ops.ts
 */

import { EPSILON } from '@self/common';

import type { Mat3Like } from '@self/cpu/mat3';
import type { Vec3Like } from '@self/cpu/vec3';
import type { QuatLike } from '@self/cpu/quat';

/**
 * sets a quaternion to the identity quaternion
 *
 * @param out - quat to modify
 *
 * @returns `out`
 */
export function identity<T extends QuatLike>(
   out: T
): T {
   out[0] = 0;
   out[1] = 0;
   out[2] = 0;
   out[3] = 1;

   return out;
}

/**
 * sets a quat from the given angle and rotation axis
 *
 * @param out - quat to modify
 * @param axis - the axis to rotate around
 * @param rad - the angle in radians
 *
 * @returns `out`
 */
export function set_axis_angle<T extends QuatLike>(
   out: T,
   //
   axis: Vec3Like,
   rad: number
): T {
   rad = rad * 0.5;

   const s = Math.sin(rad);

   out[0] = (s * axis[0]);
   out[1] = (s * axis[1]);
   out[2] = (s * axis[2]);
   out[3] = Math.cos(rad);

   return out;
}

/**
 * multiplies two quat's
 *
 * @param out - the receiving quaternion
 * @param a - the first operand
 * @param b - the second operand
 *
 * @returns `out`
 */
export function multiply<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   b: QuatLike
): T {
   const ax = a[0];
   const ay = a[1];
   const az = a[2];
   const aw = a[3];

   const bx = b[0];
   const by = b[1];
   const bz = b[2];
   const bw = b[3];

   out[0] = (ax * bw + aw * bx + ay * bz - az * by);
   out[1] = (ay * bw + aw * by + az * bx - ax * bz);
   out[2] = (az * bw + aw * bz + ax * by - ay * bx);
   out[3] = (aw * bw - ax * bx - ay * by - az * bz);

   return out;
}

/**
 * rotates a quat by the given angle about the X axis
 *
 * @param out - quat to store result in
 * @param a - quat to rotate
 * @param rad - angle (in radians) to rotate
 *
 * @returns `out`
 */
export function rotate_x<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   rad: number
): T {
   rad *= 0.5;

   const ax = a[0];
   const ay = a[1];
   const az = a[2];
   const aw = a[3];

   const bx = Math.sin(rad);
   const bw = Math.cos(rad);

   out[0] = (ax * bw + aw * bx);
   out[1] = (ay * bw + az * bx);
   out[2] = (az * bw - ay * bx);
   out[3] = (aw * bw - ax * bx);

   return out;
}

/**
 * rotates a quat by the given angle about the Y axis
 *
 * @param out - quat to store result in
 * @param a - quat to rotate
 * @param rad - angle (in radians) to rotate
 *
 * @returns `out`
 */
export function rotate_y<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   rad: number
): T {
   rad *= 0.5;

   const ax = a[0];
   const ay = a[1];
   const az = a[2];
   const aw = a[3];

   const by = Math.sin(rad);
   const bw = Math.cos(rad);

   out[0] = (ax * bw - az * by);
   out[1] = (ay * bw + aw * by);
   out[2] = (az * bw + ax * by);
   out[3] = (aw * bw - ay * by);

   return out;
}

/**
 * rotates a quat by the given angle about the Z axis
 *
 * @param out - quat to store result in
 * @param a - quat to rotate
 * @param rad - angle (in radians) to rotate
 *
 * @returns `out`
 */
export function rotate_z<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   rad: number
): T {
   rad *= 0.5;

   const ax = a[0];
   const ay = a[1];
   const az = a[2];
   const aw = a[3];

   const bz = Math.sin(rad);
   const bw = Math.cos(rad);

   out[0] = (ax * bw + ay * bz);
   out[1] = (ay * bw - ax * bz);
   out[2] = (az * bw + aw * bz);
   out[3] = (aw * bw - az * bz);

   return out;
}

/**
 * creates a quaternion from the given 3x3 rotation matrix.
 *
 * @param out - the receiving quaternion
 * @param m - the rotation matrix
 *
 * @returns `out`
 */
export function from_mat3<T extends QuatLike>(
   out: T,
   //
   m: Mat3Like
): T {
   const f_trace = m[0] + m[4] + m[8];

   let f_root: number;

   if (f_trace > 0.0) {
      f_root = Math.sqrt(f_trace + 1.0);
      out[3] = (0.5 * f_root);
      f_root = 0.5 / f_root;

      out[0] = ((m[5] - m[7]) * f_root);
      out[1] = ((m[6] - m[2]) * f_root);
      out[2] = ((m[1] - m[3]) * f_root);
   } else {
      let i = 0;

      if (m[4] > m[0]) {
         i = 1;
      }

      if (m[8] > m[i * 3 + i]!) {
         i = 2;
      }

      const j = (i + 1) % 3;
      const k = (i + 2) % 3;

      f_root = Math.sqrt(m[i * 3 + i]! - m[j * 3 + j]! - m[k * 3 + k]! + 1.0);
      out[i] = (0.5 * f_root);
      f_root = 0.5 / f_root;

      out[3] = ((m[j * 3 + k]! - m[k * 3 + j]!) * f_root);
      out[j] = ((m[j * 3 + i]! + m[i * 3 + j]!) * f_root);
      out[k] = ((m[k * 3 + i]! + m[i * 3 + k]!) * f_root);
   }

   return out;
}

/**
 * creates a quaternion from the given euler angle x, y, z.
 *
 * @param out - the receiving quaternion
 * @param x - angle of rotation around the X axis (pitch)
 * @param y - angle of rotation around the Y axis (yaw)
 * @param z - angle of rotation around the Z axis (roll)
 *
 * @returns `out`
 */
export function from_euler<T extends QuatLike>(
   out: T,
   //
   x: number,
   y: number,
   z: number
): T {
   const half_to_rad = 0.5;

   x *= half_to_rad;
   y *= half_to_rad;
   z *= half_to_rad;

   const sx = Math.sin(x);
   const cx = Math.cos(x);
   const sy = Math.sin(y);
   const cy = Math.cos(y);
   const sz = Math.sin(z);
   const cz = Math.cos(z);

   out[0] = (sx * cy * cz - cx * sy * sz);
   out[1] = (cx * sy * cz + sx * cy * sz);
   out[2] = (cx * cy * sz - sx * sy * cz);
   out[3] = (cx * cy * cz + sx * sy * sz);

   return out;
}

/**
 * calculates the euler angles (pitch, yaw, roll) from a quaternion.
 *
 * @param out - vec3 to store the Euler angles in
 * @param q - the quaternion to convert
 *
 * @returns `out`
 */
export function to_euler<T extends Vec3Like>(
   out: T,
   //
   q: QuatLike
): T {
   const x = q[0];
   const y = q[1];
   const z = q[2];
   const w = q[3];

   const sinr_cosp = 2 * (w * x + y * z);
   const cosr_cosp = 1 - 2 * (x * x + y * y);

   out[0] = Math.atan2(sinr_cosp, cosr_cosp);

   const sinp = 2 * (w * y - z * x);

   if (Math.abs(sinp) >= 1) {
      out[1] = Math.sign(sinp) * (Math.PI / 2);
   } else {
      out[1] = Math.asin(sinp);
   }

   const siny_cosp = 2 * (w * z + x * y);
   const cosy_cosp = 1 - 2 * (y * y + z * z);

   out[2] = Math.atan2(siny_cosp, cosy_cosp);

   return out;
}

/**
 * performs a spherical linear interpolation between two quat's
 *
 * @param out - the receiving quaternion
 * @param a - the first operand
 * @param b - the second operand
 * @param t - interpolation amount, in the range [0-1]
 *
 * @returns `out`
 */
export function slerp<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   b: QuatLike,
   t: number
): T {
   const ax = a[0];
   const ay = a[1];
   const az = a[2];
   const aw = a[3];

   let bx = b[0];
   let by = b[1];
   let bz = b[2];
   let bw = b[3];

   let scale0: number;
   let scale1: number;

   let cosom = (
      ax * bx
      + ay * by
      + az * bz
      + aw * bw
   );

   if (cosom < 0.0) {
      cosom = -cosom;

      bx = -bx;
      by = -by;
      bz = -bz;
      bw = -bw;
   }

   if (1.0 - cosom > EPSILON) {
      const omega = Math.acos(cosom);
      const sinom = Math.sin(omega);

      scale0 = Math.sin((1.0 - t) * omega) / sinom;
      scale1 = Math.sin(t * omega) / sinom;
   } else {
      scale0 = 1.0 - t;
      scale1 = t;
   }

   out[0] = (scale0 * ax + scale1 * bx);
   out[1] = (scale0 * ay + scale1 * by);
   out[2] = (scale0 * az + scale1 * bz);
   out[3] = (scale0 * aw + scale1 * bw);

   return out;
}

/**
 * calculates the length of a quat
 *
 * @param a - quat to calculate length of
 *
 * @returns length of a
 */
export function length(
   a: QuatLike
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];
   const w = a[3];

   return Math.sqrt(x * x + y * y + z * z + w * w);
}

/**
 * calculates the squared length of a quat
 *
 * @param a - quat to calculate squared length of
 *
 * @returns squared length of a
 */
export function length_sq(
   a: QuatLike
): number {
   const x = a[0];
   const y = a[1];
   const z = a[2];
   const w = a[3];

   return (
      (x * x)
      + (y * y)
      + (z * z)
      + (w * w)
   );
}

/**
 * normalizes a quat
 *
 * @param out - the receiving quaternion
 * @param a - the quaternion to normalize
 *
 * @returns `out`
 */
export function normalize<T extends QuatLike>(
   out: T,
   //
   a: QuatLike
): T {
   let len = length_sq(a);

   if (len > 0) {
      len = 1 / Math.sqrt(len);
   }

   out[0] = (a[0] * len);
   out[1] = (a[1] * len);
   out[2] = (a[2] * len);
   out[3] = (a[3] * len);

   return out;
}

/**
 * calculates the inverse of a quat
 *
 * @param out - the receiving quaternion
 * @param a - quat to calculate inverse of
 *
 * @returns `out`
 */
export function invert<T extends QuatLike>(
   out: T,
   //
   a: QuatLike
): T {
   const a0 = a[0];
   const a1 = a[1];
   const a2 = a[2];
   const a3 = a[3];

   const dot = (
      a0 * a0
      + a1 * a1
      + a2 * a2
      + a3 * a3
   );

   if (dot === 0) {
      out[0] = 0;
      out[1] = 0;
      out[2] = 0;
      out[3] = 0;

      return out;
   }

   const inv_dot = 1.0 / dot;

   out[0] = (-a0 * inv_dot);
   out[1] = (-a1 * inv_dot);
   out[2] = (-a2 * inv_dot);
   out[3] = (a3 * inv_dot);

   return out;
}

/**
 * calculates the conjugate of a quat
 *
 * @param out - the receiving quaternion
 * @param a - quat to calculate conjugate of
 *
 * @returns `out`
 */
export function conjugate<T extends QuatLike>(
   out: T,
   //
   a: QuatLike
): T {
   out[0] = -a[0];
   out[1] = -a[1];
   out[2] = -a[2];
   out[3] = a[3];

   return out;
}

/**
 * copies the values from one quat to another
 *
 * @param out - the receiving quaternion
 * @param a - the source quaternion
 *
 * @returns `out`
 */
export function copy<T extends QuatLike>(
   out: T,
   //
   a: QuatLike
): T {
   out[0] = a[0];
   out[1] = a[1];
   out[2] = a[2];
   out[3] = a[3];

   return out;
}

/**
 * performs a linear interpolation between two quats
 *
 * @param out - the receiving quaternion
 * @param a - the first operand
 * @param b - the second operand
 * @param t - interpolation amount, in the range [0-1]
 *
 * @returns `out`
 */
export function lerp<T extends QuatLike>(
   out: T,
   //
   a: QuatLike,
   b: QuatLike,
   t: number
): T {
   out[0] = (a[0] + t * (b[0] - a[0]));
   out[1] = (a[1] + t * (b[1] - a[1]));
   out[2] = (a[2] + t * (b[2] - a[2]));
   out[3] = (a[3] + t * (b[3] - a[3]));

   return out;
}

/**
 * returns whether or not the quaternions have approximately the same elements.
 *
 * @param a - the first quaternion.
 * @param b - the second quaternion.
 *
 * @returns true if the quaternions are approximately equal
 */
export function equals_approximately(
   a: QuatLike,
   b: QuatLike
): boolean {
   return (
      Math.abs(a[0] - b[0]) <= EPSILON * Math.max(1.0, Math.abs(a[0]), Math.abs(b[0]))
      && Math.abs(a[1] - b[1]) <= EPSILON * Math.max(1.0, Math.abs(a[1]), Math.abs(b[1]))
      && Math.abs(a[2] - b[2]) <= EPSILON * Math.max(1.0, Math.abs(a[2]), Math.abs(b[2]))
      && Math.abs(a[3] - b[3]) <= EPSILON * Math.max(1.0, Math.abs(a[3]), Math.abs(b[3]))
   );
}

/**
 * returns whether or not the quaternions have exactly the same elements.
 *
 * @param a - the first quaternion.
 * @param b - the second quaternion.
 *
 * @returns true if the quaternions are equal
 */
export function equals(
   a: QuatLike,
   b: QuatLike
): boolean {
   return (
      a[0] === b[0]
      && a[1] === b[1]
      && a[2] === b[2]
      && a[3] === b[3]
   );
}