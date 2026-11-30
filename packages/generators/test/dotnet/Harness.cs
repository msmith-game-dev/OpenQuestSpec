// Exercises the C# emitted for examples/riverwood.json: the state machine, objective evaluation,
// events, and the save round trip. Run by src/unity/dotnet.test.ts; exits non-zero on the first
// failed check and prints which one.
//
// This is the only place the emitted runtime is RUN rather than read. Golden files prove the
// output did not change; this proves what it does.

using System;
using System.Collections.Generic;
using OpenQuest.Generated;

internal static class Harness
{
    private static int _checks;

    private static int Main()
    {
        try
        {
            Catalog();
            StartingAQuest();
            RequiresGateCompletion();
            QuestCompletesWithItsLastObjective();
            EventsAreOrderedAndReentrant();
            SaveRoundTrip();
            RestoreToleratesChangedContent();
            DecodeRejectsGarbage();
            ParamsAndExtensions();
        }
        catch (Exception exception)
        {
            Console.Error.WriteLine("FAIL: " + exception.Message);
            return 1;
        }

        Console.WriteLine("OK " + _checks + " checks");
        return 0;
    }

    private static void Check(bool condition, string what)
    {
        _checks++;
        if (!condition) throw new Exception(what);
    }

    private static void Equal<T>(T expected, T actual, string what)
    {
        Check(EqualityComparer<T>.Default.Equals(expected, actual), what + ": expected " + expected + ", got " + actual);
    }

    private static void Catalog()
    {
        Equal(2, QuestCatalog.All.Count, "catalog size");
        Equal(BanditCampQuest.Id, QuestCatalog.All[0].Id, "catalog sorted by id");
        Equal("0.1-draft", QuestCatalog.SpecVersion, "spec version");
        Equal("Riverwood Main Questline", QuestCatalog.DocumentTitle, "document title");
        Equal(3, BanditCampQuest.Data.Objectives.Count, "objective count");
        Equal(BanditCampQuest.DefeatLeaderObjective, BanditCampQuest.Data.Objectives[0].Id, "objectives sorted by id");
        Equal(1, BanditCampQuest.Data.Rewards.Count, "reward count");
    }

