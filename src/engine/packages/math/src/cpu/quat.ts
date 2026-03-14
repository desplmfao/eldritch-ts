'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/quat.ts
 */

import * as quat_ops from '@self/cpu/quat_ops';

import type { Vec3Like } from '@self/cpu/vec3';
import type { Mat3Like } from '@self/cpu/mat3';

export class Quat {
   /** */
   get x(): number {
      return this[0]!;
   }

   /** */
   set x(v: number) {
      this[0] = v;
   }

   /** */
   get y(): number {
      return this[1]!;
   }

   /** */
   set y(v: number) {
      this[1] = v;
   }

   /** */
   get z(): number {
      return this[2]!;
   }

   /** */
   set z(v: number) {
      this[2] = v;
   }

   /** */
   get w(): number {
      return this[3]!;
   }

   /** */
   set w(v: number) {
      this[3] = v;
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
   static multiply = quat_ops.multiply;

   /**
    * sets a quat from the given angle and rotation axis
    *
    * @param out - quat to modify
    * @param axis - the axis to rotate around
    * @param rad - the angle in radians
    *
    * @returns `out`
    */
   static set_axis_angle = quat_ops.set_axis_angle;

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
   static from_euler = quat_ops.from_euler;

   /**
    * calculates the euler angles (pitch, yaw, roll) from a quaternion.
    *
    * @param out - vec3 to store the Euler angles in
    * @param q - the quaternion to convert
    *
    * @returns `out`
    */
   static to_euler = quat_ops.to_euler;

   /**
    * normalizes a quat
    *
    * @param out - the receiving quaternion
    * @param a - the quaternion to normalize
    *
    * @returns `out`
    */
   static normalize = quat_ops.normalize;

   /**
    * copies the values from one quat to another
    *
    * @param out - the receiving quaternion
    * @param a - the source quaternion
    *
    * @returns `out`
    */
   static copy = quat_ops.copy;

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
   static lerp = quat_ops.lerp;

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
   static slerp = quat_ops.slerp;

   /**
    * returns whether or not the quaternions have exactly the same elements.
    *
    * @param a - the first quaternion.
    * @param b - the second quaternion.
    *
    * @returns true if the quaternions are equal
    */
   static equals = quat_ops.equals;

   /**
    * returns whether or not the quaternions have approximately the same elements.
    *
    * @param a - the first quaternion.
    * @param b - the second quaternion.
    *
    * @returns true if the quaternions are approximately equal
    */
   static equals_approximately = quat_ops.equals_approximately;

   /**
    * calculates the length of a quat
    *
    * @param a - quat to calculate length of
    *
    * @returns length of a
    */
   static magnitude = quat_ops.length;

   /**
    * calculates the squared length of a quat
    *
    * @param a - quat to calculate squared length of
    *
    * @returns squared length of a
    */
   static magnitude_sq = quat_ops.length_sq;

   /**
    * calculates the inverse of a quat
    *
    * @param out - the receiving quaternion
    * @param a - quat to calculate inverse of
    *
    * @returns `out`
    */
   static invert = quat_ops.invert;

   /**
    * calculates the conjugate of a quat
    *
    * @param out - the receiving quaternion
    * @param a - quat to calculate conjugate of
    *
    * @returns `out`
    */
   static conjugate = quat_ops.conjugate;

   /**
    * sets a quaternion to the identity quaternion
    *
    * @param out - quat to modify
    *
    * @returns `out`
    */
   static identity = quat_ops.identity;

   /**
    * rotates a quat by the given angle about the X axis
    *
    * @param out - quat to store result in
    * @param a - quat to rotate
    * @param rad - angle (in radians) to rotate
    *
    * @returns `out`
    */
   static rotate_x = quat_ops.rotate_x;

   /**
    * rotates a quat by the given angle about the Y axis
    *
    * @param out - quat to store result in
    * @param a - quat to rotate
    * @param rad - angle (in radians) to rotate
    *
    * @returns `out`
    */
   static rotate_y = quat_ops.rotate_y;

   /**
    * rotates a quat by the given angle about the Z axis
    *
    * @param out - quat to store result in
    * @param a - quat to rotate
    * @param rad - angle (in radians) to rotate
    *
    * @returns `out`
    */
   static rotate_z = quat_ops.rotate_z;

   /**
    * creates a quaternion from the given 3x3 rotation matrix.
    *
    * @param out - the receiving quaternion
    * @param m - the rotation matrix
    *
    * @returns `out`
    */
   static from_mat3 = quat_ops.from_mat3;

   /**
    * multiplies this quaternion by another
    * 
    * @param b the quaternion to multiply by
    * @param out optional destination. defaults to `this`
    */
   multiply(b: QuatLike, out: Quat = this): Quat {
      return quat_ops.multiply(out, this, b);
   }

   /**
    * sets this quaternion to represent a rotation around a specific axis
    * 
    * @param axis the axis vector to rotate around
    * @param rad the angle in radians
    */
   set_axis_angle(axis: Vec3Like, rad: number): Quat {
      return quat_ops.set_axis_angle(this, axis, rad);
   }

   /**
    * sets this quaternion from euler angles (pitch, yaw, roll)
    * 
    * @param x pitch (radians)
    * @param y yaw (radians)
    * @param z roll (radians)
    */
   from_euler(x: number, y: number, z: number): Quat {
      return quat_ops.from_euler(this, x, y, z);
   }

   /**
    * converts this quaternion to euler angles
    * 
    * @param out the vector to store pitch, yaw, roll
    */
   to_euler(out: Vec3Like): Vec3Like {
      return quat_ops.to_euler(out, this) as Vec3Like;
   }

   /**
    * normalizes this quaternion
    * 
    * @param out optional destination. defaults to `this`
    */
   normalize(out: Quat = this): Quat {
      return quat_ops.normalize(out, this);
   }

   /**
    * copies values from another quaternion
    * 
    * @param a source quaternion
    */
   copy(a: QuatLike): Quat {
      return quat_ops.copy(this, a);
   }

   /**
    * performs a linear interpolation between this quaternion and another
    * 
    * @param b the target quaternion
    * @param t interpolation factor (0.0 - 1.0)
    * @param out optional destination. defaults to `this`
    */
   lerp(b: QuatLike, t: number, out: Quat = this): Quat {
      return quat_ops.lerp(out, this, b, t);
   }

   /**
    * performs a spherical linear interpolation (slerp) between this quaternion and another
    * 
    * @param b the target quaternion
    * @param t interpolation factor (0.0 - 1.0)
    * @param out optional destination. defaults to `this`
    */
   slerp(b: QuatLike, t: number, out: Quat = this): Quat {
      return quat_ops.slerp(out, this, b, t);
   }

   /**
    * inverts this quaternion
    * 
    * @param out optional destination. defaults to `this`
    */
   invert(out: Quat = this): Quat {
      return quat_ops.invert(out, this);
   }

   /**
    * calculates the conjugate of this quaternion
    * 
    * @param out optional destination. defaults to `this`
    */
   conjugate(out: Quat = this): Quat {
      return quat_ops.conjugate(out, this);
   }

   /**
    * resets this quaternion to identity (0, 0, 0, 1)
    */
   identity(): Quat {
      return quat_ops.identity(this);
   }

   /**
    * rotates this quaternion by a given angle around the X axis
    * 
    * @param rad angle in radians
    * @param out optional destination. defaults to `this`
    */
   rotate_x(rad: number, out: Quat = this): Quat {
      return quat_ops.rotate_x(out, this, rad);
   }

   /**
    * rotates this quaternion by a given angle around the Y axis
    * 
    * @param rad angle in radians
    * @param out optional destination. defaults to `this`
    */
   rotate_y(rad: number, out: Quat = this): Quat {
      return quat_ops.rotate_y(out, this, rad);
   }

   /**
    * rotates this quaternion by a given angle around the Z axis
    * 
    * @param rad angle in radians
    * @param out optional destination. defaults to `this`
    */
   rotate_z(rad: number, out: Quat = this): Quat {
      return quat_ops.rotate_z(out, this, rad);
   }

   /**
    * sets this quaternion from a 3x3 rotation matrix
    */
   from_mat3(m: Mat3Like): Quat {
      return quat_ops.from_mat3(this, m);
   }

   /**
    * calculates the magnitude (length) of this quaternion
    */
   magnitude(): number {
      return quat_ops.length(this);
   }

   /**
    * calculates the squared magnitude of this quaternion
    */
   magnitude_sq(): number {
      return quat_ops.length_sq(this);
   }

   /**
    * checks for exact equality with another quaternion
    */
   equals(b: QuatLike): boolean {
      return quat_ops.equals(this, b);
   }

   /**
    * checks for approximate equality with another quaternion (using epsilon)
    */
   equals_approximately(b: QuatLike): boolean {
      return quat_ops.equals_approximately(this, b);
   }
}

export interface QuatLike {
   readonly length: 4;

   [index: number]: number | undefined;

   [0]: number;
   [1]: number;
   [2]: number;
   [3]: number;
};

export interface Quat extends QuatLike {
}