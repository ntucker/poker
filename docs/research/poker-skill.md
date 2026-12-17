# Poker science: evidence cards for the poker-tutor app

Collected 2026-12-17 by a research agent; each claim traced to its original source and rated. Separate from the plans, which link here. Cards with "abstract/press summary only" were not checked against full text: open the "How to check" place before relying on one.

Method note: each card was checked against the original paper's page, abstract or author-hosted PDF, or (where marked "abstract/press summary only") a publisher/university summary because the full text was not reachable. Reviewers should open the "How to check" location. Terms: **mbb/game** = thousandths of a big blind won per hand (1,000 mbb = 1 big blind). **Exploitability** = how much a perfect opponent could win per hand against a strategy. **Heads-up** = two players. **Limit** = fixed bet sizes; **no-limit** = any bet size.

## Summary (what is solid)

The most solid results are mathematical or computational: two-player limit hold'em is essentially solved (E1), and AIs have beaten top pros at heads-up no-limit (E2, E3) and six-player no-limit (E4), so "strong play" is a mixed, randomised strategy, not a fixed rulebook. Large datasets agree that poker is a mix of luck and skill, where skill shows only over many hands (E5, E6, E7). Players chasing losses or reducing risk when ahead is documented with real-money data (E8). Everything on tells, faces and tilt (E9–E11) is Moderate or Weak and should not drive hard advice.

## Evidence cards

### E1 — Heads-up limit hold'em is (essentially) solved

- **Claim:** A near-perfect strategy for two-player limit Texas Hold'em exists and was computed.
- **Evidence:** Exploitability 0.986 mbb/game, under the 1 mbb/game threshold; computation used CFR+ on a 200-node cluster, 1,579 iterations, 68.5 days. Dealer's theoretical edge bounded at 87.7–89.7 mbb/game.
- **Reasoning:** "Essentially solved" is defined as a lifetime of play (200 hands/hour, 12 h/day, 70 years) being unable to tell it from perfect play at 95% confidence. Limits: applies to two players and fixed bets only, not a home game with several players or no-limit.
- **Source:** Bowling, Burch, Johanson, Tammelin (2015), "Heads-up limit hold'em poker is solved," _Science_ 347(6218):145–149. Extended version: _Communications of the ACM_ 60(11), 2017, https://www.cs.ualberta.ca/~games/poker/publications/heads-up_limit_poker_is_solved.acm2017.pdf . Peer reviewed. Not contradicted (follow-on work builds on it). Funding: NSERC, Alberta Innovates, Compute Canada; no commercial conflict found.
- **Traced from:** News/blog coverage of "poker solved" all trace to this paper (one origin).
- **Rating:** Strong — mathematical/computational result, peer reviewed.
- **How to check:** ACM version, introduction/definition of "essentially solved" and the results section giving 0.986 mbb/game.

### E2 — Libratus beat four top pros at heads-up no-limit

- **Claim:** An AI beat elite human specialists at two-player no-limit hold'em.
- **Evidence:** 120,000 hands over 20 days (Jan 2017) vs Jason Les, Dong Kim, Daniel McAulay, Jimmy Chou; won by 147 mbb/hand; reported p = 0.0002 assuming hands are independent (authors note adaptation makes this approximate).
- **Reasoning:** Large sample, significant margin, beat each human individually. Limit: heads-up only; learned from self-play without human data, so it shows what strong play looks like, not how to teach it.
- **Source:** Brown & Sandholm (2018), "Superhuman AI for heads-up no-limit poker: Libratus beats top professionals," _Science_ 359(6374):418–424. https://par.nsf.gov/servlets/purl/10077416 . Peer reviewed. Not replicated by others (code unreleased) but corroborated by DeepStack (E3). Conflict: authors own part of Strategic Machine Inc., which licenses the technology; competition sponsored by CMU, Rivers Casino and others. Funded by NSF and ARO.
- **Traced from:** Press coverage ("AI beats poker pros") traces to this paper and CMU press releases (one origin).
- **Rating:** Strong — large sample, peer reviewed, independent corroboration (E3); conflict of interest noted.
- **How to check:** Results section ("147 mbb/hand") and the statistical-significance paragraph in the main text; competing-interests statement.

### E3 — DeepStack beat pros independently

