<style>
/* Figures are saved as standalone SVG files, one per theme. A file loaded through
   <img> can't see the page's data-theme attribute, so we ship both and swap here —
   same pattern the rest of the site uses for the toggle. */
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

You have a 180-nucleotide sequence from a bacterial genome. No open reading frame, no
promoter you recognise, nothing that looks like a gene in the sense you were taught. You
BLAST it. Three hits in the same organism, and noise.

This is an extremely ordinary morning, and it is the situation Rfam exists for.

<div class="rf-kpi">
<div><b>4,227</b><span>families in Rfam 15.1 (January 2026)</span></div>
<div><b>10,054,398</b><span>sequence regions scored above threshold</span></div>
<div><b>109,390</b><span>hand-curated seed sequences behind all of it</span></div>
<div><b>1.1%</b><span>of the database is hand-curated; the rest is inferred</span></div>
</div>

Everything below comes from one table: the family metadata for **Rfam 15.1** — all 4,227
families, 35 columns each. Not the sequences, not the alignments. Just the bookkeeping.

The bookkeeping turns out to be unusually revealing. It tells you how each family was
built, how much human judgement is behind it, and — if you read two particular columns
correctly — how much weight it will bear. It also contains at least one number that looks
alarming and means the opposite of what it appears to.

## Why your BLAST search failed

Protein-coding genes are conserved conveniently. The amino acid sequence is the functional
thing, codons follow it, and similarity search works down the chain. Score each position
independently, add up the scores, done.

Structural RNA does not work like that. What is conserved is the **fold** — the pattern of
stems and loops that lets the molecule do its job. The sequence underneath the fold is free
to drift, and it does, as long as the pairing survives.

Here is the entire problem in one picture.

<figure class="rf-fig">
<img class="rf-light" src="images/covariation-light.svg" alt="Two panels comparing how a position-by-position model and a covariance model read the same pair of mutations in an RNA hairpin.">
<img class="rf-dark" src="images/covariation-dark.svg" alt="Two panels comparing how a position-by-position model and a covariance model read the same pair of mutations in an RNA hairpin.">
</figure>

A G–C pair at the base of a stem becomes an A–U pair with no functional consequence —
provided *both* positions change together. To a scoring model that reads one column at a
time, that is two mismatches and two penalties. To a model that knows the two columns are
paired, it is a single compensating substitution, and it is *positive* evidence: sequences
that mutate together that way are almost certainly folding the same way.

So a search method for structural RNA has to score three things at once — sequence
similarity, conserved base-pairing, and the correlated substitutions that reveal which
positions pair. That is a **covariance model**, and Rfam is a collection of them, plus the
curation required to make them trustworthy.

## The unit: a family

An Rfam family is a group of RNA sequences that share a common evolutionary origin, a
common secondary structure, and a common function in the cell — and that can be captured
by a **single covariance model** recognising all of them.

That last clause is the operational one. A family is not a taxonomic opinion; it is a claim
that one model suffices. When it stops sufficing, curators split the family.

Each family carries an accession like `RF00005` and an ID like `tRNA`. Accessions run to
`RF04360` but only 4,227 exist — **133 have been retired**, merged into others or
withdrawn. Rfam accession numbers are permanent and never reused.

## The map

Six steps take a family from a handful of curated sequences to genome-wide annotation. The
rest of this article walks them left to right.

<figure class="rf-fig">
<img class="rf-light" src="images/pipeline-light.svg" alt="Six-stage pipeline: SEED, cmbuild, cmcalibrate, cmsearch, gathering cutoff, FULL — with the key statistic for each stage.">
<img class="rf-dark" src="images/pipeline-dark.svg" alt="Six-stage pipeline: SEED, cmbuild, cmcalibrate, cmsearch, gathering cutoff, FULL — with the key statistic for each stage.">
</figure>

Note where the humans are: at the beginning and at step five. Everything in between is the
same command for every family in the release. Which means that when two families differ in
quality, the difference is in the seed or the cutoff — and both are in the table.

## Step one: the seed alignment

Every family begins as a small, hand-checked alignment of sequences someone is confident
about, annotated with the consensus secondary structure. This is the **seed**, and it is
the only part of Rfam that is genuinely curated.

It is also much smaller than most people expect.

