/** */
export const IS_WORKER = typeof WorkerGlobalScope !== 'undefined'
   && typeof self !== 'undefined'
   && self instanceof WorkerGlobalScope;

/** placebo logic for now */
export const THREAD_ID = IS_WORKER
   ? 1 // change this
   : 0;

/** */
export class Thread { }