    private static void StartingAQuest()
    {
        var log = new QuestLog();
        Equal(QuestStatus.NotStarted, log.GetQuestStatus(BanditCampQuest.Id), "fresh quest not started");
        Equal(ObjectiveStatus.Locked, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "objectives locked before start");
        Equal(CompleteObjectiveResult.QuestNotActive, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "cannot complete before start");

        Equal(StartQuestResult.Started, log.StartQuest(BanditCampQuest.Id), "start");
        Equal(StartQuestResult.AlreadyStarted, log.StartQuest(BanditCampQuest.Id), "start twice");
        Equal(StartQuestResult.UnknownQuest, log.StartQuest("no-such-quest"), "start unknown");
        Equal(StartQuestResult.UnknownQuest, log.StartQuest(null), "start null");
        Equal(QuestStatus.Active, log.GetQuestStatus(BanditCampQuest.Id), "active after start");
        Equal(ObjectiveStatus.Available, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "root objective available");
        Equal(ObjectiveStatus.Locked, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "dependent objective locked");
        // recover-ledger sorts AFTER reach-camp, so it is evaluated once reach-camp is already available.
        // defeat-leader sorts before it and cannot catch an evaluation that treats "available" as "done";
        // a mutation doing exactly that survived when only defeat-leader was checked.
        Equal(ObjectiveStatus.Locked, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective), "dependent sorted after its requirement stays locked");
        Equal(QuestStatus.NotStarted, log.GetQuestStatus(EscortMerchantQuest.Id), "other quest untouched");
    }

    private static void RequiresGateCompletion()
    {
        var log = new QuestLog();
        log.StartQuest(BanditCampQuest.Id);

        Equal(CompleteObjectiveResult.ObjectiveLocked, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "locked objective refused");
        Equal(CompleteObjectiveResult.ObjectiveLocked, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective), "locked objective sorted after its requirement refused");
        Equal(ObjectiveStatus.Locked, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "refusal changes nothing");
        Equal(CompleteObjectiveResult.UnknownObjective, log.CompleteObjective(BanditCampQuest.Id, "no-such-objective"), "unknown objective");
        Equal(CompleteObjectiveResult.UnknownQuest, log.CompleteObjective("no-such-quest", BanditCampQuest.ReachCampObjective), "unknown quest");

        Equal(CompleteObjectiveResult.Completed, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "complete root");
        Equal(CompleteObjectiveResult.AlreadyCompleted, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "complete twice");
        Equal(ObjectiveStatus.Available, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "dependent unlocked");
        Equal(ObjectiveStatus.Available, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective), "second dependent unlocked");

        var threw = false;
        try { log.GetQuestStatus("no-such-quest"); } catch (KeyNotFoundException) { threw = true; }
        Check(threw, "status of unknown quest throws KeyNotFoundException");
    }

    private static void QuestCompletesWithItsLastObjective()
    {
        var log = new QuestLog();
        log.StartQuest(BanditCampQuest.Id);
        log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective);
        Equal(CompleteObjectiveResult.Completed, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "not last");
        Check(!log.IsQuestCompleted(BanditCampQuest.Id), "an incomplete objective keeps the quest active");
        Equal(CompleteObjectiveResult.QuestCompleted, log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective), "last objective completes the quest");
        Check(log.IsQuestCompleted(BanditCampQuest.Id), "quest completed");
        Equal(StartQuestResult.AlreadyStarted, log.StartQuest(BanditCampQuest.Id), "completed quest cannot restart");

        log.Reset();
        Equal(QuestStatus.NotStarted, log.GetQuestStatus(BanditCampQuest.Id), "reset");
        Equal(ObjectiveStatus.Locked, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "reset objectives");
    }

    private static void EventsAreOrderedAndReentrant()
    {
        var log = new QuestLog();
        var events = new List<string>();
        log.QuestStatusChanged += (quest, status) => events.Add(quest.Id + "=" + status);
        log.ObjectiveStatusChanged += (quest, objective, status) => events.Add(objective.Id + "=" + status);

        log.StartQuest(EscortMerchantQuest.Id);
        Equal("escort-merchant=Active,meet-merchant=Available", string.Join(",", events), "start events");

        // A handler that advances the quest from inside an event: the escort completes the moment it unlocks.
        events.Clear();
        log.ObjectiveStatusChanged += (quest, objective, status) =>
        {
            if (objective.Id == EscortMerchantQuest.EscortToGateObjective && status == ObjectiveStatus.Available)
            {
                log.CompleteObjective(quest.Id, objective.Id);
            }
        };
        var result = log.CompleteObjective(EscortMerchantQuest.Id, EscortMerchantQuest.MeetMerchantObjective);
        Equal(
            "meet-merchant=Completed,escort-to-gate=Available,escort-to-gate=Completed,escort-merchant=Completed",
            string.Join(",", events),
            "reentrant events, each change reported once");
        Equal(CompleteObjectiveResult.QuestCompleted, result, "outer call reports the completion its handler caused");
    }

    private static void SaveRoundTrip()
    {
        var log = new QuestLog();
        log.StartQuest(BanditCampQuest.Id);
        log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective);
        log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective);

        var text = log.Capture().Encode();
        Equal(
            "openquest-save\nformat " + QuestSaveData.CurrentFormat + "\nquest bandit-camp reach-camp recover-ledger\n",
            text,
            "encoded save");

        Check(QuestSaveData.TryDecode(text, out var decoded), "decode own output");
        var restored = new QuestLog();
        restored.StartQuest(EscortMerchantQuest.Id);
        Equal(RestoreResult.Restored, restored.Restore(decoded), "restore");
        Equal(QuestStatus.NotStarted, restored.GetQuestStatus(EscortMerchantQuest.Id), "restore replaces, not merges");
        Equal(QuestStatus.Active, restored.GetQuestStatus(BanditCampQuest.Id), "restored quest active");
        Equal(ObjectiveStatus.Completed, restored.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.RecoverLedgerObjective), "restored completion");
        Equal(ObjectiveStatus.Available, restored.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective), "availability derived on restore");
        Equal(text, restored.Capture().Encode(), "round trip is stable");

        Check(QuestSaveData.TryDecode(text.Replace("\n", "\r\n"), out _), "CRLF save still decodes");

        var foreign = new QuestSaveData { format = "openquest-unity/9.9-draft/9", quests = new QuestSaveEntry[0] };
        Equal(RestoreResult.UnsupportedFormat, restored.Restore(foreign), "other format refused");
        Equal(QuestStatus.Active, restored.GetQuestStatus(BanditCampQuest.Id), "refused restore changes nothing");
        Equal(RestoreResult.Missing, restored.Restore(null), "null snapshot");

        log.CompleteObjective(BanditCampQuest.Id, BanditCampQuest.DefeatLeaderObjective);
        Check(restored.Restore(log.Capture()) == RestoreResult.Restored && restored.IsQuestCompleted(BanditCampQuest.Id), "completed quest restores completed");
    }

    private static void RestoreToleratesChangedContent()
    {
        var save = new QuestSaveData
        {
            format = QuestSaveData.CurrentFormat,
            quests = new[]
            {
                new QuestSaveEntry { id = "removed-quest", completedObjectives = new[] { "whatever" } },
                new QuestSaveEntry { id = BanditCampQuest.Id, completedObjectives = new[] { "removed-objective", BanditCampQuest.ReachCampObjective, BanditCampQuest.ReachCampObjective } },
                null,
                new QuestSaveEntry { id = EscortMerchantQuest.Id, completedObjectives = null },
            },
        };

        var log = new QuestLog();
        Equal(RestoreResult.Restored, log.Restore(save), "restore with stale content");
        Equal(ObjectiveStatus.Completed, log.GetObjectiveStatus(BanditCampQuest.Id, BanditCampQuest.ReachCampObjective), "known objective kept");
        Equal(QuestStatus.Active, log.GetQuestStatus(BanditCampQuest.Id), "duplicate entry counted once");
        Equal(QuestStatus.Active, log.GetQuestStatus(EscortMerchantQuest.Id), "entry with no completions is a started quest");
        Equal(ObjectiveStatus.Available, log.GetObjectiveStatus(EscortMerchantQuest.Id, EscortMerchantQuest.MeetMerchantObjective), "its root is available");
    }

    private static void DecodeRejectsGarbage()
    {
        var bad = new[]
        {
            null,
            "",
            "openquest-save\n",
            "not-a-save\nformat x\n",
            "openquest-save\nformat \n",
            "openquest-save\nversion x\n",
            "openquest-save\nformat x\nquest\n",
            "openquest-save\nformat x\nquest Bandit-Camp\n",
            "openquest-save\nformat x\nquest bandit-camp reach--camp\n",
            "openquest-save\nformat x\nquest bandit-camp reach-camp-\n",
            "openquest-save\nformat x\nobjective bandit-camp\n",
        };
        foreach (var text in bad)
        {
            Check(!QuestSaveData.TryDecode(text, out var data) && data == null, "rejected: " + (text ?? "null").Replace("\n", "\\n"));
        }
        Check(QuestSaveData.TryDecode("openquest-save\nformat x\n", out var empty) && empty.quests.Length == 0, "save with no quests");
    }

    private static void ParamsAndExtensions()
    {
        var ledger = BanditCampQuest.Data.FindObjective(BanditCampQuest.RecoverLedgerObjective);
        Equal(QuestParamKind.Number, ledger.FindParam("count").Kind, "number param kind");
        Equal(1d, ledger.FindParam("count").NumberValue, "number param value");
        Equal("item.riverwood-ledger", ledger.FindParam("item").StringValue, "string param value");
        Check(ledger.FindParam("missing") == null, "missing param is null");
        Equal(250d, BanditCampQuest.Data.Rewards[0].FindParam("amount").NumberValue, "reward param");
        Check(BanditCampQuest.Data.FindObjective("missing") == null, "missing objective is null");
        Equal(-1, BanditCampQuest.Data.IndexOfObjective("missing"), "missing objective index");
    }
}
