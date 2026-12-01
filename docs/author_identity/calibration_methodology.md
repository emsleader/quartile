# Calibration and progressive adaptation (D9)

## Samples

`calibrate_profile` counts only samples labelled `original_author` that the author confirmed and permitted for processing. Co-authored, translated, edited and generated samples never define the baseline, even after approval.

## Split

The split is by **source document**: about 20% of documents are held out. A held-out document that shares more than 20% of its 8-word shingles with a training document is moved to training, so near-duplicates cannot inflate the test. Below 5 training documents, 300 training sentences or 1 held-out document the result is `insufficient_data` and no baseline is written. Persian and Turkish are segmented with their own rules. Only measures and checksums are stored, never sample text.

## Shrinkage towards the Q1 corpus

Per feature, language and genre:

θ = (1 − λ)·θ_Q1 + λ·θ_author, λ = τ² / (τ² + s²/n)

- θ_Q1: the reference value from the measured Q1 corpus (141 full texts, 501 abstracts; the 100-paper curated set is not measured).
- τ: between-paper spread of the feature in the corpus, IQR / 1.349.
- s²: the author's within-document variance; n: the author's independent documents.

With few documents the target stays close to the corpus; it moves to the author's own value as evidence accumulates. `author_context_select` returns each blended target with λ.

## Learning from tracked changes (D10)

Each before/after pair from a tracked .docx is an observation tied to its document and checksum. Evidence is counted per independent document; three consistent documents may *propose* a preference. Only the author can approve it, and approval is recorded as a USER DECISION. Proposals are validated leave-one-document-out.
