/**
 * an interface for a source of raw asset data
 * 
 * this abstracts away where assets come from (like over indexeddb or http fetching)
 */
export interface IAssetSource {
   /** the namespace this source provides assets for */
   readonly namespace: string;

   /**
    * asynchronously loads the raw bytes for a given asset path within this source's namespace
    * 
    * @param path the relative path of the asset within the namespace
    */
   load(path: string): Promise<ArrayBuffer>;
}