- **Claim:** A second, independently built AI also beat professional heads-up no-limit players.
- **Evidence:** Study against professionals, 44,000 hands (per the arXiv page); win was statistically significant; strategies harder to exploit than earlier methods. Number of pros and exact margin not read from the page; open the paper.
- **Reasoning:** Different team and method from E2 arriving at the same conclusion strengthens both. Limit: smaller sample than E2; arXiv page summary only.
- **Source:** Moravčík et al. (2017), "DeepStack: Expert-level artificial intelligence in heads-up no-limit poker," _Science_ 356(6337):508–513 (DOI 10.1126/science.aam6960). https://arxiv.org/abs/1701.01724v3 . Peer reviewed. Academic funding; no commercial conflict identified (not fully checked).
- **Traced from:** Press coverage traces to this and the University of Alberta release (one origin).
- **Rating:** Strong — peer reviewed and consistent with E2 from an independent team.
- **How to check:** arXiv abstract (44,000 hands) and the results section of the _Science_ paper for the pro-by-pro margins.

### E4 — Pluribus beat pros at six-player no-limit

- **Claim:** An AI can beat elite pros in a multi-player game, which is closer to a home game.
- **Evidence:** Experiment 1 (5 pros + 1 AI): 10,000 hands, +48 mbb/game, SE 25, p = 0.028. Experiment 2 (1 pro + 5 AI copies, Chris Ferguson and Darren Elias, 5,000 hands each): +32 mbb/game overall, p = 0.014; Ferguson's individual result not significant (p = 0.107).
- **Reasoning:** Significant but modest sample; variance reduction (AIVAT) was used. Limits: no mathematical guarantee outside two-player games; Pluribus did not adapt to individual opponents.
- **Source:** Brown & Sandholm (2019), "Superhuman AI for multiplayer poker," _Science_ 365(6456):885–890. https://par.nsf.gov/servlets/purl/10119653 . Peer reviewed. Not independently replicated (code unreleased). Conflict: authors hold ownership interests in companies licensing the code; Facebook funded player payments.
- **Traced from:** Press coverage traces to this paper (one origin).
- **Rating:** Moderate — peer reviewed but p-values are modest and no replication.
- **How to check:** Results section, Experiments 1 and 2 numbers; competing-interests statement.

### E5 — Skilled players beat the field in real tournaments

- **Claim:** Players identified in advance as skilled earn more than others.
- **Evidence:** 2010 World Series of Poker: pre-identified skilled players averaged above +30% return on investment; all others about −15% (page gives no sample size).
- **Reasoning:** A pre-registered-style comparison (skill identified before events) is a sensible design. Limits: tournament elite, one year, sample size not verified here; "skilled" was judged from prior results, so partly circular.
- **Source:** Levitt & Miles (2014), "The role of skill versus luck in poker: evidence from the World Series of Poker," _Journal of Sports Economics_ 15(1):31–44; NBER working paper 17023 (2011). https://econpapers.repec.org/RePEc:sae:jospec:v:15:y:2014:i:1:p:31-44 . Peer reviewed. Consistent with E6. Cited in the US v. PokerStars litigation (listed in search results; not read). Conflict: not checked.
- **Traced from:** Freakonomics blog post and legal documents trace to this paper (one origin).
- **Rating:** Moderate — one solid peer-reviewed study, consistent with others, details only from abstract here.
- **How to check:** Abstract; NBER PDF https://www.nber.org/system/files/working_papers/w17023/w17023.pdf for sample size and the ROI table.

### E6 — Online results persist, and skill takes about 1,500 hands to show

- **Claim:** Players who win in one period tend to win in the next, so results reflect skill, not only luck.
- **Evidence:** About 456 million player-hand observations from 600,000+ accounts, real-money no-limit cash games, Oct 2009–Sep 2010. Top-decile players of one six-month period outperformed bottom-decile in the next; predictive power modest; simulation suggests skill outweighs chance after about 1,500 hands.
- **Reasoning:** Huge sample and a forward-looking test. Limits: online cash games from 2009–10; the "1,500 hands" depends on the authors' robustness measure and stake level.
- **Source:** Potter van Loon, van den Assem, van Dolder (2015), "Beyond chance? The persistence of performance in online poker," _PLoS ONE_ 10(3):e0115479. https://pmc.ncbi.nlm.nih.gov/articles/PMC4346402 . Peer reviewed. Consistent with E5 and E7. No poker-industry funding identified (data from an online site; check data-access statement).
- **Traced from:** Claims that "skill beats luck after N hands" often trace here or to E7, with different numbers (not the same origin).
- **Rating:** Strong — very large dataset and consistent with E5 and E7.
- **How to check:** Abstract, and the Results section on decile persistence and the simulations for the 1,500-hand figure (I read only the first 100,000 characters of the page).

