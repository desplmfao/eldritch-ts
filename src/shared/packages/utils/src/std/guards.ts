/**
 * type guard to filter out null and undefined values from an array
 * while correctly narrowing the type
 *
 * @example
 * const values: (string | null)[] = ["a", null, "b"];
 * const strings: string[] = values.filter(is_not_null); // ["a", "b"]
 */
export function is_not_null<T>(value: T | null | undefined): value is T {
   return value != null;
}