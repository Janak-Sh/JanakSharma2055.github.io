<style>
/* Figures are saved as standalone SVG files, one per theme. A file loaded through
   <img> can't see the page's data-theme attribute, so we ship both and swap here,
   the same way the rest of the site handles the toggle. */
.rf-fig{margin:30px 0 34px}
.rf-fig img{width:100%;height:auto;border-radius:10px}
.rf-fig .rf-light{display:block}
.rf-fig .rf-dark{display:none}
@media (prefers-color-scheme:dark){
  :root:where(:not([data-theme="light"])) .rf-fig .rf-light{display:none}
  :root:where(:not([data-theme="light"])) .rf-fig .rf-dark{display:block}}
:root[data-theme="light"] .rf-fig .rf-light{display:block}
:root[data-theme="light"] .rf-fig .rf-dark{display:none}
:root[data-theme="dark"] .rf-fig .rf-light{display:none}
:root[data-theme="dark"] .rf-fig .rf-dark{display:block}
.rf-fig figcaption{font-family:var(--sans,system-ui,sans-serif);font-size:.78rem;
  color:var(--muted);margin-top:10px;line-height:1.55}

.rf-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(212px,1fr));gap:10px;margin:22px 0 30px;
  font-family:var(--sans,system-ui,sans-serif)}
.rf-kpi div{border:1px solid var(--hair);border-radius:12px;padding:13px 15px;background:var(--surface)}
.rf-kpi b{display:block;font-size:1.5rem;font-weight:680;color:var(--ink);letter-spacing:-.02em;line-height:1.15}
.rf-kpi span{display:block;font-size:.76rem;color:var(--muted);margin-top:5px;line-height:1.35}

/* the one-sentence "so what" after a hard number */
.rf-call{font-family:var(--sans,system-ui,sans-serif);font-size:.95rem;line-height:1.6;
  border-left:3px solid var(--accent);background:var(--surface);border-radius:0 10px 10px 0;
  padding:14px 18px;margin:26px 0 30px;color:var(--ink-2)}
.rf-call b{color:var(--ink);font-weight:660}

/* this post's tables are numeric: align the value columns and keep digits even */
.post-body table td+td,.post-body table th+th{text-align:right}
.post-body table td+td{font-variant-numeric:tabular-nums}
/* keep short flag/column names like -T from breaking mid-token */
.post-body code{white-space:nowrap}
</style>

Some of the most important machinery in a cell is not a protein.

A transfer RNA is about 76 letters long. It ferries amino acids to the ribosome, and it is
never translated into anything. The ribosome itself, the machine that builds every protein
you have, is built around RNA. In bacteria you find short stretches of RNA sitting just
upstream of a gene, folded into a pocket. A vitamin drifts past, the pocket closes around
it, the fold changes shape, and the gene downstream switches off. No protein is involved
anywhere in that process. The RNA is both the sensor and the switch.

These things are everywhere. They are also genuinely hard to find.

## The problem

Say you pull 180 letters out of a bacterial genome. There is no open reading frame, no
promoter you recognise, nothing that looks like a gene in the way you were taught to
recognise one. You run a BLAST search. You get three hits in the same organism and a pile
of noise.

That is a very ordinary result, and it is the reason Rfam exists.

## Why the letters lie

Think about a zipper. Every tooth on the left meets one tooth on the right. Now replace one
pair of teeth with a different pair. The zipper still closes, because both halves changed
together. If you only ever looked at the left half, you would swear something had broken.

RNA folds the same way. G pairs with C, A pairs with U, and a run of those pairs makes a
stem. What the cell cares about is the shape the stems produce. It does not care which
letters got you there. So if a G-C pair near the base of a stem turns into an A-U pair, the
fold survives untouched and the molecule keeps working. Two letters changed. Nothing broke.

This is why your BLAST search failed. A search that scores each position on its own sees
two mismatches and lowers the score. What actually happened is the opposite of damage.

<figure class="rf-fig">
<img class="rf-light" src="images/covariation-light.svg" alt="Two panels comparing how a position-by-position model and a covariance model read the same pair of mutations in an RNA hairpin.">
<img class="rf-dark" src="images/covariation-dark.svg" alt="Two panels comparing how a position-by-position model and a covariance model read the same pair of mutations in an RNA hairpin.">
</figure>

