export type AssetId = string;

/**
 * a lightweight, type-safe reference to an asset
 * 
 * this handle is cheap to copy and store in components
 */
export class Handle<T extends Asset> {
   readonly brand: symbol = Symbol();
   readonly id: AssetId;

   constructor(
      id: AssetId
   ) {
      this.id = id;
   }
}

/** base class for all asset types. */
export abstract class Asset {
   handle!: Handle<this>;
}

/** the loading state of an asset */
export enum LoadState {
   NotLoaded,
   Loading,
   Loaded,
   Failed,
}