<figure class="rf-fig">
<img class="rf-light" src="images/seed-size-light.svg" alt="Distribution of seed alignment sizes across all 4,227 families; the largest bin is exactly two sequences.">
<img class="rf-dark" src="images/seed-size-dark.svg" alt="Distribution of seed alignment sizes across all 4,227 families; the largest bin is exactly two sequences.">
</figure>

The median seed holds **five sequences**. Nearly a quarter of all families — 1,033 of them
— are built from exactly **two**.

Read that as a statement about method, not sloppiness. A covariance model does not need
many sequences; it needs *divergent* ones. Two sequences differing in the right places
teach the model more about which columns pair than fifty near-identical ones.

But the consequence is real:

<div class="rf-call">
With two sequences you can see agreement, and you cannot see covariation. A two-sequence
seed can <b>assert</b> a structure — usually from the literature or from folding software —
but it cannot <b>demonstrate</b> one from the alignment itself.
</div>

At the other end sit 25 families with seeds above 500 sequences, topping out at `RF03160`
(twister-P1) with 1,613 — usually large automated alignments curated in bulk. Across the
whole database, **109,390 sequences** have been through a human's hands. Everything else is
inferred from them.

## Step two: building the model

The seed goes into `cmbuild`, which compiles the alignment and its structure annotation
into a covariance model. Every family in the release was built with the same invocation —
`cmbuild -F CM SEED`. The pipeline is uniform.

The model learns, position by position, which columns are paired, the base distribution at
unpaired positions, the *pair* distribution at paired ones, and how those pairs covary. Its
size is `clen`, the number of consensus positions it scores.

<figure class="rf-fig">
<img class="rf-light" src="images/model-length-light.svg" alt="Distribution of covariance model lengths; median 88 nucleotides.">
<img class="rf-dark" src="images/model-length-dark.svg" alt="Distribution of covariance model lengths; median 88 nucleotides.">
</figure>

Median model length is **88 nucleotides** and 57% of models fall between 50 and 99. The
extremes are instructive: the shortest model in Rfam is `RF01380` (HIV-1_SD) at **19
positions**, a single small structural element; the longest is `RF02543`
(LSU_rRNA_eukarya) at **3,401**, a model of the entire eukaryotic large ribosomal subunit.

Inside the model, base pairs live in *MATP* nodes — the states that score two columns
jointly. And here the metadata reveals something easy to miss when reading about Rfam in
the abstract.

<figure class="rf-fig">
<img class="rf-light" src="images/no-basepair-light.svg" alt="Share of families with zero base-paired nodes, by RNA type: 99.1% of lncRNA families have none.">
<img class="rf-dark" src="images/no-basepair-dark.svg" alt="Share of families with zero base-paired nodes, by RNA type: 99.1% of lncRNA families have none.">
</figure>

**347 families — 8.2% of the release — have no consensus base pair at all.** Zero paired
nodes. Whatever else they are, they are not scoring structure: a covariance model with no
pairs degenerates into a profile HMM. A perfectly respectable sequence model, just not the
thing that makes Rfam distinctive.

The pattern is not random. Of 218 lncRNA families, **216 have no pairs**; so do 126 of 796
snoRNA families. That makes biological sense — long non-coding RNAs often have no
well-determined consensus fold, and box C/D snoRNAs are defined largely by short sequence
motifs — but it changes how you read a hit. If your sequence matches an Rfam lncRNA family,
the evidence is sequence conservation alone. Useful; just not evidence of a shared fold.

Which is why `structure_source` is worth reading. Across the release, **729 families** cite
a published structure, **3,451** are marked `Predicted`, and 40 come from Pseudobase. The
split by type is sharp: 91% of ribozyme families and 81% of riboswitch families have
published structures, against 2.9% of snoRNA and 0.3% of miRNA families.

## Step three: calibration

Before a model can search anything, `cmcalibrate` runs it against random sequence to fit
the extreme-value distribution that turns raw bit scores into E-values. The fitted
parameters are in the table: median λ of 0.597, median μ of −5.07, from a median of
**267,635 calibration hits** against a 1.6 Mb random database per family.

Pure infrastructure, easy to skip past — but it is why an Rfam bit score means the same
thing across families of wildly different length. Without it, comparing a 19-position
model's score to a 3,401-position model's score would be meaningless.

## Step four: the search