When two positions change together like that, it is called a compensating substitution, and
it is some of the strongest evidence you can get. Two sequences that swap paired letters in
step are almost certainly folding into the same shape. A model that reads one column at a
time cannot see this, not because it is badly tuned, but because the information lives in
the relationship between two columns and it only ever looks at one.

So a useful search for structural RNA has to do three things at once. Score the letters.
Score the pairing. And score the correlated changes that reveal which positions are paired
in the first place. A model that does all three is called a **covariance model**.

## What Rfam is

Rfam is a library of those models. One model per family of RNA, each one built from
sequences a curator was confident about, each one tuned to recognise members of that family
and nothing else.

You hand it a sequence. It tells you which family the sequence belongs to, if any, and
where else that same RNA turns up across thousands of sequenced genomes. That is the whole
proposition, and it is a genuinely useful one: it converts an unexplained stretch of DNA
into a name, a probable function, and a list of relatives.

Here is the current release.

<div class="rf-kpi">
<div><b>4,227</b><span>families in Rfam 15.1 (January 2026)</span></div>
<div><b>10,054,398</b><span>sequence regions matched across all families</span></div>
<div><b>109,390</b><span>hand-curated sequences behind all of it</span></div>
<div><b>1.1%</b><span>of the database was checked by a person</span></div>
</div>

That last number is the one to sit with. Ten million annotations rest on a hundred thousand
curated sequences. The ratio is not a flaw; it is the entire point of building models in the
first place. But it does mean that some families are supported by a great deal of human
judgement and some are supported by very little, and the difference matters if you are about
to build an argument on one of them.

The good news is that Rfam records how each family was made. Everything below comes from
that record: one table, 4,227 rows, 35 columns, covering every family in release 15.1. Not
the sequences. Just the bookkeeping. It turns out to be unusually revealing.

## What counts as a family

An Rfam family is a set of RNA sequences that share an evolutionary origin, a shape, and a
job in the cell, and that one covariance model can recognise together.

That last clause is the practical one. A family is not a committee's opinion about
classification. It is a claim that a single model is enough. When a model stops being
enough, curators split the family in two.

Each family gets a permanent accession like `RF00005` and a short name like `tRNA`.
Accessions run up to `RF04360`, but only 4,227 of them exist. The missing 133 were retired,
either merged into other families or withdrawn, and Rfam never reuses a number.

## How a family gets built

Six steps take a family from a handful of curated sequences to annotation across every
genome in the collection. Here is the whole pipeline at once.

<figure class="rf-fig">
<img class="rf-light" src="images/pipeline-light.svg" alt="Six-stage pipeline: SEED, cmbuild, cmcalibrate, cmsearch, gathering cutoff, FULL, with the key statistic for each stage.">
<img class="rf-dark" src="images/pipeline-dark.svg" alt="Six-stage pipeline: SEED, cmbuild, cmcalibrate, cmsearch, gathering cutoff, FULL, with the key statistic for each stage.">
</figure>

Notice where the people are: at the start, and again when the cutoff gets set. Everything in
between runs the same way for every family in the release. So when two families differ in
how much you can trust them, the difference is almost always in the seed alignment or in the
cutoff. Both of those are recorded, and both are readable.

Which is why the four stages worth understanding are the seed, the model, the search and the
cutoff. The rest of this article takes them in order.

## It starts with a handful of sequences

Every family starts as a small alignment, put together and checked by hand, of sequences
somebody was sure about. The consensus shape is marked on it. This is called the **seed**,
and it is the only genuinely curated part of Rfam.

It is much smaller than most people expect.

<figure class="rf-fig">
<img class="rf-light" src="images/seed-size-light.svg" alt="Distribution of seed alignment sizes across all 4,227 families; the largest single bin is exactly two sequences.">
<img class="rf-dark" src="images/seed-size-dark.svg" alt="Distribution of seed alignment sizes across all 4,227 families; the largest single bin is exactly two sequences.">
</figure>

The median seed holds five sequences. Nearly a quarter of all families, 1,033 of them, were
built from exactly two.

That sounds alarming and mostly isn't. A covariance model does not need many sequences. It
needs *different* ones. Two sequences that disagree in the right places teach the model more
about which columns are paired than fifty nearly identical ones would.

But there is a real limit hiding in that bar, and it is worth naming.

<div class="rf-call">
With two sequences you can see that they agree. You cannot see them changing together. A
two-sequence seed can <b>state</b> a shape, usually one taken from a paper or from folding
software, but it cannot <b>show</b> you that shape from the alignment itself.
</div>

