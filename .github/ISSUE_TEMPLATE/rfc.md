---
name: rfc proposal
about: a template for new rfc proposals
title: "[rfc] "
labels: rfc
assignees: desplmfao

---

<!--
thank you for proposing a new rfc!

please follow the guidelines outlined in the rfc template for your proposal. you can find the template in the repository at `docs-site/template-rfc.md`.

the sections below are pre-filled with the structure from the template. please replace the placeholder text with your detailed proposal.

before submitting, please ensure your title is descriptive and follows the format: "[rfc] descriptive title of the proposal"
-->

# RFC: [Descriptive Title of the Proposal][^1]

-   **RFC #:** [to be assigned]
-   **Stage:** [to be assigned]
-   **Author(s):** [@your-github-handle]
-   **Shepherd(s):** [to be assigned]
-   **Last Modified:** YYYY-MM-DD
-   **Related RFCs:** [Link to related RFCs]

<!--
   VISUAL INDICATOR (select one and delete the others)

   ![Stage 0](https://img.shields.io/badge/Stage%200-Moonshot-red)
   ![Stage 1](https://img.shields.io/badge/Stage%201-Proposal-orange)
   ![Stage 2](https://img.shields.io/badge/Stage%202-Draft-yellow)
   ![Stage 3](https://img.shields.io/badge/Stage%203-Candidate-blue)
   ![Stage 4](https://img.shields.io/badge/Stage%204-Established-brightgreen)
   ![Superseded](https://img.shields.io/badge/Status-Superseded-blueviolet)
-->

## 0. Abstract

A brief, one-paragraph summary of the proposal. It should state the core problem being solved and the essence of the proposed solution. This is the "elevator pitch."[^2]

## 1. Motivation

This section provides the context and explains *why* this proposal is necessary.

-   **Problem Statement:** Clearly describe the problem this RFC addresses. What is difficult, inefficient, or impossible with the current state of the engine? What use cases does this support?
-   **Goals:** A clear, itemized list of what this proposal aims to achieve.
-   **Non-Goals (Optional):** A list of related things that are explicitly *not* being addressed by this proposal, to help scope the discussion.

## 2. Guide-level Explanation

Explain the proposal as if it were already included in the engine and you were teaching it to a new developer.

-   Introduce new named concepts clearly.
-   Explain the feature through simple examples of solutions to concrete problems.
-   Explain how developers should *think* about the feature and how it should impact the way they use the engine. The impact should be explained as concretely as possible.
-   If applicable, provide sample error messages, deprecation warnings, or migration guidance.
-   If applicable, explain how this feature compares to similar existing features and in what situations a developer would use each one.

## 3. Detailed Design

This is the technical core of the RFC, describing the "how." It should be detailed enough for another engineer to understand and begin implementing the feature.

**Implementation Guidelines:**
-   **Scoped:** Avoid creating RFCs for huge design spaces. Pick a specific feature slice and describe it in as much detail as possible.
-   **Unambiguous:** Two developers implementing this RFC should come up with nearly identical implementations.
-   **Implementable:** Merged RFCs should only depend on features from other merged RFCs and existing engine features.

**Content:**
-   Use sub-sections to break down the architecture into logical components.
-   Include conceptual code snippets for APIs, interfaces, and important data structures.
-   Use diagrams (text-based or linked images) to illustrate complex flows or relationships.
-   Describe the step-by-step operational flow for key use cases.
-   Explain the reasoning behind significant technical choices, especially any tricky details or corner cases.

## 4. API Impact & Migration

This section details how the proposal affects the engine's public and internal APIs.

-   **Public API Changes:** List any new, changed, or removed public functions, classes, components, or resources that a game developer using the engine would interact with.
-   **Internal API Changes:** Describe changes to internal systems that other engine developers need to be aware of.
-   **Migration Strategy:** If this is a breaking change, provide a clear, step-by-step plan for migrating existing code and assets to the new system.

## 5. Performance Considerations

Analyze the performance implications of the proposed design.

-   **Build-Time Performance:** How does this affect compilation or asset processing times?
-   **Runtime Performance:** How does this affect runtime performance (CPU, GPU, memory)?
-   **Benchmarks:** Describe any benchmarks that should be run to validate performance claims.

## 6. Drawbacks

Why should we *not* do this? What are the weaknesses, trade-offs, or negative consequences of this design?

## 7. Rationale and Alternatives

-   Why is this design the best in the space of possible designs?
-   What other designs have been considered, and what is the rationale for not choosing them?
-   What objections immediately spring to mind? How have you addressed them?
-   What is the impact of not doing this?

## 8. Prior Art

Discuss prior art, both the good and the bad, in relation to this proposal.

-   Does this feature exist in other engines or libraries? What experiences have their communities had?
-   Are there any published papers, articles, or talks that discuss this topic?

## 9. Unresolved Questions

-   What parts of the design do you expect to resolve through the RFC process before this gets merged?
-   What parts of the design do you expect to resolve through the implementation of this feature before the PR is merged?
-   What related issues do you consider out of scope for this RFC that could be addressed in the future?

## 10. Future Possibilities

Think about the natural extension and evolution of your proposal.

-   What are the logical next steps after this RFC is implemented?
-   What new features or optimizations could be built on this foundation?
-   This is also a good place to "dump ideas" if they are out of scope for the current RFC but otherwise related.

## 11. Conclusion

A strong closing statement summarizing the proposal and its benefits, reiterating why it is the right path forward for the engine.

---
### Footnotes

[^1]: footnote 1
[^2]: footnote 1