import type { Diagnostic } from '@self/miette/protocol';

export interface IDiagnosticManager {
   /**
    * adds a diagnostic to the collection
    * 
    * implementations should handle deduplication and merging here
    */
   add(diagnostic: Diagnostic): void;

   /**
    * clears all collected diagnostics
    */
   clear(): void;

   /**
    * returns true if any accumulated diagnostics have a severity of Error
    */
   readonly has_errors: boolean;

   /**
    * the list of collected diagnostics
    */
   readonly items: Diagnostic[];
}