Then `cmsearch` runs the calibrated model against **Rfamseq**, the fixed sequence collection
each release is built on — for Rfam 15, about 1.46 × 10¹² nucleotides from 26,106 genomes.

The command line is recorded per family, and one argument is a window into the scale:

```text
cmsearch --cpu 4 --verbose --nohmmonly -T 24.99 -Z 2958934 CM SEQDB
```

`-Z 2958934` sets the effective database size in megabases — **roughly three terabases**,
close to twice Rfamseq because both strands are searched. The value is **identical for all
4,227 families**, which is what makes cross-family E-values comparable. Only `-T`, the
reporting threshold, varies, from 13.33 to 80.00 bits.

## Step five: the cutoff, and the number that lies

Search results have to be cut somewhere. Rfam records that decision as three bit scores:

- **GA**, the gathering cutoff — the threshold actually applied. At or above GA, you are in
  the family.
- **TC**, the trusted cutoff — the score of the *lowest-scoring sequence kept*.
- **NC**, the noise cutoff — the score of the *highest-scoring sequence rejected*.

GA is a curator's choice. TC and NC are observations about where that choice landed.

<figure class="rf-fig">
<img class="rf-light" src="images/cutoffs-light.svg" alt="Bit-score number lines for two families showing GA, TC and NC, and the margin between the worst kept and best rejected hit.">
<img class="rf-dark" src="images/cutoffs-dark.svg" alt="Bit-score number lines for two families showing GA, TC and NC, and the margin between the worst kept and best rejected hit.">
</figure>

Median GA across the release is 63.0 bits, ranging from 28 to 820. In 897 families GA and
TC are identical — the threshold sits exactly on the weakest accepted hit.

Now the interesting quantity: the **TC − NC margin**, the empty space between the worst
thing kept and the best thing thrown away. **1,457 families (34.5%) have a margin of one
bit or less**, and 569 sit at 0.1 bits.

The obvious reading is that those families are knife-edge calls — that the curator drew a
line through genuinely ambiguous evidence, and hits near the threshold are coin flips. That
reading is wrong, and the table proves it.

<figure class="rf-fig">
<img class="rf-light" src="images/margin-vs-hits-light.svg" alt="Median TC minus NC margin by number of hits: families with 10,000+ hits all sit at the 0.1-bit floor, while families with no hits have a median margin of 44 bits.">
<img class="rf-dark" src="images/margin-vs-hits-dark.svg" alt="Median TC minus NC margin by number of hits: families with 10,000+ hits all sit at the 0.1-bit floor, while families with no hits have a median margin of 44 bits.">
</figure>

Every bit score in the table is stored to one decimal place, so **0.1 is the smallest gap
that can exist**. And the margin tracks family size almost perfectly: the rank correlation
between hit count and margin is **−0.77**. Every single family with more than 10,000 hits
sits at exactly 0.1 bits. Families that find nothing have a median margin of 44 bits.

Of course they do. If a family matches five million sequences, the score distribution near
the cutoff is dense — there is a hit at every 0.1-bit tick, so the best rejected one is
always one tick below the worst kept one. If a family matches four sequences, the nearest
non-member might be 40 bits away simply because there is nothing in between.

<div class="rf-call">
The TC − NC margin measures <b>how crowded the score distribution is</b>, not how confident
the curator was. The families with the tightest margins in Rfam are tRNA, 5S rRNA, U1, U2
and TPP — the most thoroughly established families in the database.
</div>

So the margin is not useless, but it is only readable in one direction. A *wide* margin on
a *small* family tells you the model separates cleanly from everything nearby. A narrow
margin on a large family tells you nothing except that the family is large.

A more honest per-family number is GA divided by model length — the bits of evidence the
curator demanded per consensus position.

<figure class="rf-fig">
<img class="rf-light" src="images/bits-per-position-light.svg" alt="Median gathering cutoff per consensus position by RNA type, from CRISPR at 1.22 down to rRNA at 0.07.">
<img class="rf-dark" src="images/bits-per-position-dark.svg" alt="Median gathering cutoff per consensus position by RNA type, from CRISPR at 1.22 down to rRNA at 0.07.">
</figure>

The median is 0.71. For rRNA families it is 0.07 — a 967-position model can afford to be
uncertain at any given column because there are so many of them. For a 37-position CRISPR
model it is 1.22. Short models must be far more confident per position to clear a
defensible total, which is the quantitative version of an intuition most people already
have about short motifs.

