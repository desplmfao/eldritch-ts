# known build system bugs & unfixable quirks

this document tracks known issues within the entire codebase that are currently unfixable due to upstream limitations or architectural constraints

these are behaviors that must be respected to ensure build stability

---

## 1. swc span drift with leading comments

### symptom
the build process (like logger injections or guerrero) becomes completely unreliable or produces corrupted output when files begin immediately with any kind of comment

### cause
this is an issue related to how `@swc/core` calculates and reports ast node spans (byte offsets) when a module starts with comments. comments are often treated as "trivia" attached to the leading node. if the file starts with a comment, the span of the "module" or the first statement can be ambiguous or reported in a way that desynchronizes our logic

### workaround / fix
we explicitly force a "valid" ast node (a statement) to appear *before* any comments or headers

in `scripts/add_license_headers.ts`, we intentionally prepend an empty string statement:

```typescript
// do not remove the ''; part!
const HEADER_SIGNATURE = `'';/*!\n * Copyright ...`;
```

**do not remove this `'';`.**

it acts as an anchor that stabilizes swc's span calculations. if removed, the build system will very likely start mangling imports, deleting, and inserting incorrect chunks of code in files that start with a license header or any kind of comment

---

## 2. distinct classes with identical names within the same struct

### symptom
the codegen process completely fails when a single struct definition contains properties that reference **two completely different classes** that happen to share the **exact same class name**

example causing failure:
```typescript
import { ClashingClass as A } from './module_a';
import { ClashingClass as B } from './module_b';

@Reflectable()
class MyStruct {
   prop_a: A; // actual class name is ClashingClass
   prop_b: B; // actual class name is ClashingClass (but structure is different)
}
```

### cause
the codegen strategy doesn't really know how to import files using the 'as' keyword in imports and also in structs, so it either would try to fight which import gets imported or just not import at all
and also because of that the properties in `MyStruct` are both just renamed to `ClashingClass`

### workaround / fix
*   **rename one of the classes:** change the source class name to be unique
*   **container wrapper:** create a container class in another file that wraps one of the clashing types to change the type hierarchy structure effectively
*   **status:** fixable, but low priority. the use case of needing two identically named but structurally different data types in the exact same component is extremely narrow and generally bad practice anyway, and if i don't fix it, it forces developers to think about why they need to rethink their naming strategy anyway

**note:** this issue **only** affects the specific scenario where these clashing types are used within the *same* struct definition. the system handles name clashes perfectly fine across different files or different structs (as verified by the name clashing e2e test)