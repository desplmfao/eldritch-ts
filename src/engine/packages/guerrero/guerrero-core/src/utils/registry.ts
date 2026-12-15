/**
 * a marker function used to request a list of all concrete implementations of an abstract class at build time
 *
 * at runtime (without build transformation), this returns an empty array
 *
 * during the build process, this call is replaced with an import to the generated internal registry
 *
 * @example
 * ```ts
 * export const SHAPES = define_abstract_registry(Shape);
 * ```
 *
 * @param ctor the abstract base class constructor
 */
export function define_abstract_registry<T>(
   ctor: abstract new (...args: any[]) => unknown
): (() => T)[] {
   return [];
}