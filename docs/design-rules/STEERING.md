# Steering questions: design rules (v2)

One line each: question | options | recommendation.

## From the README
1. Angle vs curve measure | turning share in corners (now) / plus straight-length share / either | keep turning share, add straight-length as a second measure and compare on 20 shapes.
2. Rules that break rules on purpose | only skip (now) / an `invert` mode that wants the opposite | add `invert` for 3 rules and look at the results before deciding.
3. Satisfaction scoring | soft linear (now) / pass-fail plus weight | pass-fail in the Why panel, soft score kept inside the search.
4. Which base rules to keep | the 6 now / fewer / owner picks | owner deletes any from the list; start with ink-band (weakest evidence).
5. Keep/drop storage | this browser (now) / exported ruleset file | export as JSON the owner can hand-edit and re-import.
6. Roles | inferred from ink (now) / declared in the doc | inferred for now, allow an optional role tag per layer later.
7. Missing rule areas (text, panels, multi-photo) | in scope / out of scope | out of scope until the shape rules are trusted.
8. Photo masks | thin emblems are bad masks: restrict to heavy letters / add thick emblems / raise `c` | raise `c` default to 0.5 and require visible coverage (done) first.
9. Who judges "good" | DECIDED: the owner, looking at labelled images | see decisions.md.
10. Freeze the DSL | spec it now / after one more iteration | one more iteration; the review already changed NA/sixfold semantics.

## Codex discovery suggestions
11. Typed units and explicit missing-data states, plus group/adjacency/visible-overlap primitives | do / defer | do the group and adjacency primitives first (arrays and clusters need them).
12. Matched pairs: one composition, move one feature across its threshold, see drift in the others | do / defer | do; cheap with the generator and shows which features are entangled.
13. Owner preference trials with ties (Codex suggested blind picks) | REJECTED by the owner: not blind. Instead the owner sees labelled examples (which rule made each image) and chooses knowingly | contact-sheet images labelled with their rules, owner marks keep/drop.
14. Mine short conditional rules from winners and losers, store supporting and breaking examples | do / defer | after 13 has data; not before.
15. Hold out whole composition families before promoting a rule to base | do / defer | do, using rulesets as families (hold out one ruleset per test).

## Two approaches to compare (hold-out), plan only, not built

The owner: do not overthink, try a couple of ways and compare. Goal: decide when a mined rule is trustworthy enough to become a base rule.

| | A: hold out by ruleset | B: random split by composition |
|---|---|---|
| idea | make rules from compositions of 3 rulesets, test them on the 4th, 5 rotations | pool all generated and starter compositions, 70% to mine/tune, 30% to test |
| measures | rule applicability (how often it is not NA), satisfaction lift vs. random compositions, threshold stability across folds | same |
| catches | rules that only work for one family | overfitting to single compositions |
| cost | 5 runs of the generator, no owner time | one run, no owner time |

Plan: (1) generate 200 compositions per ruleset with seeds recorded; (2) compute the three measures for A and B with the existing `measure`/`checkRule`; (3) compare which rules each approach flags as unstable; (4) show both lists to the owner as labelled images (the rule on one side, its best and worst example on the other) and record the pick in decisions.md. If they agree, keep B (simpler). Ask Codex to review the plan before building.
