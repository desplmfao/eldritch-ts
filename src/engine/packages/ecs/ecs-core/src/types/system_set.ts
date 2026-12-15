/**
 * a unique identifier for a group of systems
 * 
 * to define a new set, simply extend this class
 * 
 * @example
 * ```ts
 * export class PhysicsSet extends SystemSet {}
 * ```
 */
export abstract class SystemSet { }

/** type representing the constructor of a system set */
export type SystemSetConstructor = new () => SystemSet;

/** configuration options for a system set */
export interface SystemSetConfig {
   /** this set must run *before* the specified sets */
   before?: SystemSetConstructor[];

   /** this set must run *after* the specified sets */
   after?: SystemSetConstructor[];
}