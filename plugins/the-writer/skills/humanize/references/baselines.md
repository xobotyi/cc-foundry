# Measured Baselines

Every number here comes from a published measurement, from a count this skill's maintainers made, or from a floor the
skill chose, and the section that holds the number says which. Read this file when a call is contested, when a threshold
decides whether to mark a passage, or before adding a pattern to the catalog.

**A threshold is evidence, never a gate.** The strongest corpus below holds eighteen documents in one genre. A document
that crosses a threshold gets read, not rewritten.

## Separators that hold

Measured on 10 AI landing and documentation pages (4,853 words, OpenClaw project sites) against 8 pre-LLM human
documents (15,317 words: SQLite testing docs, Spolsky 2000, antirez 2018, Graham 2009, Evans 2019, and the ripgrep,
Redis, and Requests READMEs). Source: `https://github.com/osolmaz/ai-smell` and `https://solmaz.io/ai-de-smeller`,
July 2026.

| Marker                                  | Human     | AI        | Threshold                            |
| --------------------------------------- | --------- | --------- | ------------------------------------ |
| Labeled bullets, share of all bullets   | 0–11%     | 53–100%   | above 30%                            |
| Exactly-three enumerations per 1k words | 0.0–2.0   | 6.3–15.9  | above 3 per 1k                       |
| Phrase triads per 1k words              | 0.0–2.8   | 0.0–12.6  | carries from the enumeration rule    |
| Adjacent-sentence cohesion (cosine)     | 0.81–0.91 | 0.67–0.78 | below 0.80, one crossover in 18 docs |
| Sentence flow (mean run percentile)     | 0.49–0.73 | 0.19–0.41 | below 0.45                           |

A labeled bullet is a short label, then punctuation, then an explanatory sentence. Cohesion is the mean cosine
similarity between spaCy word-vector means of adjacent sentences inside a paragraph; MiniLM sentence embeddings failed
to separate the same groups, which is the negative control on the metric. The AI cohesion range covers 9 of the 10 AI
documents: the tenth crosses into the human range, and that is the crossover the threshold carries.

The author's own caveat governs all five: "eighteen documents make a demonstration rather than a validated classifier."
The AI half is one model's output in one genre, and the human half predates the LLM era, so post-2022 human writing on
landing pages is untested against these numbers.

## Separators that failed

- **Sentence-length variance.** Coefficient of variation 0.65 for AI, 0.66 for human — the metric does not separate the
  groups, and the study rejects it (ai-smell, July 2026). An earlier measurement found lower burstiness for LLaMA and
  LLaDA at temperature 0 against human text (`https://arxiv.org/abs/2507.10475`, July 2025, 2,000 model samples), so the
  direction survives per model and fails as a genre-independent rule. Never mark a passage for even sentence lengths
  alone, and never instruct a rewrite to vary sentence length as an end in itself.
- **Contractions.** Rates span roughly 25× across current models: Claude Haiku 4.5 at 30,611.9 per million words,
  Mistral-Nemo-Instruct 7,505.3, OLMo-3-7B-Instruct 4,907.5, Qwen3-14B-Instruct 2,259.6, Gemini-3-Flash 1,563.6,
  GPT-5.4-Mini 1,235.9 (`https://arxiv.org/abs/2608.06589`, August 2026, ~5.38M words). Gemini-3-Flash spends 86.8% of
  its contractions on negation. Contraction density is a model fingerprint, not an authorship signal, in either
  direction.
- **Type-token ratio** over the first 280 words: human 0.53–0.67, AI 0.59–0.69 — overlapping and register-dependent
  (ai-smell).

## Em-dash density

Human baseline 3.23 per 1,000 words, range 0.33–17.12 across eight published essays (57,232 words). Unconstrained model
output: GPT-4.1 10.62, Claude Opus 4.6 9.09, Claude Sonnet 4 8.29, DeepSeek V3 6.95, Llama models 0.00. Under a
prose-suppression instruction: GPT-4.1 9.10 (14% reduction), Claude Opus 4.6 0.19 (98% reduction). Source:
`https://arxiv.org/abs/2603.27006`, February–March 2026, ~240,000 words across twelve models.

Two consequences. A suppression instruction overshoots on some models: Claude Opus 4.6 lands at 0.19 per 1,000, below
the low end of the essay range, so a suppressed draft is recognizable as suppressed. Headings, bullets, and bold went to
zero under the same instruction while em dashes did not, because the dash is valid prose punctuation and a structural
marker at once.

The spread rules the marker out for anything inside it. Human rates run from 0.0 to 17.12 per 1,000 words across the
essay and landing-page corpora, and the essay study's model rates of 0.00 to 10.62 sit inside that span, so a density
within it carries no evidence of authorship.