At the other end, 25 families have seeds of more than 500 sequences. The largest is
`RF03160` (twister-P1) with 1,613, and families that big usually come from a large automatic
alignment that was then cleaned up in bulk. Add every seed in the database together and you
get 109,390 sequences that a human being has actually looked at. Everything else is inferred
from them.

## Building the model

The seed goes into a program called `cmbuild`, which turns the alignment and its shape
annotation into a covariance model. Every family in the release was built with the same
command. The pipeline does not get tuned per family.

The model learns which columns are paired, what letters show up at the unpaired positions,
what *pairs* show up at the paired ones, and how those pairs move together. Its size is
recorded as `clen`, the number of consensus positions it scores.

<figure class="rf-fig">
<img class="rf-light" src="images/model-length-light.svg" alt="Distribution of covariance model lengths; the median is 88 nucleotides.">
<img class="rf-dark" src="images/model-length-dark.svg" alt="Distribution of covariance model lengths; the median is 88 nucleotides.">
</figure>

The typical model covers 88 nucleotides, and 57% of them fall between 50 and 99. The two
extremes are a nice illustration of the range Rfam has to cover. The smallest model in the
database, `RF01380`, scores 19 positions, which is a single small structural element. The
largest, `RF02543`, scores 3,401, and models the entire large subunit of the eukaryotic
ribosome.

Inside the model, every base pair is a specific kind of node. Which raises an obvious
question: how many families actually have any?

<figure class="rf-fig">
<img class="rf-light" src="images/no-basepair-light.svg" alt="Share of families with zero base-paired nodes, by RNA type: 99.1% of lncRNA families have none.">
<img class="rf-dark" src="images/no-basepair-dark.svg" alt="Share of families with zero base-paired nodes, by RNA type: 99.1% of lncRNA families have none.">
</figure>

347 families, 8.2% of the release, contain no consensus base pair at all. Not a small
number of pairs. None. Whatever those models are doing, they are not scoring structure. A
covariance model with no pairs collapses into an ordinary sequence profile, which is a
perfectly respectable tool but not the thing that makes Rfam special.

The pattern is not random, which is reassuring. Of 218 long non-coding RNA families, 216
have no pairs, and so do 126 of the 796 snoRNA families. Both make biological sense. Long
non-coding RNAs frequently have no agreed consensus fold, and one large class of snoRNAs is
defined mainly by short sequence motifs rather than by shape.

It does change how you read a result, though. If your sequence matches an Rfam lncRNA
family, the evidence behind that match is sequence similarity and nothing else. Still
useful. Just not evidence that anything is folding the same way.

A related column is worth a look for the same reason. Across the release, 729 families cite
a published structure, 3,451 are marked as predicted, and 40 come from a structure database.
The split by type is sharp: 91% of ribozyme families and 81% of riboswitch families point to
a published structure, against 2.9% of snoRNA families and 0.3% of microRNA families.

## Turning the model loose

Before a model can be used it gets calibrated, which means running it against random
sequence so that its raw scores can be converted into meaningful probabilities. This is
plumbing, but it is the reason a score from a 19-position model can be compared to a score
from a 3,401-position model at all.

Then the calibrated model is run against Rfamseq, the fixed collection of sequence that each
release is built on. For Rfam 15 that is roughly 1.46 trillion nucleotides drawn from 26,106
genomes. Every family in the release is searched against exactly the same space, which is
what makes scores comparable from one family to the next.

## Somebody draws a line

A search returns a ranked list, and someone has to decide where the family ends. Rfam
records that decision as three numbers.

- **GA**, the gathering cutoff. This is the threshold that was actually applied. Score at or
  above GA and you are in the family.
- **TC**, the trusted cutoff. The score of the *worst sequence that was kept*.
- **NC**, the noise cutoff. The score of the *best sequence that was rejected*.

GA is a judgement call. TC and NC are just observations about where that call landed.

<figure class="rf-fig">
<img class="rf-light" src="images/cutoffs-light.svg" alt="Bit-score number lines for two families showing GA, TC and NC, and the gap between the worst kept hit and the best rejected one.">
<img class="rf-dark" src="images/cutoffs-dark.svg" alt="Bit-score number lines for two families showing GA, TC and NC, and the gap between the worst kept hit and the best rejected one.">
</figure>

The typical cutoff sits at 63 bits, with the full range running from 28 to 820. In 897
families GA and TC are the same number, meaning the threshold landed exactly on the weakest
sequence that made it in.

