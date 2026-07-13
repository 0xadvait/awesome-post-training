# Review decisions

This directory contains immutable review history as YAML or JSON documents conforming to `review/schema/review-decision.schema.json`.

Name files with the decision ID after replacing `review:` with `review-`, for example `review-method-sample-cycle-1.yaml`. Never overwrite an issued decision. A later cycle or reverification creates a new file and points `supersedes_decision_id` to its immediate predecessor. Reverification after a terminal outcome restarts at cycle 1.

Copy `review/templates/review-decision.yaml`, replace every sample value with reviewed facts, compute the record digest with `node scripts/review/validate-decisions.mjs --print-digests`, and run the validator. The template is a schema-valid `revise` example and is not a real decision.

An acceptance authorizes only the exact record digest and `last_verified` date it names. Decision files do not change producer shards and must not contain secrets, private reviewer contact data, or unpublished source material.