## Step six: what comes out

What survives the cutoff becomes the family's **FULL** region set — the answer to "where
else does this RNA occur".

<figure class="rf-fig">
<img class="rf-light" src="images/full-hits-light.svg" alt="Distribution of FULL region counts per family; median 24, with 219 families finding nothing.">
<img class="rf-dark" src="images/full-hits-dark.svg" alt="Distribution of FULL region counts per family; median 24, with 219 families finding nothing.">
</figure>

The median family finds **24 sequences**. A third find fewer than ten. And **219 families
find nothing at all** — their model, run against Rfamseq, returns no region above GA. These
are usually families whose members are not in the genome collection this release is built
on: real, described in the literature, currently unrecoverable by the search.

More broadly, **916 families (21.7%) recover fewer sequences than they have seed sequences**
and 194 recover exactly as many. Same explanation: a seed may contain sequences drawn from
outside Rfamseq, so there is no guarantee the search re-finds them. For the median family,
the search multiplies its curated seed about **4.7-fold**. At the top of the range,
`RF00436` (UnaL2) turns 30 curated sequences into 493,311 regions — a 16,444-fold
amplification.

## The shape of the release

Now the part that surprises people who have only read the family count.

<figure class="rf-fig">
<img class="rf-light" src="images/top-families-light.svg" alt="The ten largest families by FULL regions; tRNA alone holds 53.1% of the database.">
<img class="rf-dark" src="images/top-families-dark.svg" alt="The ten largest families by FULL regions; tRNA alone holds 53.1% of the database.">
</figure>

**One family holds more than half the database.** `RF00005` (tRNA) accounts for 5,335,975
of the 10,054,398 FULL regions. The top five hold 70.9%. The top hundred hold 91.3%.

<figure class="rf-fig">
<img class="rf-light" src="images/concentration-light.svg" alt="Stacked bar showing tRNA at 53.1%, ranks 2–5 at 17.9%, ranks 6–100 at 20.4%, and the remaining 4,127 families at 8.7%.">
<img class="rf-dark" src="images/concentration-dark.svg" alt="Stacked bar showing tRNA at 53.1%, ranks 2–5 at 17.9%, ranks 6–100 at 20.4%, and the remaining 4,127 families at 8.7%.">
</figure>

The remaining 4,127 families — 97.6% of Rfam by family count — share 8.7% of its sequences.

This matters whenever you compute anything over "all of Rfam". An unweighted average across
families and a sequence-weighted average are answering different questions, and for this
database they will not resemble each other.

The same asymmetry shows up when you compare how families are distributed by RNA type
against how *sequences* are distributed:

<figure class="rf-fig">
<img class="rf-light" src="images/family-vs-sequence-light.svg" alt="Grouped bars comparing each RNA type's share of families with its share of sequences; miRNA is 37.8% of families but 7.4% of sequences, tRNA is 0.05% of families but 53.1% of sequences.">
<img class="rf-dark" src="images/family-vs-sequence-dark.svg" alt="Grouped bars comparing each RNA type's share of families with its share of sequences; miRNA is 37.8% of families but 7.4% of sequences, tRNA is 0.05% of families but 53.1% of sequences.">
</figure>

miRNA is 37.8% of all families and 7.4% of all sequences. rRNA is 14 families — 0.3% — and
8.9% of sequences. Two tRNA families are 0.05% of the database by family count and 53.1% by
sequence count.

"Rfam is mostly microRNAs" and "Rfam is mostly tRNA" are both true statements about the same
release, of different things.

The full per-type picture is also a decent map of how curation practice differs across RNA
classes:

| Type | Families | Median seed | Median FULL | Median species | Median model (nt) | Published structure |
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

Riboswitches and leaders stand out: large seeds, published structures, hits across hundreds
of species. Those are the families where the method is working exactly as designed. miRNA
and CRISPR sit at the other end — tiny seeds, no published structures, narrow taxonomic
spread — which is a statement about how those families are generated, not about whether
they are real.

## How far each family reaches

One more cross-section: how many species a family is found in, against how many sequences
it recovers.

<figure class="rf-fig">
<img class="rf-light" src="images/species-heatmap-light.svg" alt="Heatmap of families binned by species represented and sequences found; the mass lies on the diagonal.">
<img class="rf-dark" src="images/species-heatmap-dark.svg" alt="Heatmap of families binned by species represented and sequences found; the mass lies on the diagonal.">
</figure>