Rates above the span exist. The landing-page corpus reports human 0.0–4.7 per 1,000 words against AI 0.0–61.3
(ai-smell), and 61.3 is roughly thirteen times the top of the human range there. A rate that far out is a drafting
defect, measured on one genre and one model's output. It still marks no passage, because density points at no passage to
read.

## Article-led sentence openers

Share of prose sentences whose first word is `The`, `A`, `An`, `Each`, or `Every`, counted by this skill's maintainers
in December 2026. The count takes paragraphs only, with headings, list items, tables, and code removed, splits on
sentence-final punctuation before a capital, and drops sentences under four words.

| Corpus                                                      | Sentences | Article-led | Mean words per sentence |
| ----------------------------------------------------------- | --------- | ----------- | ----------------------- |
| git 2.20 user manual, workflows, core tutorial              | 913       | 7.3%        | 17.5                    |
| Django 2.2 topic guides (URLs, queries, cache, migrations)  | 654       | 12.4%       | 16.9                    |
| PostgreSQL 11 manual, MVCC and WAL chapters                 | 598       | 15.2%       | 20.4                    |
| Kubernetes 1.14 concept pages (pods, services, deployments) | 772       | 16.8%       | 17.2                    |
| Go 1.12 "Effective Go" and "How to Write Go Code"           | 809       | 21.0%       | 17.9                    |
| Generated product documentation, 60 pages, Claude 5 family  | 1,384     | 34.8%       | 13.6                    |
| Generated chat replies, 22 coding sessions, Claude 5 family | 3,417     | 25.0%       | 13.7                    |

The human sets predate 2020 and span 7.3% to 21.0%. The generated documentation sits at 34.8%, and its single pages run
from under 20% to 65%. The 25% threshold is chosen between the top of the human range and the generated mean, and the
drafting target of a fifth sits at the top of the human range. No source publishes either number: a literature search in
December 2026 found no study that reports sentence-opener shares for human or generated text.

The caveats are heavy. Both generated rows come from one model family, the documentation from one project and the chat
replies from one repository's sessions, so the shares measure that setup and not generated text at large. All seven rows
are technical writing: first-person and narrative prose open on other words, and the threshold says nothing there. The
share depends on the page: a page about one product drafts at 18–22% with no rule at all, while a page that defines many
concepts drafts at 46–59%, because each concept gets a sentence that opens "A <term>".

`Each` and `Every` are in the set because the model reaches for them. Under a limit that named only `The`, `A`, and
`An`, sentences opening on `Each`, `Every`, `Any`, or `All` rose from about 5% to between 9% and 17%, against 0.5% to
2.2% in the five human sets.

Headless runs on Claude Fable 5.2, December 2026, drafting two concept pages from fact lists, six runs per arm:

- **This skill before and after the rule**: 56.5% (170 sentences, six runs) to 25.8%, the mean of twenty-four runs that
  ranged from 10% to 46%.
- **A session with the skill and an output style that carries the same limit**: 56.5% (214 sentences) to 17.7% (186
  sentences).
- **Editing two of the generated pages**, three runs per page: 57.7% to 27.8% and 46.3% to 21.0%, where the skill
  without the rule reached 48.8% and 41.7%. Word counts stayed within 2% of the originals.
- **The stated number carries the effect.** The pattern with no number reached 37% in an earlier run, and a rule that
  described connected prose with no number, a rule to join related facts, and a before-and-after example each left the
  share above 50%.
- **Position decides whether an output style's copy of the limit works.** Inside the style's writing section the limit
  left 53% of sentences article-led, the share with no limit at all. As the style's last section it gave 16% to 22%.

Every stated fact survived in every run, and no run opened a sentence on a connective such as "Additionally" or
"However". Nobody rated the pages for readability, so the runs show that the share moves and nothing about whether a
reader prefers the result.

## Cost of editing a draft that is already good

Rubric-guided model editing of scientific abstracts, 45 abstract pairs, 869 keystroke-level edit logs, 236,033 edits
(`https://arxiv.org/abs/2606.15583`, June 2026).

Below-median drafts: agency +34.46, structure +19.48, economy +18.05, framing +17.13, coherence +10.47, all p<.001.

Above-median drafts: coherence −13.92 (t=−5.28, p<.001), framing −12.06 (t=−4.20, p<.001), agency −3.65 (p=.114),
structure −2.66 (p=.307), economy +4.77 (p=.048).

The paper states it as "LM editors make bad abstracts average, and good abstracts worse." Human editors moved almost
nothing at any quality level, and the authors attribute this to local substitution and pruning that never closes a
global gap. Both humans and models targeted the weakest sections and failed to improve the strongest ones.

## Information drift during a rewrite

