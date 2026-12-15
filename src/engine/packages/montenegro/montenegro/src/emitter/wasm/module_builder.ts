import { BinaryWriter } from '@self/emitter/wasm/binary_writer';

export enum SectionId {
   Type = 1,
   Import = 2,
   Function = 3,
   Table = 4,
   Memory = 5,
   Global = 6,
   Export = 7,
   Start = 8,
   Element = 9,
   Code = 10,
   Data = 11
}

export class ModuleBuilder {
   writer = new BinaryWriter();

   constructor() {
      this.writer.write_bytes([0x00, 0x61, 0x73, 0x6D]);
      this.writer.write_bytes([0x01, 0x00, 0x00, 0x00]);
   }

   write_section(id: SectionId, payload: Uint8Array): void {
      if (payload.length === 0) {
         return;
      }

      this.writer.write_byte(id);
      this.writer.write_uleb128(payload.length);
      this.writer.write_bytes(payload);
   }

   get_buffer(): Uint8Array {
      return this.writer.buffer;
   }

   static create_vector(items: Uint8Array[]): Uint8Array {
      const writer = new BinaryWriter();

      writer.write_uleb128(items.length);

      for (const item of items) {
         writer.write_bytes(item);
      }

      return writer.buffer;
   }
}