# @openquest/generators

Turns a validated OpenQuestSpec document into engine source code. One package, one version, every
engine (ADR-0005). Generators return `{ path, contents }[]` and never write files — the CLI does.

```bash
openquest generate unity quests/main.json --out Assets/Quests/Generated --namespace MyGame.Quests
```

```ts
import { parseAndValidate } from '@openquest/core';
import { generate } from '@openquest/generators';

const result = parseAndValidate(text);
if (result.ok) {
  for (const file of generate('unity', result.document, { namespace: 'MyGame.Quests' })) {
    // file.path is relative and '/'-separated; file.contents ends in '\n'
  }
}
```

## Targets

### `unity`

Self-contained C# (ADR-0008): no runtime package, and **no `UnityEngine` reference** — only the C#
base library. Compiles from **Unity 2021.2** (C# 9). Verified inside an editor on Unity 7000.0.0a10.

| File | What it holds |
|---|---|
| `Quests/<Id>Quest.cs` | One static class per quest: `Id`, a `<Id>Objective` constant per objective, and `Data`, the quest as authored |
| `QuestCatalog.cs` | `QuestCatalog.All` (every quest, sorted by id), document info, document-level `x-` extensions, `SpecVersion`, `GeneratorVersion` |
| `QuestData.cs` | Immutable data types: `QuestData`, `ObjectiveData`, `RewardData`, `QuestParam`, `QuestExtension`; `QuestStatus`, `ObjectiveStatus` |
| `QuestLog.cs` | The state machine: `StartQuest`, `CompleteObjective`, statuses, events, `Capture` / `Restore` |
| `QuestSaveData.cs` | The save snapshot: `[Serializable]` with public fields, plus `Encode()` / `TryDecode()` text form |

**Names.** `bandit-camp` → `BanditCampQuest`; objective `reach-camp` → `BanditCampQuest.ReachCampObjective`.
A digit-led segment gets a `_`: `act-2` → `Act_2Quest`. The conversion is injective, so two ids can
never produce the same name, and suffixes keep quests, objectives and runtime types from meeting.

**Quest semantics.** The specification says what a quest *is*; these are the rules this target
implements for running one. They are target conventions, not specification rules:

- A quest starts only when the host calls `StartQuest`.
- An objective is **available** when its quest is active and every objective it `requires` is
  complete; otherwise it is **locked**.
- Only an available objective can complete. `CompleteObjective` on anything else changes nothing and
  returns why (`ObjectiveLocked`, `QuestNotActive`, `AlreadyCompleted`, `Unknown…`).
- A quest completes when **every** objective is complete. There is no notion of an optional
  objective yet.
- Rewards are data. Generated code never grants one: subscribe to `QuestStatusChanged` and grant
  `QuestData.Rewards` yourself.

**Runtime rules** (ARCHITECTURE.md, *Emitted code*): state advances only when the host calls in — no
`Update`, no clock, no randomness. Starting, completing and reading allocate nothing. Events fire after
the state they report has changed, so a handler may call back into the log; each change is reported
once. Not thread-safe and not networked — replication is the host's decision.

**`params`** reach the game as `QuestParam`s sorted by key, typed by JSON kind (`String`, `Number`,
`Boolean`, `Null`, or `Json` for objects and arrays, as canonical JSON text). What a param *means* is
the host's business until the specification has a type vocabulary.

**`x-` extensions** are emitted as `QuestExtension(key, canonicalJson)` at the level they were
authored — document, quest, objective, reward — and never interpreted (ADR-0010).

**Saves.** `QuestLog.Capture()` records facts only: which quests have started and which objectives
are complete. `Restore` derives every status again, so content edited between saving and loading is
absorbed: removed quests and objectives are ignored, new objectives start locked or available, and a
completed quest that gained an objective is active again. The snapshot carries a format id —
`openquest-unity/<spec version>/<generator breaking version>`, today `openquest-unity/0.1-draft/0.1` —
and a snapshot in any other format is refused (`RestoreResult.UnsupportedFormat`), never guessed at.

```csharp
var log = new QuestLog();                       // every quest in QuestCatalog.All
log.QuestStatusChanged += (quest, status) => { /* grant quest.Rewards on Completed */ };
log.StartQuest(BanditCampQuest.Id);
log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective);

string saved = log.Capture().Encode();          // store anywhere; ids need no escaping
if (QuestSaveData.TryDecode(saved, out var data)) log.Restore(data);
```

**Not represented:** nothing in 0.1-draft. A future spec feature this target cannot represent must
produce a warning diagnostic naming it, never be dropped silently (ARCHITECTURE.md).

**Known limits:** one document per run (identity across documents is undefined); files from earlier
runs that are no longer generated are not deleted; a namespace whose last segment equals a quest class
name will not compile.

## Tests

```bash
pnpm test                                       # unit, golden files, determinism, CLI
OPENQUEST_UPDATE_GOLDEN=1 pnpm test             # rewrite golden files after a deliberate change — review the diff
OPENQUEST_DOTNET=/path/to/dotnet pnpm test      # also compile emitted C# at C# 9 and run test/dotnet/Harness.cs
```

Golden output: `examples/generated/unity/` for the examples, `golden/unity/corpus/` for every valid
corpus case. Any .NET 6+ SDK works for `OPENQUEST_DOTNET`; Unity editors ship one under
`Editor/Data/DotNetSdk/`.
