'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/engine/packages/math/src/cpu/mat3.ts
 */

import * as mat3_ops from '@self/cpu/mat3_ops';

import type { Vec2Like } from '@self/cpu/vec2';
import type { Mat4Like } from '@self/cpu/mat4';
import type { QuatLike } from '@self/cpu/quat';

export class Mat3 {
   /**
    * sets a mat3 to the identity matrix
    *
    * @param out - mat3 to modify
    *
    * @returns `out`
    */
   static identity = mat3_ops.identity;

   /**
    * copies the values from one mat3 to another
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static copy = mat3_ops.copy;

   /**
    * multiplies two mat3's
    *
    * @param out - the receiving matrix
    * @param a - the first operand
    * @param b - the second operand
    *
    * @returns `out`
    */
   static multiply = mat3_ops.multiply;

   /**
    * transpose the values of a mat3
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static transpose = mat3_ops.transpose;

   /**
    * inverts a mat3
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static invert = mat3_ops.invert;

   /**
    * calculates the determinant of a mat3
    *
    * @param a - the source matrix
    *
    * @returns determinant of a
    */
   static determinant = mat3_ops.determinant;

   /**
    * calculates the adjugate of a mat3
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static adjoint = mat3_ops.adjoint;

   /**
    * translates a mat3 by the given vector
    *
    * @param out - the receiving matrix
    * @param a - the matrix to translate
    * @param v - vector to translate by
    *
    * @returns `out`
    */
   static translate = mat3_ops.translate;

   /**
    * rotates a mat3 by the given angle
    *
    * @param out - the receiving matrix
    * @param a - the matrix to rotate
    * @param rad - the angle to rotate the matrix by
    *
    * @returns `out`
    */
   static rotate = mat3_ops.rotate;

   /**
    * scales the mat3 by the dimensions in the given vec2
    *
    * @param out - the receiving matrix
    * @param a - the matrix to scale
    * @param v - the vec2 to scale the matrix by
    *
    * @returns `out`
    */
   static scale = mat3_ops.scale;

   /**
    * creates a mat3 from the upper-left 3x3 part of a mat4
    *
    * @param out - the receiving matrix
    * @param a - the source matrix
    *
    * @returns `out`
    */
   static from_mat4 = mat3_ops.from_mat4;

   /**
    * creates a mat3 from a quaternion rotation
    *
    * @param out - mat3 to create from the rotation
    * @param q - quaternion to create matrix from
    *
    * @returns `out`
    */
   static from_quat = mat3_ops.from_quat;

   /**
    * creates a 2D translation matrix
    *
    * @param out - mat3 to create from the translation
    * @param v - translation vector
    *
    * @returns `out`
    */
   static from_translation = mat3_ops.from_translation;

   /**
    * creates a 2D rotation matrix
    *
    * @param out - mat3 to create from the rotation
    * @param rad - the angle to rotate the matrix by
    *
    * @returns `out`
    */
   static from_rotation = mat3_ops.from_rotation;

   /**
    * creates a 2D scaling matrix
    *
    * @param out - mat3 to create from the scaling
    * @param v - scaling vector
    *
    * @returns `out`
    */
   static from_scaling = mat3_ops.from_scaling;

   /**
    * returns whether or not the matrices have exactly the same elements.
    *
    * @param a - the first matrix.
    * @param b - the second matrix.
    *
    * @returns true if the matrices are equal
    */
   static equals = mat3_ops.equals;

   /**
    * returns whether or not the matrices have approximately the same elements.
    *
    * @param a - the first matrix.
    * @param b - the second matrix.
    *
    * @returns true if the matrices are approximately equal
    */
   static equals_approximately = mat3_ops.equals_approximately;

   /**
    * performs a linear interpolation between two mat3's
    *
    * @param out - the receiving matrix
    * @param a - the first operand
    * @param b - the second operand
    * @param t - interpolation amount, in the range [0-1]
    *
    * @returns `out`
    */
   static lerp = mat3_ops.lerp;

