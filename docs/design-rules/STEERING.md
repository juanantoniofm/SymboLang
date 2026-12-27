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
9. Who judges "good" | my thumbnails (now) / owner like/dislike feeding weights | owner likes, see Codex suggestion 3.
10. Freeze the DSL | spec it now / after one more iteration | one more iteration; the review already changed NA/sixfold semantics.

## Codex discovery suggestions
11. Typed units and explicit missing-data states, plus group/adjacency/visible-overlap primitives | do / defer | do the group and adjacency primitives first (arrays and clusters need them).
12. Matched pairs: one composition, move one feature across its threshold, see drift in the others | do / defer | do; cheap with the generator and shows which features are entangled.
13. Blind owner preference trials with ties, prioritising pairs where hypotheses disagree | do / defer | do, 10 pairs per session in the Contact sheet dialog.
14. Mine short conditional rules from winners and losers, store supporting and breaking examples | do / defer | after 13 has data; not before.
15. Hold out whole composition families before promoting a rule to base | do / defer | do, using rulesets as families (hold out one ruleset per test).
