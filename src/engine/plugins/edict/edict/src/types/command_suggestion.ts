/** represents a single suggestion for command input completion */
export interface CommandSuggestion {
   /** the text to be inserted if this suggestion is chosen */
   text: string;
   /** an optional tooltip to display alongside the suggestion */
   tooltip?: string;
}