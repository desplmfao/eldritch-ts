'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/mat4.ts
 */

import * as mat4_ops from '@self/cpu/mat4_ops';

import type { Vec3Like } from '@self/cpu/vec3';
import type { QuatLike } from '@self/cpu/quat';

export class Mat4 {
   /**
    * sets a mat4 to the identity matrix
    *
    * @param out - mat4 to modify
    *
    * @returns `out`
    */
   static identity = mat4_ops.identity;

   /**
    * copies the values from one mat4 to another
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static copy = mat4_ops.copy;

   /**
    * multiplies two mat4's
    *
    * @param out - the receiving matrix
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static multiply = mat4_ops.multiply;

   /**
    * transpose the values of a mat4
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static transpose = mat4_ops.transpose;

   /**
    * inverts a mat4
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static invert = mat4_ops.invert;

   /**
    * calculates the determinant of a mat4
    *
    * @param a - the source matrix
    *
    * @returns determinant of a
    */
   static determinant = mat4_ops.determinant;

   /**
    * translates a mat4 by the given vector
    *
    * @param out - the receiving matrix
    * @param a - the matrix to translate
    * @param v - vector to translate by
    *
    * @returns `out`
    */
   static translate = mat4_ops.translate;

   /**
    * rotates a mat4 by the given angle around the given axis
    *
    * @param out - the receiving matrix
    * @param a - the matrix to rotate
    * @param rad - the angle to rotate the matrix by
    * @param axis - the axis to rotate around
    *
    * @returns `out`
    */
   static rotate = mat4_ops.rotate;

   /**
    * rotates a matrix by the given angle around the X axis
    *
    * @param out - the receiving matrix
    * @param a - the matrix to rotate
    * @param rad - the angle to rotate the matrix by
    *
    * @returns `out`
    */
   static rotate_x = mat4_ops.rotate_x;

   /**
    * rotates a matrix by the given angle around the Y axis
    *
    * @param out - the receiving matrix
    * @param a - the matrix to rotate
    * @param rad - the angle to rotate the matrix by
    *
    * @returns `out`
    */
   static rotate_y = mat4_ops.rotate_y;

   /**
    * rotates a matrix by the given angle around the Z axis
    *
    * @param out - the receiving matrix
    * @param a - the matrix to rotate
    * @param rad - the angle to rotate the matrix by
    *
    * @returns `out`
    */
   static rotate_z = mat4_ops.rotate_z;

   /**
    * scales the mat4 by the dimensions in the given vec3
    *
    * @param out - the receiving matrix
    * @param a - the matrix to scale
    * @param v - the vec3 to scale the matrix by
    *
    * @returns `out`
    */
   static scale = mat4_ops.scale;

   /**
    * creates a matrix from a vector translation
    *
    * @param out - mat4 to create from the translation
    * @param v - translation vector
    *
    * @returns `out`
    */
   static from_translation = mat4_ops.from_translation;

   /**
    * creates a matrix from a given angle around a given axis
    *
    * @param out - mat4 to create from the rotation
    * @param rad - the angle to rotate the matrix by
    * @param axis - the axis to rotate around
    *
    * @returns `out`
    */
   static from_rotation = mat4_ops.from_rotation;

   /**
    * creates a matrix from a vector scaling
    *
    * @param out - mat4 to create from the scaling
    * @param v - scaling vector
    *
    * @returns `out`
    */
   static from_scaling = mat4_ops.from_scaling;

   /**
    * creates a matrix from a quaternion rotation
    *
    * @param out - mat4 to create from the rotation
    * @param q - quaternion to create matrix from
    *
    * @returns `out`
    */
   static from_quat = mat4_ops.from_quat;

   /**
    * generates a perspective projection matrix
    *
    * @param out - mat4 frustum matrix will be written into
    * @param fovy - vertical field of view in radians
    * @param aspect - aspect ratio. typically viewport width/height
    * @param near - near bound of the frustum
    * @param far - far bound of the frustum
    *
    * @returns `out`
    */
   static perspective = mat4_ops.perspective;

   /**
    * generates an orthogonal projection matrix
    *
    * @param out - mat4 frustum matrix will be written into
    * @param left - left bound of the frustum
    * @param right - right bound of the frustum
    * @param bottom - bottom bound of the frustum
    * @param top - top bound of the frustum
    * @param near - near bound of the frustum
    * @param far - far bound of the frustum
    *
    * @returns `out`
    */
   static ortho = mat4_ops.ortho;

   /**
    * generates a look-at matrix
    *
    * @param out - mat4 frustum matrix will be written into
    * @param eye - position of the viewer
    * @param center - point the viewer is looking at
    * @param up - vec3 pointing up
    *
    * @returns `out`
    */
   static look_at = mat4_ops.look_at;

   /**
    * returns whether or not the matrices have exactly the same elements.
    *
    * @param a - the first matrix.
    * @param b - the second matrix.
    *
    * @returns true if the matrices are equal
    */
   static equals = mat4_ops.equals;

   /**
    * returns whether or not the matrices have approximately the same elements.
    *
    * @param a - the first matrix.
    * @param b - the second matrix.
    *
    * @returns true if the matrices are approximately equal
    */
   static equals_approximately = mat4_ops.equals_approximately;

   /**
    * performs a linear interpolation between two mat4's
    *
    * @param out - the receiving matrix
    * @param a - the first operand
    * @param b - the second operand
    * @param t - interpolation amount, in the range [0-1]
    *
    * @returns `out`
    */
   static lerp = mat4_ops.lerp;

   /**
    * calculates the adjugate of a mat4
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static adjoint = mat4_ops.adjoint;

   /**
    * resets this matrix to the identity matrix
    */
   identity(): Mat4 {
      return mat4_ops.identity(this);
   }

