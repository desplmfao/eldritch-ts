export function WasmExport(export_name?: string) {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}

export function Inline() {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}

export function Cold() {
   return function (
      target: unknown,
      property_key?: string,
      descriptor?: PropertyDescriptor
   ) {
      // nop
   };
}