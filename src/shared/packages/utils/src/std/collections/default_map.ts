export class DefaultMap<K, V> extends Map<K, V> {
   z_$default_factory: () => V;

   constructor(
      default_factory: () => V, entries?: readonly (readonly [K, V])[] | null
   ) {
      super(entries);

      this.z_$default_factory = default_factory;
   }

   override get(key: K): V {
      if (!this.has(key)) {
         this.set(key, this.z_$default_factory());
      }

      return super.get(key)!;
   }
}