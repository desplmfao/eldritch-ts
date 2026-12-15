import type { SpanContents } from '@eldritch-engine/type-utils/miette/protocol';

/** interface for a syntax highlighter used during graphical report rendering */
export interface Highlighter {
   /**
    * starts a new highlighter state for the given snippet
    * 
    * allows implementations to detect language and initialize parsing logic
    */
   start_highlighter_state(source: SpanContents): HighlighterState;
}

/** stateful object that highlights lines incrementally */
export interface HighlighterState {
   /** highlights an individual line, returning a string with ansi escape codes or other formatting */
   highlight_line(line: string): string;
}

/** a default highlighter that performs no styling */
export class BlankHighlighter implements Highlighter, HighlighterState {
   start_highlighter_state(source: SpanContents): HighlighterState {
      return this;
   }

   highlight_line(line: string): string {
      return line;
   }
}