import type { EntityId } from '@self/types/entity';

export function* entity_id_iterator(): IterableIterator<EntityId> {
   yield* number_iterator() as IterableIterator<EntityId>;
};

export function* number_iterator(): IterableIterator<number> {
   let id = 0;

   while (true) {
      yield ++id;
   }
}