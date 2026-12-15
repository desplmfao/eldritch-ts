/** information about the package containing a processed file */
export interface PackageInfo {
   /** the name of the package (e.g., @scope/package-name) */
   name: string;
   /** the absolute path to the root directory of the package */
   root_path: string;
}