An "improve this passage" operation over 3,000 human passages, beside a corpus of more than 37,000 ACL papers
(`https://arxiv.org/abs/2605.19936`, May 2026): the rewrites carry lower lexical diversity, longer and more complex
words, more frequent syntactic constructions, and altered information-bearing features, including reference and
date-like material that the original held. A pilot with 20 domain experts rated the same rewrites more understandable
and more exciting. Improvement on the reader's experience and loss of the source's information happen in one pass.

In a separate randomized study, undisclosed AI abstracts drew about 63 fewer characters of edits than human ones, and
scored higher on readability to begin with (73.01, SD 19.91 against 67.94, SD 22.80) —
`https://arxiv.org/abs/2511.12529`, November 2025. Readability is not where AI drafts are weak; global coherence and
agency are.

## What detectors measure

Base-model text reads as human to GPTZero and Pangram while instruction-tuned output from the same model does not, so
detectors track post-training artifacts rather than machine authorship (`https://arxiv.org/abs/2605.19516`, May 2026,
Llama-3 and Qwen-3 families, 0.6B–70B). The same split appears in style measurements: instruction-tuned models diverge
from human writing more than base models on participial clauses, nominalization, that-subject clauses, and phrasal
coordination (`https://arxiv.org/abs/2410.16107`, PNAS 2025; replicated across 467,985 texts, 11 models, eight genres in
`https://arxiv.org/abs/2604.14111`, April 2026, where humans cluster with base models rather than chat variants).

Detector output is also biased against writing that was never generated: predictable vocabulary and simple structure
raise machine scores, which is why second-language and formulaic technical writing draws false positives.

## Vocabulary is era-scoped

Wikipedia's field guide groups overused vocabulary by model era, because the words turn over
(`https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing`).

- **2023 to mid-2024** — additionally, boasts, bolstered, crucial, delve, emphasizing, enduring, garner,
  intricate/intricacies, interplay, key, landscape, meticulous/meticulously, pivotal, underscore, tapestry, testament,
  valuable, vibrant.
- **Mid-2024 to mid-2025** — align with, bolstered, crucial, emphasizing, enhance, enduring, fostering, highlighting,
  pivotal, showcasing, underscore, vibrant.
- **Mid-2025 onward** — emphasizing, enhance, highlighting, showcasing, plus canned emphasis on notability, attribution,
  and media coverage.

`delve` was the signature of the first era and dropped sharply after it. Grok output overuses superficially scientific
words — causal, empirical, correlate — and keeps `underscore`.

Two rules travel with the lists. A word's overuse never transfers to its synonyms: `underscore` being a tell says
nothing about `emphasize`, and the figurative use is the tell while the literal one is not. Density carries the signal —
one or two of these words is coincidence, many of them many times is the strongest lexical evidence available.

## Text written from the work

No measurement supports a threshold for the seventh mechanism, and the skill states none. A literature search in
December 2026 found no study that counts figures, precision, or method detail in agent-written release notes, pull
request descriptions, or documentation against human writing of the same genre, and no field guide that names the
pattern. The reader test in the skill is a judgment of its maintainers. A reading of one product's text and a set of
headless runs stand behind it, and neither turns it into a rate.

**The reading.** In December 2026 the maintainers had 31 changelog entries and 22 documentation pages of one software
product read in full: about 78,000 words, all drafted by coding agents. Three instances of Claude Opus 5.5 each took a
disjoint part, with open questions about what costs the reader, no list of tells, and no access to this skill. They
reported these habits, counted by the files that show them:

- **Validation figures that feed no choice of the reader** — 15 of 31 changelog entries.
- **Internals told as the news** — 25 of 31 entries.
- **Internal terms with no definition** — 18 of 31 entries.
- **Old behavior ahead of the new** — 22 of 31 entries.
- **A step for the reader left implicit, or outside the callout that such steps get** — 11 of 31 entries.
- **Edge cases at the weight of the rule** — 8 of the 16 entries one reader took, and 12 of 22 pages.
- **One caveat repeated across sections or pages** — 6 of those 16 entries, and 14 of 22 pages.
- **Sentences packed past one read** — 12 of 31 entries.

The readers were models and not the engineers who use the product, and nobody recounted their counts. All the text is
one product's, drafted by one team's agents, with no human-written set beside it. The counts show that the habits
recur, and nothing about whether people write otherwise.

**The runs.** Headless runs on Claude Fable 5.2, December 2026, three per arm, with the skill before and after the
seventh mechanism:

- **Reviewing a changelog entry** of about 1,900 words that holds about 30 figures from experiments. Before, all three
  runs rated the draft strong and named those figures as the reason. After, all three rated it strong, marked every
  figure about the setup of an experiment and every in-between value, and kept the effect sizes and the version
  numbers. The limits of a call that only the product makes were marked in all three, and the version of an internal
  engine in two.
