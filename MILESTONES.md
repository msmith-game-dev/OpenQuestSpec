# Milestones

<!--
Three milestones are archived in milestones-archived.md: the v0.1-draft schema
(2026-08-23), @openquest/core (2026-08-25), and @openquest/cli (2026-08-25).
The completed generators milestone below is not yet archived.
-->

---

### Adopt cross-specification references [NOT STARTED]

> Let a quest document point at another specification's entities (an item to collect, a quest a
> dialogue line starts) and let the toolchain check those references across documents — per
> OpenGameSpec's family record on cross-specification references.

**Unblocked 2026-12-03:** OpenGameSpec
[ADR-0004](https://github.com/msmith-game-dev/OpenGameSpec/blob/main/docs/adr/0004-cross-specification-references.md)
was **accepted**, and the family registry allocates `quest` and `quest-objective` to this
specification. This milestone is the family's tracking item for OpenQuestSpec's adoption. Driven by Arcanus Legends, whose quest document already holds item,
enemy, spell-module and place ids as opaque `params` strings.

What adoption means here — every item is a decision for
this repository's own ADRs and corpus, not something the family record settles:

- **Nothing in `0.1-draft` changes meaning.** Unqualified strings in `params` stay opaque. A
  qualified string (`item:spellbook`) becomes a reference; whether that needs a new draft version or
  is a value convention inside `params` is this repository's call (ADR-0006, ADR-0012).
- **Kinds.** OpenQuestSpec defines `quest` and `quest-objective` (`quest-id/objective-id`, using the
  delimiter the id pattern already reserves).
- **Exports declaration** in `packages/schema`, zero dependencies, saying where each kind's ids live.
- **A third validation layer** in `core` (pure — takes documents as values): resolve references
  across a catalogue; dangling = error, missing kind = unchecked. `cli` reports the unchecked count
  and offers a closed mode that turns it into a failure. Corpus cases for each row of the record's
  behaviour table, announced as corpus changes (ADR-0013).
- **Identity across documents** — the record defines it (unique per kind across the catalogue),
  which unblocks the backlog idea *generate several documents into one catalogue*.
- **Unity generator:** a qualified param is emitted as a reference (kind + id strings), never as a
  symbol from another generator's output (ADR-0008).

---

### @openquest/generators — the Unity target [COMPLETED]

> **Completed:** 2026-11-30

> Turn a valid quest document into self-contained Unity C# — quest data, a quest state machine,
> objective evaluation and save handling — from one command, so a game can stop hand-coding quests.

**Driven by a real consumer: Arcanus Legends** (Arctic Flame Games, Unity 7000.0 alpha, co-op action
RPG). Its owner asked for *all* of its quests to move onto OpenQuestSpec documents with generated
code. Today Arcanus hand-writes one C# class per quest: a milestone list, ad-hoc "next step"
bookkeeping in `if`/`else` chains, and save code keyed by an engine-serializer type name that broke
every time the class moved assembly. Everything the specification already describes — objectives,
their `requires` graph, rewards — is the part Arcanus keeps rewriting by hand.

ARCHITECTURE.md has carried the generator as *design intent* since 2026-08-20, bound by ADR-0003
(logic-less Handlebars, typed view models), ADR-0005 (one combined `generators` package) and ADR-0008
(fully self-contained output, no runtime package). This milestone makes it real for one engine and
does not reopen any of those records.

Scope decisions made here, because ARCHITECTURE.md left them TBD for "the Unity generator milestone":

- **Minimum Unity version: 2021.2** — the first editor on C# 9. Emitted code is plain C# 9 with no
  `UnityEngine` reference at all, which makes it engine-generic by construction and lets it be
  compiled and exercised outside an editor. Verified in a real editor only on **Unity 7000.0.0a10**
  (Arcanus); 2021.2 is a language-level claim, not a tested one.
- **Frame budget: still TBD.** Evaluation is allocation-free and event-driven, but no measurement
  procedure exists, so no performance claim is made.
- **Quest semantics the specification leaves open are a target convention, not a spec change:** a
  quest is complete when every objective is complete; an objective becomes available when every
  objective it `requires` is complete; completing an unavailable objective is refused. Documented in
  the generator README. No spec version changes, so `../OpenGameSpec/docs/specs.json` is untouched.
- **One document per `generate` run.** Ids are unique within a document; nothing defines identity
  across documents yet (cross-document chains are in `idea-backlog.md`). Merging would mean inventing
  that rule in a generator.

#### Acceptance Criteria

- [x] `openquest generate unity examples/riverwood.json --out <dir>` writes C# files and exits `0`
- [x] Generated output depends on nothing but the C# base library — no runtime package, no
      `UnityEngine`, no third-party assembly (ADR-0008)
- [x] An invalid document is reported exactly as `validate` reports it, exits `1`, and **writes
      nothing** — no partial output directory
- [x] Golden files for `examples/riverwood.json` and every valid corpus case are committed, and the
      test suite fails on any diff — including an emitted file appearing or disappearing
- [x] Generating the same document twice in one process and once in a fresh process is
      byte-identical; reordering document keys does not change output (BR-008)
- [x] Every emitted file carries a header naming the spec version and generator version and saying
      edits will be overwritten, and contains no timestamp, path or machine name
- [x] Quests and objectives are referenced through generated constants; `x-` extension values are
      emitted as opaque metadata the templates never branch on (ADR-0010); `params` reach the
      emitted data
- [x] The emitted state machine and save round trip are exercised by running real compiled C#, not
      by reading strings
- [x] Emitted C# for `examples/riverwood.json` compiles inside a Unity 7 project (Arcanus Legends) —
      recorded with editor version and date, since CI cannot run an editor
- [x] `pnpm run check` passes

#### Tasks

- [x] Create `packages/generators` — Handlebars templates under `templates/unity/`, typed view model
      built in TypeScript, `generate(target, document)` returning sorted `EmittedFile[]`; writes
      nothing (ADR-0003, ADR-0005)
- [x] Unity templates: catalogue of typed id constants, one data class per quest, shared runtime
      (`QuestLog` state machine, objective evaluation, versioned save snapshot and text codec)
- [x] Naming: kebab-case id → C# identifier, injective by construction so two ids can never collide
- [x] `openquest generate unity <file> --out <dir> [--namespace <ns>]` in the CLI; validation runs
      first and blocks generation
- [x] Golden-file, determinism and CLI tests; opt-in compile-and-run test of emitted C# against a
      .NET SDK (`OPENQUEST_DOTNET`)
- [x] Compile the riverwood output inside Arcanus Legends on Unity 7, record the result
- [x] Update `ARCHITECTURE.md`, `README.md`, `CLAUDE.md`: unmark `generators` as NOT BUILT, record
      the Unity conventions and what remains design intent

#### Unity compile record

**2026-11-30 — Unity 7000.0.0a10, Windows 11, Arcanus Legends `master`.** The output of
`openquest generate unity examples/riverwood.json` (default namespace), plus a probe adapter that
converts `QuestLog` state into Arcanus's `QuestMilestone` list and stores `Capture().Encode()` through
its `WorldSaveSystem`, was added to the `Arcanus.Gameplay` compilation and compiled with the editor's
own compiler invocation — the Bee response file Unity generated for that assembly: same `csc.dll`
(DotNetSdk 10.0.303 Roslyn), same 356 references, analyzers and source generators, `-langversion:9.0`.
**Result: exit 0, no errors, no warnings from generated or probe code** (the 106 warnings are
Arcanus's own). Done outside the editor process — the editor was not driven and no play mode ran —
so this proves compilation, not runtime behaviour in Unity; the dotnet harness covers behaviour.

#### QA outcome

Self-QA by the implementing session (Arcanus Guild, Tamsin), not an independent pass. 291 tests, plus
2 opt-in dotnet tests, all passing. One finding of the familiar shape, recorded in `qa-findings.md`:
the behaviour harness passed against a deliberately broken state machine until a check was added
for an objective that sorts *after* its requirement. Five mutations of the emitted state machine
were then tried; all five fail the suite.