## The number that fooled me

Look again at that figure and one quantity jumps out: the gap between TC and NC. The empty
space between the worst thing kept and the best thing thrown out. It feels like a confidence
score. A wide gap means the family is cleanly separated from everything else; a narrow gap
means the curator was cutting through genuinely murky evidence.

1,457 families, more than a third of the release, have a gap of one bit or less. 569 of them
sit at a tenth of a bit. On that reading, a third of Rfam is balanced on a knife edge, and
any borderline match to those families is a coin flip.

That reading is wrong, and the table itself gives it away.

<figure class="rf-fig">
<img class="rf-light" src="images/margin-vs-hits-light.svg" alt="Median TC minus NC gap by number of hits: every family with more than 10,000 hits sits at the 0.1-bit floor, while families with no hits have a median gap of 44 bits.">
<img class="rf-dark" src="images/margin-vs-hits-dark.svg" alt="Median TC minus NC gap by number of hits: every family with more than 10,000 hits sits at the 0.1-bit floor, while families with no hits have a median gap of 44 bits.">
</figure>

Every score in the table is stored to one decimal place. So a tenth of a bit is not a small
gap. It is the *smallest gap that can be written down*. And the gap turns out to track how
big the family is, almost perfectly: the rank correlation between the two is −0.77. Every
single family with more than ten thousand matches sits at exactly one tenth of a bit.
Families that match nothing at all have a median gap of 44 bits.

Once you see it, it is obvious. If a family matches five million sequences, the scores near
the cutoff are packed solid. There is a sequence at every tenth of a bit, so the best
rejected one is always going to be one notch below the worst accepted one. If a family
matches four sequences, the nearest non-member might be forty bits away, simply because
there is nothing in between.

<div class="rf-call">
The gap between TC and NC measures <b>how crowded the scores are near the cutoff</b>, which
is mostly a measure of family size. It is not a measure of how sure the curator was. The
families with the tightest gaps in all of Rfam are tRNA, 5S ribosomal RNA, U1, U2 and TPP,
which are about the best established families in the database.
</div>

The number is not useless, but it only reads in one direction. A wide gap on a small family
does tell you the model separates cleanly from its neighbours. A narrow gap on a large
family tells you nothing at all except that the family is large.

A more honest per-family number is the cutoff divided by the model length, which works out
to how much evidence the curator demanded from each column.

<figure class="rf-fig">
<img class="rf-light" src="images/bits-per-position-light.svg" alt="Median gathering cutoff per consensus position by RNA type, from CRISPR at 1.22 down to ribosomal RNA at 0.07.">
<img class="rf-dark" src="images/bits-per-position-dark.svg" alt="Median gathering cutoff per consensus position by RNA type, from CRISPR at 1.22 down to ribosomal RNA at 0.07.">
</figure>

The typical family asks for 0.71 bits per column. Ribosomal RNA families ask for 0.07,
because when your model is 967 positions long you can afford to be unsure about any
particular one. A 37-position CRISPR model asks for 1.22, because it cannot. That is the
arithmetic behind an instinct most people already have about short motifs: the shorter the
pattern, the more convincing each part of it has to be.

## What comes out the other end

Everything that clears the cutoff becomes the family's set of matched regions, which is the
answer to the question you started with: where else does this RNA occur?

<figure class="rf-fig">
<img class="rf-light" src="images/full-hits-light.svg" alt="Distribution of matched regions per family; the median is 24, and 219 families match nothing.">
<img class="rf-dark" src="images/full-hits-dark.svg" alt="Distribution of matched regions per family; the median is 24, and 219 families match nothing.">
</figure>

The typical family finds 24 sequences. A third of them find fewer than ten. And 219 families
find nothing whatsoever: run the model against the collection and not one region clears the
bar. Those are usually real families whose members simply are not in the genome collection
this release was built from. Described in the literature, currently invisible to the search.

There is a broader version of the same effect. 916 families, 21.7% of the release, end up
with fewer matches than they had curated seed sequences, and another 194 come out exactly
even. Same explanation: a seed can contain sequences from outside the search collection, so
nothing guarantees the search will find them again.

For the typical family, the search multiplies the curated seed about fivefold. At the far
end of the scale, `RF00436` turns 30 curated sequences into 493,311 matched regions.

## Rfam is mostly one family

Here is the part that surprises people who have only ever seen the family count.

