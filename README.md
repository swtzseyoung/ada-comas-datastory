# Same Joke, Different Verdicts?

*Every week, thousands of people rate captions for The New Yorker's cartoon contest. Sometimes two people send in the exact same caption. Does the same joke get the same score?*

## The contest

Each week, The New Yorker prints a cartoon without a caption and asks readers to write one. Thousands of captions come in. Then other readers rate them, one at a time, as **not funny**, **somewhat funny** or **funny**. Each caption ends up with an average score between 1 and 3, and the best-scoring captions go on to the final vote.

There's a twist: the contest doesn't show every caption to the same number of people. To find the good ones quickly, it shows captions that start well more often. Most captions get a few dozen votes, while the favourites get thousands.

<iframe src="assets/plots/votes_per_caption.html" width="100%" height="450" frameborder="0"></iframe>

*In contests 635 to 659, almost every caption got close to the average number of votes. In contest 587, a few captions got dozens of times more than the average. (Observed data)*

Not every contest worked this way. In contests 635 to 659, every caption got about the same number of votes. Those contests would be the cleanest place to compare identical captions, but nobody submitted the same caption twice there, so we can't use them to answer our questions.

So in most contests, a caption's average score decides whether it gets seen at all. But how much can we trust that number?

## Same caption, different ratings

Here is a caption from contest 587:

> *"I don't get it."*

Two people submitted it, word for word. One copy was rated by **1,566** people and scored **1.81**. The other was rated by **81** people and scored **1.26**.

Same joke, same cartoon, same week. One copy looks like a contender, the other like a flop.

It isn't a one-off. We found **10,260 pairs** of identical captions in **78 contests**. Most gaps are much smaller than this one: the typical pair is **0.068 points** apart on the 1-to-3 scale (95% confidence interval 0.061 to 0.074). But about nine in ten pairs end up with different scores, and some are far apart.

<iframe src="assets/plots/gap_distribution.html" width="100%" height="450" frameborder="0"></iframe>

*Most identical captions land close together, but a long tail of pairs ends up far apart. (Observed data, 10,260 pairs)*

**RQ1. When the same caption is submitted twice to the same contest, how far apart are the two copies' average scores?** Typically about 0.07 points, with a long tail of much bigger gaps.

## Who gets shown, wins

Go back to *"I don't get it."* The copy that scored higher was also the one that got far more votes. That's the rule, not the exception: in **98% of pairs**, the copy with more votes has the higher score (not counting ties).

The more unequal the attention, the bigger the gap. When the two copies got similar numbers of votes (at most 25% apart), they're typically **0.03 points** apart. When one copy got more than ten times as many votes as the other, the typical gap is **0.35**, more than ten times larger.

<iframe src="assets/plots/gap_by_exposure.html" width="100%" height="520" frameborder="0"></iframe>

*The more unequal the number of votes, the further apart the two copies end up. (Observed data)*

That looks like the voting algorithm at work. But the pattern alone can't tell us which way it goes: did the better-rated copy get more votes, or did more votes push its score apart? To find out, we need a contest where we know for sure that the two copies are equally funny.

## A contest inside the computer

So we built one. We rebuilt each of the 78 contests in a simulation, where the two copies of a caption are, by construction, exactly the same joke with exactly the same appeal. Then we handed out the contest's real number of votes, and watched how far apart the copies drifted.

We tried several ways of handing out votes:

- **Random:** each vote goes to a random caption, ignoring the ratings so far.
- **Adaptive:** like the real contest, captions that are doing well get shown more. We tuned it so that the votes are spread across captions the way they were in each real contest, without looking at the score gaps.

Here is one simulated race between two identical copies under the adaptive rule:

<iframe src="assets/plots/toy_race.html" width="100%" height="520" frameborder="0"></iframe>

*Two identical copies start level. One gets a few good ratings early, gets shown more, and pulls away. (Simulation)*

## The algorithm picks the winner

Does the adaptive rule reproduce the "more votes, higher score" pattern?

<iframe src="assets/plots/who_wins.html" width="100%" height="500" frameborder="0"></iframe>

*With random voting, the more-voted copy wins half the time. The adaptive rule gets it right 97% of the time, close to the 98% we observe. (Observed vs simulation)*

Yes, almost exactly. With random voting, the copy with more votes wins only half the time, as a coin flip would. With the adaptive rule it wins **97%** of the time, close to the **98%** in the real data, even though the two copies are identical by construction. The voting algorithm alone can account for **which** copy ends up on top.

