import type * as swc from '@swc/core/index';
import type { PackageInfo } from '@eldritch-engine/builder-core-logger-namespace/types';

export interface LogFilterRule {
   pattern: RegExp;
   level: number;
   original_pattern: string;
   original_level_string: string;
}

export interface LogFilterSettings {
   rules: LogFilterRule[];
   default_level_numeric: number;
}

export interface LogFilterTransformOptions {
   /** the original, untransformed source code string */
   source_code: string;
   /** absolute path to the file being processed, for context in errors/logs */
   absolute_file_path: string;
   /** information about the package the file belongs to (for base namespace derivation if needed) */
   package_info?: PackageInfo;
   /** root path of the project (for relative path calculation if needed) */
   project_root_path: string;
   /** parsed filter settings */
   filter_settings: LogFilterSettings;
   /** swc parsing options */
   parser_options: swc.ParseOptions;
   /** enable verbose logging from this module */
   verbose?: boolean;
}