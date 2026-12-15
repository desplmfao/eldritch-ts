import { compile_all_tests } from '@eldritch-engine/builder-core/compile_tests';
import { get_runtime_args } from '@eldritch-engine/utils/std/cli';

const args = get_runtime_args();

const force = args.get_bool('force');
const include_ignored = args.get_bool('include-ignored');
const specific_file = args.get_string('file') ?? args.get_positional(0);

await compile_all_tests({
   force,
   include_ignored,
   specific_file
});