'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/index.ts
 */

export type ObjK = string | number | symbol;

export type Isolate<T> = {
   [P in keyof T]: T[P];
};

export type Prettify<T> = T extends object
   ? T extends infer O
   ? { [K in keyof O]: O[K] }
   : never
   : T;

export type NeverKey<T> = {
   [K in keyof T]: never;
} & {};

export type Merge<T, U> = {
   [K in keyof T | keyof U]: K extends keyof U ? U[K] : K extends keyof T ? T[K] : never;
};

export type Inverse<T extends Record<ObjK, ObjK>> = {
   [K in keyof T as T[K]]: K;
};

export type MaybeArray<T> = T | T[];
export type MaybePromise<T> = T | Promise<T>;

export type IsAny<T> = 0 extends (1 & T) ? true : false;
export type IsUnknown<T> = unknown extends T ? (IsAny<T> extends false ? true : false) : false;

export type BuildTuple<T, L extends number, R extends unknown[] = []> = R['length'] extends L
   ? R
   : BuildTuple<T, L, [T, ...R]>;

export type FixedTuple<T, L extends number, R extends unknown[] = []> =
   R['length'] extends L ? R : FixedTuple<T, L, [...R, T]>;

export type FixedIndices<T, L extends number> = {
   [K in keyof FixedTuple<T, L> as K extends `${number}` ? K : never]: T;
};

export type DeepMutable<T> = {
   -readonly [P in keyof T]: T[P] extends object
   ? DeepMutable<T[P]>
   : T[P] extends number ? number
   : T[P] extends boolean ? boolean
   : T[P] extends string ? string
   : T[P];
};

/**
 * matches T or its potential binary-backed Guerrero equivalent
 */
export type Matchable<T> =
   T |
   (T extends Array<infer U> ? ArrayLike<Matchable<U>> :
      T extends Map<infer K, infer V> ? Map<K, V> :
      T extends Set<infer S> ? Set<S> :
      T extends object ? { [K in keyof T]?: Matchable<T[K]> } :
      T);

export type HasExtraKeys<T, Base> = Exclude<keyof T, keyof Base> extends never
   ? false
   : true;

export type IsSeen<T, Seen> = [T] extends [Seen]
   ? true
   : false;

// TODO: unhardcode component stuff from ecs here
export type NonFunctionProperties<T> = {
   [K in keyof T as
   T[K] extends Function ? never
   : K extends `z_$${string}` ? never
   : K extends 'dependencies' ? never
   : K
   ]: T[K];
};