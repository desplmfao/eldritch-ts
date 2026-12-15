import type { ResourceConstructor } from '@self/types/resource';

export interface IStorage<K extends ResourceConstructor = ResourceConstructor> {
   get size(): number;
   get [Symbol.toStringTag](): string;

   get<T extends K>(key: T): InstanceType<T> | undefined;
   set<T extends K>(key: T, value: InstanceType<T>): this;
   has(key: K): boolean;
   delete(key: K): boolean;
   clear(): void;
}