   /**
    * resets this matrix to the identity matrix
    */
   identity(): Mat3 {
      return mat3_ops.identity(this);
   }

   /**
    * copies values from another matrix
    */
   copy(a: Mat3Like): Mat3 {
      return mat3_ops.copy(this, a);
   }

   /**
    * multiplies this matrix by another
    * 
    * @param b the matrix to multiply by (right side)
    * @param out optional destination. defaults to `this`
    */
   multiply(b: Mat3Like, out: Mat3 = this): Mat3 {
      return mat3_ops.multiply(out, this, b);
   }

   /**
    * transposes this matrix
    * 
    * @param out optional destination. defaults to `this`
    */
   transpose(out: Mat3 = this): Mat3 {
      return mat3_ops.transpose(out, this);
   }

   /**
    * inverts this matrix
    * 
    * @param out optional destination. defaults to `this`
    */
   invert(out: Mat3 = this): Mat3 {
      return mat3_ops.invert(out, this);
   }

   /**
    * calculates the determinant of this matrix
    */
   determinant(): number {
      return mat3_ops.determinant(this);
   }

   /**
    * calculates the adjoint of this matrix
    */
   adjoint(out: Mat3 = this): Mat3 {
      return mat3_ops.adjoint(out, this);
   }

   /**
    * translates this matrix by a vector
    * 
    * @param v translation vector
    * @param out optional destination. defaults to `this`
    */
   translate(v: Vec2Like, out: Mat3 = this): Mat3 {
      return mat3_ops.translate(out, this, v);
   }

   /**
    * rotates this matrix by an angle
    * 
    * @param rad angle in radians
    * @param out optional destination. defaults to `this`
    */
   rotate(rad: number, out: Mat3 = this): Mat3 {
      return mat3_ops.rotate(out, this, rad);
   }

   /**
    * scales this matrix by a vector
    * 
    * @param v scaling vector
    * @param out optional destination. defaults to `this`
    */
   scale(v: Vec2Like, out: Mat3 = this): Mat3 {
      return mat3_ops.scale(out, this, v);
   }

   /**
    * sets this matrix from the upper-left 3x3 part of a mat4
    */
   from_mat4(m: Mat4Like): Mat3 {
      return mat3_ops.from_mat4(this, m);
   }

   /**
    * sets this matrix from a quaternion rotation
    */
   from_quat(q: QuatLike): Mat3 {
      return mat3_ops.from_quat(this, q);
   }

   /**
    * sets this matrix from a translation vector
    */
   from_translation(v: Vec2Like): Mat3 {
      return mat3_ops.from_translation(this, v);
   }

   /**
    * sets this matrix from a rotation angle
    */
   from_rotation(rad: number): Mat3 {
      return mat3_ops.from_rotation(this, rad);
   }

   /**
    * sets this matrix from a scaling vector
    */
   from_scaling(v: Vec2Like): Mat3 {
      return mat3_ops.from_scaling(this, v);
   }

   /**
    * checks for exact equality with another matrix
    */
   equals(b: Mat3Like): boolean {
      return mat3_ops.equals(this, b);
   }

   /**
    * checks for approximate equality with another matrix
    */
   equals_approximately(b: Mat3Like): boolean {
      return mat3_ops.equals_approximately(this, b);
   }

   /**
    * performs a linear interpolation between this matrix and another
    */
   lerp(b: Mat3Like, t: number, out: Mat3 = this): Mat3 {
      return mat3_ops.lerp(out, this, b, t);
   }
}

export interface Mat3Like {
   readonly length: 9,

   [n: number]: number | undefined;

   [0]: number;
   [1]: number;
   [2]: number;
   [3]: number;
   [4]: number;
   [5]: number;
   [6]: number;
   [7]: number;
   [8]: number;
};

export interface Mat3 extends Mat3Like {
}