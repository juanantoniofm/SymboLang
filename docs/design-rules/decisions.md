# Decisions ledger (design rules)

Add a row when a decision is made. Newest last. `Who`: owner = Juan, or the agent lane that proposed it.

| Date | Decision | Why | Who |
|---|---|---|---|
| 2026-12-27 | Build the rule-driven playground as a separate, hidden page that replaces the old one once proven. | Needs its own lane (UI, code, DSL); keep the old page safe. | owner |
| 2026-12-27 | "Good" is judged by the owner looking at labelled examples (which rule made each image) and choosing knowingly. Round 2 uses images (another lane renders them). | He rejected blind picks ("I'm not supposed to be blind"); prose and thumbnails of unlabelled output were not enough to decide. | owner |
| 2026-12-27 | Rules are authored in YAML (`rules.yaml`), generated into `rules.json` for the browser. | YAML is easier for him to edit by hand. | owner |
| 2026-12-27 | Add group and adjacency primitives to the language before more rules. Done: group, count, adjacent, visible_overlap. | Codex review said so and the owner agreed. | owner, Codex |
| 2026-12-27 | Keep/drop votes are recorded here, ledger style. Once rules are chosen they go into `rules.yaml`. The browser's localStorage votes are temporary. | Decisions should be recorded as we go. | owner |
| 2026-12-27 | Hold-out testing: try two approaches (by ruleset, random split) and compare; do not overthink. See "Two approaches to compare" below. | Internal organisation, he is happy to experiment. | owner |
| 2026-12-27 | Matched-pair experiments (change one feature, see drift): undecided, maybe at the design stage. | Owner wants to see it in action first. | pending |
| 2026-12-27 | Which base rules to remove; masked-photo handling; "invert" mode: pending his review of labelled images. | He can only choose by looking. | pending |
| 2026-12-27 | Freeze the rules language: no answer yet. | | pending |
| 2026-12-27 | The rule-driven playground is the only playground. Rules panel and rules bar are collapsed by default; old page, hidden page and their leftovers are deleted (git keeps history). | Owner likes it; it was a bit overcomplicated. | owner |

## Two approaches to compare (hold-out), plan only, not built

The owner: do not overthink, try a couple of ways and compare. Goal: decide when a mined rule is trustworthy enough to become a base rule.

| | A: hold out by ruleset | B: random split by composition |
|---|---|---|
| idea | make rules from compositions of 3 rulesets, test them on the 4th, 5 rotations | pool all generated and starter compositions, 70% to mine/tune, 30% to test |
| measures | rule applicability (how often it is not NA), satisfaction lift vs. random compositions, threshold stability across folds | same |
| catches | rules that only work for one family | overfitting to single compositions |
| cost | 5 runs of the generator, no owner time | one run, no owner time |

Plan: (1) generate 200 compositions per ruleset with seeds recorded; (2) compute the three measures for A and B with the existing `measure`/`checkRule`; (3) compare which rules each approach flags as unstable; (4) show both lists to the owner as labelled images (the rule on one side, its best and worst example on the other) and record the pick in decisions.md. If they agree, keep B (simpler). Ask Codex to review the plan before building.
