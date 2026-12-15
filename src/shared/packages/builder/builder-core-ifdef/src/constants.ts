export const REG_EXPS = {
   triple: /^\s*\/\/\/[\s]*#(?<token>\S+)(?:[\s]+(?<expression>.*?))?[\s]*$/,
} as const;

export const PLUGIN_NAME: string = 'builder-core-ifdef';
export const DEFAULT_COMMENT_PREFIX: string = '// ';