import type { IAllocator, IViewConstructor, IView, Pointer } from '@eldritch-engine/type-utils/guerrero/index';
import { Struct } from '@eldritch-engine/type-utils/guerrero/struct';

export class PrimitiveView<T extends number | bigint | boolean> extends Struct {
   constructor(
      buffer: ArrayBufferLike,
      byte_offset: Pointer,
      allocator: IAllocator | undefined,
      //
      owner_constructor: IViewConstructor<IView> | undefined,
      owner_allocation_ptr: Pointer | undefined,
      //
      is_new_instance: boolean
   ) {
      super(
         buffer,
         byte_offset,
         allocator,
         //
         owner_constructor,
         owner_allocation_ptr,
         //
         is_new_instance
      );
   }

   get value(): T {
      throw new Error('not implemented');
   }

   set value(v: T) {
      throw new Error('not implemented');
   }

   override z_$copy_from(
      source: T
   ): void {
      if (source == null) {
         return;
      }

      this.value = source;
   }
}