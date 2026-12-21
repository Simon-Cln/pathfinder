# Constitution

Principles every spec, plan and change in this repository must respect. A spec may add
constraints; it may not relax these.

## 1. The student's data stays the student's

A CV is processed in memory for the duration of a request. It is not written to disk, not
logged, not sent to a third party. Real CVs never enter the repository.

## 2. A score must be explainable

Every number shown to a student can be traced to its inputs: the ranking exposes its three
signals, matched and missing skills are listed, and the domain decision shows each model's
vote. No constant is presented as a result, and "no result" is displayed as such.

## 3. Nothing is invented

Generated text is built from the CV and the offer only. Missing information produces a shorter
letter, never a plausible-looking fabrication.

## 4. Measured before merged

A change to classification, extraction or ranking comes with numbers from `make evaluate`, on
data the models were not fitted on. Evaluation data that is synthetic is labelled as synthetic.

## 5. The core NLP is ours to read

Tokenizer, encoder and training loops are written in this repository and stay small enough to
be read in one sitting. Libraries are welcome around them (HTTP, PDF parsing, linear models),
not instead of them.

## 6. Degrade, don't break

A missing model checkpoint, an unreadable file or an unreachable API yields a clear message
and a working fallback where one exists (lexical classifier without the transformer), never a
blank screen or a stack trace.

## 7. One contract, two sides

The API schema is the single source of truth between backend and frontend. Both sides change
in the same commit, and the frontend holds no business logic that the backend could own.

## 8. Reproducible by one command

Install, run, test, train and evaluate are each one `make` target, with seeds fixed and
dependency versions locked.