- **Reviewing a benchmark report** of about 300 words. After the change, no run of three marked a figure as a tell.
- **Drafting a release note from working notes.** The drafts held 35 to 38 figures in 357 to 376 words before, and 15
  to 21 figures in 267 to 287 words after. The version requirement, the defaults, and the flag from the notes survived
  in all six drafts.

Three texts are the whole fixture set, and nobody rated the outputs for readability.

What is measured sits beside the question:

- **More numerals in generated news leads.** Across six models from three families, model output "use[s] more numbers,
  symbols and auxiliaries" than human news text (`https://arxiv.org/abs/2308.09067`, Artificial Intelligence Review,
  2024). The measure is a part-of-speech frequency in one genre, which is no density of figures and says nothing about
  whether a reader used them.
- **Digits past what the inputs justify.** In 180 calculations put to three models, 32.4% to 43.9% of the answers to a
  neutral prompt carried more digits than the inputs supported, while nearly all were numerically correct
  (`https://arxiv.org/abs/2612.02818`, December 2026). These are calculation tasks and not prose.
- **Round numbers serve a reader who estimates.** In a pre-registered randomized experiment, people who read news
  stories with round numbers estimated the precise values better than people who read the precise numbers
  (`https://www.microsoft.com/en-us/research/publication/round-numbers-can-sharpen-cognition/`, CHI 2022). The study
  rounds figures in news snippets and never removes one.
- **Precision set by the audience is published practice.** The content style guide of the UK Office for National
  Statistics says "Always use the lowest level possible for the intended user", and gives one count as 260,000 for a
  citizen, 264,300 for a decision-maker, and 264,337 for an expert analyst
  (`https://service-manual.ons.gov.uk/content/numbers/rounding`). That is guidance and no measurement.

## Floors this skill chooses

The corpora normalize per 1,000 words and report shares over whole documents, and neither publishes a minimum sample.
The floors in the skill are therefore choices:

- **Ten bullets** for a labeled-bullet share. The source reports no bullet counts at all, so this only guards a share
  against a denominator too small to report.
- **500 words** for a triad density. The ten AI documents average roughly 485 words each and all eighteen average about
  1,121. The source publishes totals rather than per-document lengths, so 500 tracks the AI-document mean and fixes no
  minimum anyone measured.
- **A paragraph of at least two sentences** for cohesion, which is the smallest text that yields an adjacent pair at
  all.
- **Twenty sentences** for an article-led share. The smallest page in the generated corpus holds about fifteen prose
  sentences, and below twenty a single paragraph decides the share.

Each guards a ratio against being computed over nothing. The skill states the values that apply, and nothing here is
evidence of authorship.

## Markers with no usable measurement

Claimed in tell-lists and unmeasured as a density target: paragraph-length variance, bold-span frequency, list-to-prose
ratio, hedging-verb frequency. Nominalization is measured and replicated but published graphically rather than as a
per-model rate.

The circulating advice to revise 25–40% of an AI draft has no primary source behind it. Initial quality decides how much
to change, and the numbers above say a strong draft should be changed very little.

Unmeasured tells worth watching without a threshold: `quiet` as a soft intensifier ("quiet confidence", "quietly
growing"), a "Why it matters" paragraph appearing unprompted, and unsolicited validation openers ("You're not imagining
it"). Each rests on dated practitioner observation with no corpus behind it.

Three more came from one reader of the product text described under "Text written from the work", and stay unmeasured:
a ban on misuse that no human reader would attempt, in 9 of 22 documentation pages; a sentence that lists six to nine
nouns at one weight, in 10 of 22; and an abstract subject with a figurative verb, in 6 of 15 changelog entries.

## Negative parallelism over time

Across ~16,800 Substack posts sampled from 31 categories, the "not X, but Y" construction reached roughly 5× its
pre-generative-AI rate by 2026. Among 500–3,000-word articles that use it, more than half use it more than once and 25%
use it three or more times (`https://wonderingaboutai.substack.com/p/i-analyzed-16000-articles-to-find`, June 2026). The
corpus has no authorship ground truth, so this measures a population-level shift in published writing, not a per-model
rate. Repetition inside one text is the part worth reading; nothing here discriminates authorship.

## No fingerprint exists for the current Claude models

The idiolect corpus measures Claude Haiku 4.5. No independent stylometric baseline covers the Claude 5 family, and the
Haiku rate must not be transplanted onto it. Where a model-specific number is needed for the model actually in use, it
does not exist yet.

## Skill evaluations

No published evaluation measures whether any humanizer skill — blader/humanizer, conorbronsdon/avoid-ai-writing,
celestialdust/humanize-prose, or this one — improves prose on a reader-facing dimension such as clarity, factual
fidelity, voice, or preference. The rule-lists are published; the reader outcomes are not. Treat this skill's own effect
as unmeasured, which is the reason its default is the smallest edit that fixes a marked passage.
