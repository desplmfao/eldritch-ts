export function escape_regex_string(str: string): string {
   return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}