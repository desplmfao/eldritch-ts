export const LOG_LEVEL_HIERARCHY: ReadonlyMap<string, number> = new Map([
   ['trace', 1],
   ['debug', 2],
   ['info', 3],
   ['success', 3],
   ['warn', 4],
   ['error', 5],
   ['critical', 5],
   ['assert', 5],
]);

export const ALL_LOG_LEVELS = [
   'TRACE',
   'DEBUG',
   'INFO',
   'SUCCESS',
   'WARN',
   'ERROR',
   'CRITICAL',
   'ASSERT',
] as const;