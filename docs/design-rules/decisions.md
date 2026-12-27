# Decisions ledger (design rules)

Add a row when a decision is made. Newest last. `Who`: owner = Juan, or the agent lane that proposed it.

| Date | Decision | Why | Who |
|---|---|---|---|
| 2026-12-27 | Build the rule-driven playground as a separate, hidden page that replaces the old one once proven. | Needs its own lane (UI, code, DSL); keep the old page safe. | owner |
| 2026-12-27 | "Good" is judged by the owner looking at labelled examples (which rule made each image) and choosing knowingly. Round 2 uses images (another lane renders them). | He rejected blind picks ("I'm not supposed to be blind"); prose and thumbnails of unlabelled output were not enough to decide. | owner |
| 2026-12-27 | Rules are authored in YAML (`rules.yaml`), generated into `rules.json` for the browser. | YAML is easier for him to edit by hand. | owner |
| 2026-12-27 | Add group and adjacency primitives to the language before more rules. Done: group, count, adjacent, visible_overlap. | Codex review said so and the owner agreed. | owner, Codex |
| 2026-12-27 | Keep/drop votes are recorded here, ledger style. Once rules are chosen they go into `rules.yaml`. The browser's localStorage votes are temporary. | Decisions should be recorded as we go. | owner |
| 2026-12-27 | Hold-out testing: try two approaches (by ruleset, random split) and compare; do not overthink. See STEERING.md "Two approaches to compare". | Internal organisation, he is happy to experiment. | owner |
| 2026-12-27 | Matched-pair experiments (change one feature, see drift): undecided, maybe at the design stage. | Owner wants to see it in action first. | pending |
| 2026-12-27 | Which base rules to remove; masked-photo handling; "invert" mode: pending his review of labelled images. | He can only choose by looking. | pending |
| 2026-12-27 | Freeze the rules language: no answer yet. | | pending |
| 2026-12-27 | The rule-driven playground is the only playground. Rules panel and rules bar are collapsed by default; old page, hidden page and their leftovers are deleted (git keeps history). | Owner likes it; it was a bit overcomplicated. | owner |