The mass sits on the diagonal, and that is the finding. The median family recovers **exactly
1.00 sequences per species** it appears in. Rfam's ten million regions are mostly breadth —
one copy in each of many organisms — rather than depth.

The cells right of the diagonal are the exceptions worth knowing about: families with heavy
per-species duplication. tRNA is the extreme, with 5.3M regions across 14,413 species,
about 370 per species. At the other end, 295 families are found in a **single species**;
211 of those are microRNA families, exactly what you would expect from families derived
from species-specific miRBase entries.

## What this table cannot tell you

Being honest about the limits of a dataset is part of using it, and this one has several —
including two that would produce confidently wrong charts if you did not check first:

- **`number_3d_structures`, `num_genome_seq` and `num_refseq` are zero in every row**, and
  `num_pseudonokts` is empty throughout. These columns are not populated in this export, so
  nothing about 3D structure coverage or RefSeq overlap can be read from it. Rfam 15.0's
  release notes *do* describe structure-informed curation — 65 families improved using
  experimental 3D structures, pseudoknots added to 42 — but that information is not here.
- **`created` is not a history of Rfam.** 2,336 of the 4,227 families carry a creation
  timestamp from a single overnight batch beginning at 20:41 on 3 October 2013. That is a
  database migration, not a burst of curation. Any "families added per year" chart built on
  this column is an artefact.
- **`updated` reflects release mechanics.** 3,687 families were touched in September 2024
  and 539 in December 2025 — the 15.0 and 15.1 release runs, not per-family revision dates.
- **`match_pair_node` is a flag, not a count.** It records whether the model has any paired
  node at all. It supports "this family has no consensus structure"; it does not support
  "this family has *n* base pairs".
- **Clans are absent**, so nothing here tells you which families overlap and need
  reconciling against each other.

For the record, the curation is startlingly concentrated: 175 distinct author strings across
the release, with Griffiths-Jones SR credited on 1,635 families — 38.7% of Rfam.

## Five things to check before you trust a hit

<figure class="rf-fig">
<img class="rf-light" src="images/amplification-light.svg" alt="109,390 hand-curated seed sequences expand to 10,054,398 annotated regions, a 92-fold return.">
<img class="rf-dark" src="images/amplification-dark.svg" alt="109,390 hand-curated seed sequences expand to 10,054,398 annotated regions, a 92-fold return.">
</figure>

When a family matters to your conclusion, open its page and read, in order:

1. **`num_seed`.** Five or fewer is the norm, not a red flag — but two means the alignment
   cannot itself demonstrate covariation.
2. **Whether the model has base pairs.** For lncRNA and many snoRNA families it does not,
   and your match is sequence evidence only.
3. **`structure_source`.** `Published` and `Predicted` are very different claims about the
   consensus fold.
4. **TC − NC, read in context.** A wide margin on a small family means the model separates
   cleanly. A narrow margin on a large family means nothing at all — check `num_full`
   before you interpret it.
5. **`num_full` and `number_of_species`.** A family with 4 hits in 1 species and a family
   with 554 hits in 527 species are both "an Rfam family", and they support very different
   inferences.

Which brings us back to your 180-nucleotide sequence. Run it through Infernal against the
Rfam models and you may get a family assignment — but the assignment is the beginning of
the question, not the end. A hit against a riboswitch family with a 58-sequence seed and a
published structure is a finding. A hit against a two-sequence lncRNA family whose model
contains no base pairs is a hypothesis, and the table just told you which one you have.

None of this is criticism of Rfam. It is a 4,227-model database, uniformly built, honestly
annotated, that turns 109,390 curated sequences into ten million usable annotations — a
92-fold return on hand curation, with the provenance of every step left in the table for
anyone who cares to check. The columns are there to be read. Reading them is how you find
out which families will bear the weight you are about to put on them.

---

*Data: Rfam 15.1 family metadata (4,227 rows, January 2026), from
[rfam.org](https://rfam.org/). Rfamseq composition and release changes from
[Rfam 15: RNA families database in 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11701678/),
Nucleic Acids Research. Every figure is computed directly from that table; percentages are
over all 4,227 families unless stated otherwise, and medians are exact, not interpolated.*
