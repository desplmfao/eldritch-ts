export const PLUGIN_NAME = 'builder-core-logger-filter';

// TODO: use this directly from the logger package instead?
export const LOG_LEVEL_MAP: ReadonlyMap<string, number> = new Map([
   ['trace', 1],
   ['debug', 2],
   ['info', 3],
   ['success', 3],
   ['warn', 4],
   ['error', 5],
   ['critical', 5],
   ['assert', 5],
]);

export const DEFAULT_LOG_FILTER_ENV_VAR = 'LOG_FILTERS';
export const DEFAULT_LOG_FILTER_DEFAULT_LEVEL = 'info';