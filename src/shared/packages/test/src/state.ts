import type { SuiteDefinition } from '@self/types';

export const root_suite: SuiteDefinition = {
   name: 'root',
   tests: [],
   children: [],
   before_each: [],
   after_each: [],
   before_all: [],
   after_all: [],
};

export const state = {
   current_suite: root_suite,
   global_call_counter: 0,
};