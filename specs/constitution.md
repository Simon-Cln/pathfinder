# Constitution

Principles every spec, plan and change in this repository must respect. A spec may add
constraints; it may not relax these.

## 1. The student's data stays the student's

The analysis service processes a CV in memory for the duration of a request. It does not
write it to disk (caches included), does not log it, and sends it to no model or job service:
every model runs locally, and the only data sent to external job APIs are fixed search
keywords. Real CVs never enter the repository.

A CV may be kept for its owner, and only in these two places (amended 22 December 2026, by
decision of the project's owner):

- **in their browser**, so it need not be dropped again; a visible control forgets it;
- **in their own row of the project's database**, when they have created an account and are
  signed in. The row is readable and writable by them alone (row-level security), holds
  nothing the browser does not hold, and a visible control deletes it for good.

Nothing is kept for someone who has not asked for it: without an account, nothing leaves the
browser except the request to the analysis service.

## 2. A score must be explainable

Every number shown to a student can be traced to its inputs: the ranking exposes each of
its signals, matched and missing skills are listed, and the domain decision shows each model's
vote. No constant is presented as a result, and "no result" is displayed as such.

## 3. Nothing is invented

Generated text is built from the CV and the offer only. Missing information produces a shorter
letter, never a plausible-looking fabrication.

## 4. Measured before merged

A change to classification, extraction or ranking comes with numbers from `make evaluate`, on
data the models were not fitted on. Evaluation data that is synthetic is labelled as synthetic.

## 5. The core NLP is ours to read

Tokenizer, encoder and training loops are written in this repository and stay small enough to
be read in one sitting. Pretrained models may be added on top when a measurement shows what
they bring, provided they run locally, are small enough for a laptop CPU, and the pipeline
still works without them.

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
