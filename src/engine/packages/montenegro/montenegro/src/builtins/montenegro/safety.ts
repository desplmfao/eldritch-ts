export function assume(
   condition: boolean
): void {
   // nop - implemented by compiler
}

export function likely(
   condition: boolean
): boolean {
   return condition;
}

export function unlikely(
   condition: boolean
): boolean {
   return condition;
}