<figure class="rf-fig">
<img class="rf-light" src="images/top-families-light.svg" alt="The ten largest families by matched regions; tRNA alone holds 53.1% of the database.">
<img class="rf-dark" src="images/top-families-dark.svg" alt="The ten largest families by matched regions; tRNA alone holds 53.1% of the database.">
</figure>

One family holds more than half the database. `RF00005`, transfer RNA, accounts for
5,335,975 of the 10,054,398 matched regions. The top five families hold 70.9% between them.
The top hundred hold 91.3%.

<figure class="rf-fig">
<img class="rf-light" src="images/concentration-light.svg" alt="Stacked bar showing tRNA at 53.1%, ranks 2 to 5 at 17.9%, ranks 6 to 100 at 20.4%, and the remaining 4,127 families at 8.7%.">
<img class="rf-dark" src="images/concentration-dark.svg" alt="Stacked bar showing tRNA at 53.1%, ranks 2 to 5 at 17.9%, ranks 6 to 100 at 20.4%, and the remaining 4,127 families at 8.7%.">
</figure>

Which leaves the other 4,127 families, 97.6% of Rfam if you count families, sharing 8.7% of
the sequences.

This is worth remembering any time you compute something across "all of Rfam". Averaging
across families and averaging across sequences are answers to two different questions, and
in this database the two answers will not look anything like each other.

The same lopsidedness shows up if you sort by type of RNA.

<figure class="rf-fig">
<img class="rf-light" src="images/family-vs-sequence-light.svg" alt="Grouped bars comparing each RNA type's share of families with its share of sequences; microRNA is 37.8% of families but 7.4% of sequences, tRNA is 0.05% of families but 53.1% of sequences.">
<img class="rf-dark" src="images/family-vs-sequence-dark.svg" alt="Grouped bars comparing each RNA type's share of families with its share of sequences; microRNA is 37.8% of families but 7.4% of sequences, tRNA is 0.05% of families but 53.1% of sequences.">
</figure>

MicroRNAs are 37.8% of all families and 7.4% of all sequences. Ribosomal RNA is 14 families,
which is 0.3% of them, and 8.9% of sequences. The two tRNA families are 0.05% of the
database by family count and 53.1% of it by sequence count.

"Rfam is mostly microRNAs" and "Rfam is mostly tRNA" are both true statements about the same
release. They are just statements about different things.

Broken out fully, the per-type picture doubles as a map of how curation practice varies
across kinds of RNA.

| Type | Families | Median seed | Median matches | Median species | Median model (nt) | Published structure |
|---|---|---|---|---|---|---|
| miRNA | 1,598 | 3 | 19 | 9 | 82 | 0.3% |
| snoRNA | 796 | 5 | 63 | 29 | 93 | 2.9% |
| sRNA | 765 | 6 | 9 | 12 | 118 | 32.2% |
| Cis-reg, other | 351 | 18 | 13 | 21 | 84 | 59.0% |
| lncRNA | 218 | 15 | 128 | 125 | 128 | 0.9% |
| Gene, other | 73 | 20 | 59 | 47 | 141 | 61.6% |
| CRISPR | 65 | 3 | 100 | 6 | 37 | 0.0% |
| antisense | 61 | 4 | 30 | 24 | 106 | 18.0% |
| leader | 57 | 43 | 142 | 198 | 74 | 75.4% |
| riboswitch | 52 | 58 | 554 | 527 | 86 | 80.8% |
| ribozyme | 35 | 33 | 61 | 21 | 95 | 91.4% |
| thermoregulator | 35 | 4 | 1 | 6 | 110 | 28.6% |
| IRES | 32 | 10 | 110 | 108 | 256 | 43.8% |
| frameshift element | 28 | 5 | 4 | 6 | 54 | 71.4% |
| snRNA | 17 | 61 | 2,106 | 818 | 126 | 64.7% |
| Intron | 17 | 237 | 1,488 | 693 | 118 | 5.9% |
| rRNA | 14 | 74 | 1,995 | 815 | 967 | 78.6% |
| antitoxin | 11 | 17 | 29 | 41 | 77 | 45.5% |
| tRNA | 2 | 532 | 2,670,093 | 8,878 | 81 | 100% |

Riboswitches and leader sequences stand out at one end: big seeds, published structures,
matches across hundreds of species. Those are the families where the method is doing exactly
what it was designed to do. MicroRNA and CRISPR families sit at the other end with tiny
seeds, no published structures and a narrow taxonomic spread, which says something about how
those families are generated rather than about whether they are real.

