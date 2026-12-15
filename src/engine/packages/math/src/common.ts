/** */
export let EPSILON = 0.000001;

/**
 * set the value for EPSILON for various checks
 *
 * @param v - value to use for EPSILON
 *
 * @returns previous value of EPSILON
 */
export function set_epsilon(
   v: number
): number {
   const old = EPSILON;

   EPSILON = v;

   return old;
}