### E7 — Poker is more luck than chess, but skill wins over time

- **Claim:** In a rating-spread comparison, poker has far less skill signal per game than chess, yet skill prevails over many games.
- **Evidence:** 4+ million online games across chess, poker, skat. Rating spread (SD) over 170 for chess vs at most 30 for poker/skat. About 100 games for a player one SD better to be 75% likely ahead. Abstract: poker has "about as much skill as chess when 75% of the chess results are replaced by a coin flip."
- **Reasoning:** A transparent, model-based way to compare games. Limits: depends on the Elo-type model and on online data; abstract and university press release only (full text restricted); poker sample alone not stated.
- **Source:** Duersch, Lambrecht, Oechssler (2020), "Measuring skill and chance in games," _European Economic Review_ 127:103472. https://ideas.repec.org/a/eee/eecrev/v127y2020ics0014292120301045.html ; press release https://www.uni-heidelberg.de/en/newsroom/skat-and-poker-more-luck-than-skill . Peer reviewed. Not contradicted; partly in tension with E5's framing but compatible.
- **Traced from:** Heidelberg press release and news items trace to this paper (one origin).
- **Rating:** Moderate — one peer-reviewed study, sensible method, not fully read.
- **How to check:** Abstract and the table of rating standard deviations by game.

### E8 — Losing players take more risk; winners ease off

- **Claim:** Experienced players change risk-taking with their current session result (a "break-even effect").
- **Evidence:** Abstract: players play more aggressively and take more risk when losing within a session and reduce risk/effort when ahead, in real online play data. Dataset size not confirmed (full text restricted).
- **Reasoning:** Matches reference-dependent loss aversion, an established finding in behavioural economics. Limits: observational; "aggressive" is not always a mistake in poker.
- **Source:** Eil & Lien (2014), "Staying ahead and getting even: risk attitudes of experienced poker players," _Games and Economic Behavior_ 87:50–69. https://ideas.repec.org/a/eee/gamebe/v87y2014icp50-69.html . Peer reviewed. Not directly replicated here; the general idea is supported by wider loss-chasing research. No conflict identified.
- **Traced from:** "Players chase losses" statements in poker media; not traced individually.
- **Rating:** Moderate — peer reviewed, sensible method, sample not verified.
- **How to check:** Abstract; the data section of the full paper for sample size.

### E9 — Tilt: experience does not clearly reduce it

- **Claim:** Players who feel losses more strongly report worse tilt; experience made players _perceive_ tilt as less severe, but did not lower reported severity.
- **Evidence:** N = 417 online survey; regression with mediation. Experience → perceived less severe tilt (supported); loss sensitivity → more tilt (supported); experience → lower tilt severity (not supported; the opposite direction).
- **Reasoning:** Self-reported and correlational; says nothing about actual decision quality. Limits: volunteer online sample.
- **Source:** Palomäki, Laakasuo, Salmela (2014), "Losing more by losing it: poker experience, sensitivity to losses and tilting severity," _Journal of Gambling Studies_ 30:187–200. https://link.springer.com/doi/10.1007/s10899-012-9339-4 . Peer reviewed. Not replicated. No conflict identified.
- **Traced from:** PokerNews feature on the study (links back to this origin).
- **Rating:** Weak — self-report, correlational, single study.
- **How to check:** Abstract and the hypothesis table (H1–H4).

### E10 — Arm movements, not faces, carried information about hand strength

