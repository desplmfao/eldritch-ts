/** represents a single entry in the asset index */
export interface AssetIndexEntry {
   /** relative path from the assets root directory */
   path: string;
   hash?: string;
   size?: number;
   type?: string;
}

/** represents the overall asset index structure */
export interface AssetIndex {
   assets: AssetIndexEntry[];
   generated_at?: number;
}