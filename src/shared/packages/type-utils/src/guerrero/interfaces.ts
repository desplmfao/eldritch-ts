'';/*!
 * Copyright (c) 2025-present, eldritch engine contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * you can find this file at: https://github.com/desplmfao/eldritch/blob/main/src/shared/packages/type-utils/src/guerrero/interfaces.ts
 */

import type { FixedIndices } from '@self/index';

import type { IView } from '@self/guerrero/index';

export interface IGuerreroArray<T> extends IView, Iterable<T> {
   length: number;

   [n: number]: T | undefined;

   get(index: number): T | undefined;
   set(index: number, value: T): boolean;
   push(...values: T[]): number;
   pop(): T | undefined;

   /**
    * retrieves the element at the specified index, creating it if it does not exist
    * 
    * if `index` is omitted, it behaves like `push`, creating a new element at the end
    * 
    * @param index - the index to ensure exists. defaults to appending
    * @param ctor_hint - constructor OR numeric type_id to use for instantiation in abstract array types
    */
   emplace(index?: number, ctor_hint?: unknown): T;

   indexOf(search_element: T, from_index?: number): number;
   includes(search_element: T, from_index?: number): boolean;

   /**
    * changes the contents of an array by removing or replacing existing elements and/or adding new elements in place
    * 
    * @returns an array containing the deleted elements
    */
   splice(start: number, delete_count?: number, ...items: T[]): T[];

   /**
    * checks if the specified index exists in the array
    */
   has(index: number): boolean;

   /**
    * removes the element at the specified index
    * 
    * @returns true if an element was removed, false if the index was out of bounds
    */
   delete(index: number): boolean;

   /** removes all elements from the array */
   clear(): void;

   each(callback: (value: T, index: number) => void): void;
   entries(): IterableIterator<[number, T]>;
   keys(): IterableIterator<number>;
   values(): IterableIterator<T>;
   [Symbol.iterator](): IterableIterator<T>;

   /** releases the heap memory used by this array and its elements */
   free(): void;

   /** performs a deep copy of elements from a native array or another view */
   z_$copy_from(source: this | Iterable<T>): void;
}

export interface IGuerreroFixedArrayBase<T, L extends number> extends IGuerreroArray<T>, Iterable<T> {
   readonly length: L;

   [n: number]: T | undefined;

   [Symbol.iterator](): IterableIterator<T>;
}

/**
 * the public-facing interface for a guerrero-managed fixed-size array
 */
export type IGuerreroFixedArray<T, L extends number> =
   (IGuerreroFixedArrayBase<T, L> & FixedIndices<T, L>);

/**
 * the public-facing interface for a guerrero-managed hash map
 */
export interface IGuerreroMap<K, V> extends IView, Iterable<[K, V]> {
   readonly size: number;

   clear(): void;
   delete(key: K): boolean;
   get(key: K): V | undefined;
   has(key: K): boolean;
   set(key: K, value: V): this;

   emplace(key: K): V;

   each(callback: (value: V, key: K) => void): void;
   entries(): IterableIterator<[K, V]>;
   keys(): IterableIterator<K>;
   values(): IterableIterator<V>;
   [Symbol.iterator](): IterableIterator<[K, V]>;

   /** releases the heap memory used by this map and its contents */
   free(): void;
   /** performs a deep copy from a native Map or another view */
   z_$copy_from(source: this | Map<K, V>): void;
}

/**
 * the public-facing interface for a guerrero-managed hash set
 */
export interface IGuerreroSet<T> extends IView, Iterable<T> {
   readonly size: number;

   add(value: T): this;
   clear(): void;
   delete(value: T): boolean;
   has(value: T): boolean;

   each(callback: (value: T) => void): void;
   entries(): IterableIterator<[T, T]>;
   keys(): IterableIterator<T>;
   values(): IterableIterator<T>;
   [Symbol.iterator](): IterableIterator<T>;

   /** releases the heap memory used by this set and its contents */
   free(): void;
   /** performs a deep copy from a native Set, array, or another view */
   z_$copy_from(source: this | Set<T> | T[]): void;
}

/**
 * the public-facing interface for a guerrero-managed sparse set
 */
export interface IGuerreroSparseSet extends IView, Iterable<number> {
   readonly size: number;

   has(value: number): boolean;
   add(value: number): boolean;
   delete(value: number): boolean;
   clear(): void;

   each(callback: (value: number) => void): void;
   entries(): IterableIterator<[number, number]>;
   keys(): IterableIterator<number>;
   values(): IterableIterator<number>;
   [Symbol.iterator](): IterableIterator<number>;

   /** releases the heap memory used by the sparse and dense arrays */
   free(): void;
   /** performs a deep copy from an iterable of numbers */
   z_$copy_from(source: this | Iterable<number>): void;
}