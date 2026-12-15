export class CodegenError extends Error {
   constructor(
      message: string,
      readonly file_path: string,
      readonly class_name?: string,
      readonly property_key?: string | symbol
   ) {
      let full_message = `[guerrero codegen] ${message} in file '${file_path}'`;

      if (class_name) {
         full_message += ` for class '${class_name}'`;
      }

      if (property_key) {
         full_message += ` on property '${String(property_key)}'`;
      }

      super(full_message);

      this.name = 'CodegenError';
   }
}