   /**
    * copies values from another matrix
    */
   copy(a: Mat4Like): Mat4 {
      return mat4_ops.copy(this, a);
   }

   /**
    * multiplies this matrix by another
    * 
    * @param b the matrix to multiply by (right side)
    * @param out optional destination. defaults to `this`
    */
   multiply(b: Mat4Like, out: Mat4 = this): Mat4 {
      return mat4_ops.multiply(out, this, b);
   }

   /**
    * transposes this matrix
    * 
    * @param out optional destination. defaults to `this`
    */
   transpose(out: Mat4 = this): Mat4 {
      return mat4_ops.transpose(out, this);
   }

   /**
    * inverts this matrix
    * 
    * @param out optional destination. defaults to `this`
    */
   invert(out: Mat4 = this): Mat4 {
      return mat4_ops.invert(out, this);
   }

   /**
    * calculates the determinant of this matrix
    */
   determinant(): number {
      return mat4_ops.determinant(this);
   }

   /**
    * translates this matrix by a vector
    * 
    * @param v translation vector
    * @param out optional destination. defaults to `this`
    */
   translate(v: Vec3Like, out: Mat4 = this): Mat4 {
      return mat4_ops.translate(out, this, v);
   }

   /**
    * rotates this matrix by an angle around an arbitrary axis
    * 
    * @param rad angle in radians
    * @param axis rotation axis
    * @param out optional destination. defaults to `this`
    */
   rotate(rad: number, axis: Vec3Like, out: Mat4 = this): Mat4 {
      return mat4_ops.rotate(out, this, rad, axis);
   }

   /**
    * rotates this matrix by an angle around the X axis
    */
   rotate_x(rad: number, out: Mat4 = this): Mat4 {
      return mat4_ops.rotate_x(out, this, rad);
   }

   /**
    * rotates this matrix by an angle around the Y axis
    */
   rotate_y(rad: number, out: Mat4 = this): Mat4 {
      return mat4_ops.rotate_y(out, this, rad);
   }

   /**
    * rotates this matrix by an angle around the Z axis
    */
   rotate_z(rad: number, out: Mat4 = this): Mat4 {
      return mat4_ops.rotate_z(out, this, rad);
   }

   /**
    * scales this matrix by a vector
    * 
    * @param v scaling vector
    * @param out optional destination. defaults to `this`
    */
   scale(v: Vec3Like, out: Mat4 = this): Mat4 {
      return mat4_ops.scale(out, this, v);
   }

   /**
    * sets this matrix from a translation vector
    */
   from_translation(v: Vec3Like): Mat4 {
      return mat4_ops.from_translation(this, v);
   }

   /**
    * sets this matrix from a rotation around an axis
    */
   from_rotation(rad: number, axis: Vec3Like): Mat4 {
      return mat4_ops.from_rotation(this, rad, axis);
   }

   /**
    * sets this matrix from a scaling vector
    */
   from_scaling(v: Vec3Like): Mat4 {
      return mat4_ops.from_scaling(this, v);
   }

   /**
    * sets this matrix from a quaternion rotation
    */
   from_quat(q: QuatLike): Mat4 {
      return mat4_ops.from_quat(this, q);
   }

   /**
    * generates a perspective projection matrix
    *
    * @param fovy - vertical field of view in radians
    * @param aspect - aspect ratio. typically viewport width/height
    * @param near - near bound of the frustum
    * @param far - far bound of the frustum
    */
   perspective(fovy: number, aspect: number, near: number, far?: number): Mat4 {
      return mat4_ops.perspective(this, fovy, aspect, near, far);
   }

   /**
    * generates an orthogonal projection matrix
    *
    * @param left - left bound of the frustum
    * @param right - right bound of the frustum
    * @param bottom - bottom bound of the frustum
    * @param top - top bound of the frustum
    * @param near - near bound of the frustum
    * @param far - far bound of the frustum
    */
   ortho(left: number, right: number, bottom: number, top: number, near: number, far: number): Mat4 {
      return mat4_ops.ortho(this, left, right, bottom, top, near, far);
   }

   /**
    * generates a look-at matrix
    *
    * @param eye - position of the viewer
    * @param center - point the viewer is looking at
    * @param up - vec3 pointing up
    */
   look_at(eye: Vec3Like, center: Vec3Like, up: Vec3Like): Mat4 {
      return mat4_ops.look_at(this, eye, center, up);
   }

   /**
    * checks for exact equality with another matrix
    */
   equals(b: Mat4Like): boolean {
      return mat4_ops.equals(this, b);
   }

   /**
    * checks for approximate equality with another matrix
    */
   equals_approximately(b: Mat4Like): boolean {
      return mat4_ops.equals_approximately(this, b);
   }

   /**
    * performs a linear interpolation between this matrix and another
    */
   lerp(b: Mat4Like, t: number, out: Mat4 = this): Mat4 {
      return mat4_ops.lerp(out, this, b, t);
   }

   /**
    * calculates the adjoint of this matrix
    */
   adjoint(out: Mat4 = this): Mat4 {
      return mat4_ops.adjoint(out, this);
   }
}

export interface Mat4Like {
   readonly length: 16;

   [index: number]: number | undefined;

   [0]: number;
   [1]: number;
   [2]: number;
   [3]: number;
   [4]: number;
   [5]: number;
   [6]: number;
   [7]: number;
   [8]: number;
   [9]: number;
   [10]: number;
   [11]: number;
   [12]: number;
   [13]: number;
   [14]: number;
   [15]: number;
};

export interface Mat4 extends Mat4Like {
}