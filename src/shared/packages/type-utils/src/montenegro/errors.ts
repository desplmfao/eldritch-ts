export class MontenegroCompilerError extends Error {
   constructor(
      message: string,
      readonly file_path: string,
      readonly line?: number,
      readonly column?: number,
      readonly source_snippet?: string
   ) {
      let full_message = `[aot] ${message}\n   at ${file_path}`;

      if (line != null) {
         full_message += `:${line}:${column ?? 0}`;
      }

      if (source_snippet) {
         full_message += `\n\n   ${source_snippet}\n`;
      }

      super(full_message);

      this.name = 'MontenegroCompilerError';
   }
}