- **Claim:** Observers judged hand quality better from pros' arm motion than from faces.
- **Evidence:** 78 undergraduates watched 2-second World Series of Poker clips (faces only, arms only, upper body). Faces only: below chance; whole upper body: about chance; arms only: best. A second experiment linked rated confidence and arm smoothness to hand quality. Exact accuracy figures not seen.
- **Reasoning:** Interesting but based on short clips, novice judges and pro players who were being filmed. Limits: no replication found; summary only.
- **Source:** Slepian, Young, Rutchick, Ambady (2013), "Quality of professional players' poker hands is perceived accurately from arm motions," _Psychological Science_ 24(11) (DOI 10.1177/0956797613487384). Summary: https://www.psychologicalscience.org/publications/observer/obsonline/to-call-a-players-poker-hand-look-to-the-arms-not-the-face.html . Peer reviewed. No replication located. No conflict identified.
- **Traced from:** Scientific American podcast, Science News, Columbia release (all lead to this one study).
- **Rating:** Weak — single small-sample study, no replication found.
- **How to check:** Open the paper itself (Experiment 1 accuracy by condition); the summary page lacks the statistics.

### E11 — Faces affected novices' betting in a lab task

- **Claim:** In a simplified call-or-fold game, trustworthy-looking opponent faces made players fold more and make slightly more mistakes.
- **Evidence:** 14 novice adults, 300 trials each; opponents bet randomly; about 1.8% more mistakes against trustworthy faces.
- **Reasoning:** Shows first impressions can bias betting, but the sample is tiny, the game is stripped down and findings may not reach real play.
- **Source:** Schlicht, Shimojo, Camerer, Battaglia, Nakayama (2010), "Human wagering behavior depends on opponents' faces," _PLoS ONE_ 5(7):e11663. https://pmc.ncbi.nlm.nih.gov/articles/PMC2908123 . Peer reviewed. No replication located. No conflict identified.
- **Traced from:** Popular "poker face" coverage; not traced individually.
- **Rating:** Weak — n = 14, novices, simplified task.
- **How to check:** Methods (participants, trials) and the results on mistakes by face type.

## Could mean for the app

Ideas from the research agent, not decisions: nothing here is approved to build.

- Use the solved/AI results as the benchmark for what strong play looks like (E1–E4). Caveat from the reviewing planner: these programs play a balanced, mixed strategy because their opponents adapt. Against opponents who do not adapt within a session, the best reply to their habits is usually a single action, which is what `docs/plans/opponent-model.md` computes. The full multi-player game is not solved (E4).
- Show skill honestly: judge decisions rather than outcomes (E7). The 1,500-hand figure of E6 is where skill overtook chance in one study's simulation of 2009–10 online cash games; it is not a general cutoff for live play, so the app should not quote it as one.
- Add a "session state" prompt: warn after a big loss or when playing to "get even" (E8; E9 supports the loss-sensitivity link but weakly).
- Opponent models should be built from observed actions (bets, frequency), not physical tells, since tell evidence is Weak (E10, E11).

## Could not verify / likely myths

- **Claim:** "Body language is 55% of communication, voice 38%, words 7%" (often applied to poker tells).
  **Where it circulates:** Many presentation, self-help and poker-strategy sites.
  **Why rejected:** Traces to Mehrabian's 1960s lab studies on single words judged for feelings and liking; he himself says it does not apply generally. I did not open the original papers in this session; treat as not supported for poker.
- **Claim:** "Poker is X% luck and Y% skill" (single numbers such as 75/25).
  **Where it circulates:** Articles, forums, legal briefs.
  **Why rejected:** No single true figure; it depends on the measure and number of hands (E5–E7 give different, method-bound answers).
- **Claim:** "Reliable tells (hand shaking, eye contact) reveal hand strength."
  **Where it circulates:** Poker strategy books and blogs.
  **Why rejected:** Only E10 and E11 are peer-reviewed support, both Weak; no replicated study found.
- **Claim:** "Tilt costs players a specific percentage of their winnings."
  **Where it circulates:** Poker training sites and blogs.
  **Why rejected:** I found no original dataset; E9 is self-report only.
- **Claim:** "Pluribus/Libratus are open to players as a coach."
  **Where it circulates:** AI-poker articles.
  **Why rejected:** Authors did not release code (E2, E4).
- **Not examined:** Fiedler & Rock (2009, Hamburg skill study), Linnet et al. on poker and dopamine (my search returned an unrelated page), overconfidence in poker specifically. No evidence recorded; do not rely on them.
