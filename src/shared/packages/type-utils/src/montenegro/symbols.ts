import { Valtype } from '@self/montenegro/wasm';

export interface LocalSymbol {
   /** */
   name: string;
   /** */
   wasm_type: Valtype;
   /** */
   ts_type: string;
   /** */
   index: number;
   /** */
   is_virtual: boolean;
}

export interface Scope {
   /** */
   symbols: Map<string, LocalSymbol>;
   /** */
   parent?: Scope;
   /** */
   depth: number;
}