## But not how far apart they end up

What about the size of the gap?

<iframe src="assets/plots/gap_observed_vs_simulated.html" width="100%" height="540" frameborder="0"></iframe>

*Every simulated model produces smaller gaps than we observe. (Observed vs simulation)*

Here the simulation falls short. Every model we tried, random or adaptive, produces gaps that are **76 to 84%** of the observed typical gap. For the biggest gaps it's even less, about 70%. Across 200 simulated runs of every contest, not one reached the gap we actually see.

Adaptive voting changes **who** wins far more than it changes **by how much**. About a fifth of the typical gap is left that none of our models produce. A greedier version of the algorithm could produce bigger gaps, but only by handing out votes in a way these contests clearly didn't.

**RQ2. How much of that gap can the contest's adaptive voting algorithm account for, compared with random voting?** It accounts for which copy wins, but not for the size of the gap: random and adaptive voting both produce roughly 80% of the typical gap, and about a fifth is left unexplained.

## What equal averages can hide

An average squeezes three kinds of votes into one number. Two copies can share an average and still be received very differently.

Take *"My theory is evolving."* from contest 612. Both copies scored about **1.37**. But one got 65 "not funny", 40 "somewhat funny" and **no** "funny" votes. The other got 72 "not funny", only 16 "somewhat funny", and **10 "funny"**. One copy left people lukewarm; the other split them between indifference and laughter.

<iframe src="assets/plots/same_mean_split.html" width="100%" height="450" frameborder="0"></iframe>

*Same average, different crowd. (Observed data, contest 612)*

Is that unusual, or just what chance and the voting algorithm produce anyway?

<iframe src="assets/plots/rq3_result.html" width="100%" height="540" frameborder="0"></iframe>

*Real pairs differ in how their votes are split about as much as simulated pairs do. (Observed vs simulation, 3,697 pairs)*

Mostly, it's chance. We looked at 3,697 pairs of identical captions whose averages are within 0.05 of each other, with at least 20 votes on each copy. Their vote splits do differ, but the typical difference is small, and it's about the same in our simulated contests, random or adaptive. *"My theory is evolving."* is one of the rare pairs with a large difference, not the rule.

**RQ3. Do copies with similar average scores still differ in how their votes are split, by more than chance and the contest's voting algorithm would produce?** No. Their splits differ, but no more than chance and the voting algorithm already produce.

## What we take away

1. **The same joke doesn't get the same score.** Identical captions are typically about 0.07 points apart, and some are much further apart.
2. **The voting algorithm decides who wins.** The copy that gets shown more almost always ends up ahead, and a simulated adaptive contest reproduces that almost perfectly.
3. **But it doesn't explain the whole gap.** Even with identical copies and an adaptive algorithm, about a fifth of the typical gap is left over.
4. **Equal averages don't hide much more.** When two copies end up with the same average, their votes are split about as differently as chance would predict.

For a reader, that means a caption's score is a useful signal, but it carries some luck from how early votes fell and how much attention followed.

## What we can't say

- **We see totals, not voters.** We only have each caption's published vote counts, so we can't tell who voted, whether the same people rated both copies, or whether the two copies came from the same person.
- **Our simulation is simplified.** We don't know the exact algorithm or settings the contest used. Our adaptive rule is tuned to match how votes were spread, so it shows what such a rule *can* produce, not what happened to any specific caption.
- **Exact copies are rare.** They appear in only 78 contests, almost all between 542 and 619, so our results describe that period.
- **What's left over is unexplained.** The fifth of the gap that our models miss could come from changes over time, from voters who differ between copies, or from details of the real algorithm. Our data can't tell these apart.
- **Same joke, other words.** [TBD after the TA session: one line if RQ4 is dropped, e.g. "We also wanted to compare reworded versions of the same joke, but couldn't validate the matches in time." If RQ4 is kept, replace this with a short section before "What we take away".]

## For the curious

Every number here comes with its denominator and, where it applies, a confidence interval that resamples whole contests. The full methods, the maths of the simulation and the code are in our [project repository](https://github.com/epfl-ada/ada2026-ada-2026-project-group-1), in `results.ipynb`.

*Data: [New Yorker Caption Contest dataset](https://nextml.github.io/caption-contest-data/); [Zhang et al. (2024)](https://arxiv.org/abs/2406.10522).*

*Team COMAS: Ons, Miray, Amine, Cihan, Seyoung.*