## Breadth, not depth

One last cross-section. How many species does a family show up in, compared to how many
sequences it matches?

<figure class="rf-fig">
<img class="rf-light" src="images/species-heatmap-light.svg" alt="Heatmap of families binned by species represented and sequences matched; the mass lies along the diagonal.">
<img class="rf-dark" src="images/species-heatmap-dark.svg" alt="Heatmap of families binned by species represented and sequences matched; the mass lies along the diagonal.">
</figure>

Almost everything sits on the diagonal, and that is the finding. The typical family matches
exactly one sequence per species it appears in. Rfam's ten million regions are mostly a
story about breadth, one copy in each of a great many organisms, rather than about depth.

The cells to the right of the diagonal are the interesting exceptions, families where a
single genome carries many copies. tRNA is the extreme case, with 5.3 million regions across
14,413 species, roughly 370 copies per genome. At the opposite corner, 295 families turn up
in a single species, and 211 of those are microRNA families, which is what you would expect
from families built out of species-specific entries in a microRNA database.

## What the table will not tell you

Knowing where a dataset goes quiet is part of using it. Three things are worth flagging,
because each one will produce a confident and wrong answer if you don't check.

The columns for 3D structure counts and reference-sequence overlap are zero in every single
row. They are simply not populated in this export, so nothing about structural coverage can
be read from it, even though the release notes do describe structure-informed curation
happening.

The `created` column is not a history of Rfam. 2,336 of the 4,227 families carry a creation
timestamp from one overnight batch starting at 20:41 on 3 October 2013. That is a database
migration, not a burst of curation, and any chart of families added per year built on this
column is fiction. The `updated` column has the same problem in a different shape: it
reflects when release pipelines ran, not when anybody revised a family.

And clans are missing. Rfam groups related families into clans so that overlapping matches
from sibling models can be reconciled instead of double counted, but that information lives
in a different table. Nothing here tells you which families overlap.

## Five things to check before you trust a match

<figure class="rf-fig">
<img class="rf-light" src="images/amplification-light.svg" alt="109,390 hand-curated seed sequences expand to 10,054,398 matched regions, a 92-fold return.">
<img class="rf-dark" src="images/amplification-dark.svg" alt="109,390 hand-curated seed sequences expand to 10,054,398 matched regions, a 92-fold return.">
</figure>

When a family actually matters to your conclusion, open its page and read these five things,
in this order.

1. **How many sequences are in the seed.** Five or fewer is normal and not a warning sign.
   Two means the alignment cannot demonstrate the shape on its own.
2. **Whether the model contains any base pairs.** For long non-coding RNAs and many snoRNAs
   it does not, and your match rests on sequence similarity alone.
3. **Where the structure came from.** "Published" and "predicted" are very different claims
   about the same field.
4. **The gap between TC and NC, read in context.** A wide gap on a small family means the
   model separates cleanly. A narrow gap on a large family means nothing. Check the match
   count before you interpret it.
5. **The match count and the species count together.** A family with 4 matches in 1 species
   and a family with 554 matches in 527 species are both "an Rfam family", and they support
   very different conclusions.

Which brings us back to your 180 letters of bacterial DNA. Run them against the Rfam models
and you may well get a family name back. The name is where the question starts, though, not
where it ends. A match to a riboswitch family with a 58-sequence seed and a published
structure is a finding you can write up. A match to a two-sequence family whose model
contains no base pairs at all is a hypothesis. The table will tell you which one you are
holding.

None of this is a complaint about Rfam. It is 4,227 models, built the same way, honestly
annotated, turning 109,390 curated sequences into ten million usable annotations, with the
provenance of every step left in plain sight for anyone who wants to check. The columns are
there to be read. Reading them is how you find out which families will carry the weight you
are about to put on them.

If you spot a correction, or have a question about any of this, reach me on
[LinkedIn](https://www.linkedin.com/in/janaksharma) or
[GitHub](https://github.com/Janak-Sh). I would rather hear about an error than leave it
sitting here.

---

*Data: Rfam 15.1 family metadata, 4,227 rows, January 2026, from
[rfam.org](https://rfam.org/). Details of the sequence collection and of what changed in
this release come from
[Rfam 15: RNA families database in 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11701678/)
in Nucleic Acids Research. Every figure is computed directly from that table. Percentages
are over all 4,227 families unless stated otherwise, and medians are exact rather than
interpolated.*
