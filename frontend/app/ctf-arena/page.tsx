"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { challenges, type Challenge, type Difficulty, type MainTab, type ChallengeStatus } from "./challenges";


const categories = [
  "All Categories",
  "Web Security",
  "Linux",
  "Cryptography",
  "Forensics",
  "Networking",
  "AI Security",
];

const difficulties: Difficulty[] = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Professional",
];



const PROGRESS_KEY = "probeforge-ctf-progress";
const STATE_KEY = "probeforge-ctf-state-v2";
const REFRESH_INTERVAL = 2 * 24 * 60 * 60 * 1000;
const MAX_BATCH = 15;

type SavedState = {
  started: Record<string, number>;
  completionTimes?: Record<string, number>;
  batch: number;
  lastRefreshAt: number;
};

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hours, minutes, secs].map((part) => String(part).padStart(2, "0")).join(":");
}

export default function CtfArenaPage() {
  const router = useRouter();
  const [solved, setSolved] = useState<string[]>([]);
  const [saved, setSaved] = useState<SavedState>({
    started: {},
    batch: 1,
    lastRefreshAt: 0,
  });
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(0);
  const [mainTab, setMainTab] = useState<MainTab>("Challenges");
  const [category, setCategory] = useState("All Categories");
  const [difficulty, setDifficulty] = useState("All Levels");
  const [statusTab, setStatusTab] = useState<ChallengeStatus>("Available");
  const [leaderboardPeriod, setLeaderboardPeriod] = useState("Yearly");

  /* eslint-disable react-hooks/set-state-in-effect -- Restore browser-only CTF progress after hydration. */
  useEffect(() => {
    try {
      const oldProgress = localStorage.getItem(PROGRESS_KEY);
      if (oldProgress) {
        const parsed = JSON.parse(oldProgress);
        if (Array.isArray(parsed)) setSolved(parsed);
      }

      const newState = localStorage.getItem(STATE_KEY);
      if (newState) {
        const parsed = JSON.parse(newState) as SavedState;
        if (parsed && typeof parsed === "object") {
          setSaved({
            started: parsed.started || {},
            batch: Math.min(MAX_BATCH, Math.max(1, parsed.batch || 1)),
            lastRefreshAt: parsed.lastRefreshAt || Date.now(),
          });
        }
      }
    } catch {
      // Keep the practice environment usable if local storage is unavailable.
    }
    setSaved((current) => ({
      ...current,
      lastRefreshAt: current.lastRefreshAt || Date.now(),
    }));
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(solved));
    localStorage.setItem(STATE_KEY, JSON.stringify(saved));
  }, [solved, saved, hydrated]);
  useEffect(() => {
    if (!hydrated) return;

    function refreshProgress() {
      try {
        const progress = localStorage.getItem(PROGRESS_KEY);
        if (progress) {
          const parsed = JSON.parse(progress);
          if (Array.isArray(parsed)) setSolved(parsed);
        }

        const state = localStorage.getItem(STATE_KEY);
        if (state) {
          const parsed = JSON.parse(state) as SavedState;
          setSaved({
            started: parsed.started || {},
            completionTimes: parsed.completionTimes || {},
            batch: Math.min(MAX_BATCH, Math.max(1, parsed.batch || 1)),
            lastRefreshAt: parsed.lastRefreshAt || Date.now(),
          });
        }
      } catch {
        // Keep the current Arena state if browser storage is unavailable.
      }
    }

    window.addEventListener("focus", refreshProgress);
    window.addEventListener("pageshow", refreshProgress);
    document.addEventListener("visibilitychange", refreshProgress);

    return () => {
      window.removeEventListener("focus", refreshProgress);
      window.removeEventListener("pageshow", refreshProgress);
      document.removeEventListener("visibilitychange", refreshProgress);
    };
  }, [hydrated]);


  useEffect(() => {
    if (!hydrated) return;

    const timer = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      setSaved((current) => {
        if (timestamp - current.lastRefreshAt < REFRESH_INTERVAL) return current;
        return {
          ...current,
          batch: Math.min(MAX_BATCH, current.batch + 1),
          lastRefreshAt: timestamp,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hydrated]);

  const unlockedChallenges = useMemo(
    () => challenges.filter(
      (item) => item.batch <= saved.batch || solved.includes(item.id),
    ),
    [saved.batch, solved],
  );

  const filtered = unlockedChallenges.filter((item) => {
    const categoryMatch = category === "All Categories" || item.category === category;
    const difficultyMatch = difficulty === "All Levels" || item.difficulty === difficulty;
    const started = Boolean(saved.started[item.id]);
    const completed = solved.includes(item.id);

    const statusMatch =
      statusTab === "Available" ? !started && !completed :
      statusTab === "In Progress" ? started && !completed :
      completed;

    return categoryMatch && difficultyMatch && statusMatch;
  });


  const score = challenges
    .filter((item) => solved.includes(item.id))
    .reduce((total, item) => total + item.points, 0);

  const nextRefresh = Math.max(0, REFRESH_INTERVAL - (now - saved.lastRefreshAt));
  const availableCount = unlockedChallenges.filter(
    (item) => !saved.started[item.id] && !solved.includes(item.id),
  ).length;
  const inProgressCount = unlockedChallenges.filter(
    (item) => saved.started[item.id] && !solved.includes(item.id),
  ).length;
  const completedCount = unlockedChallenges.filter((item) => solved.includes(item.id)).length;

  const levelCounts = difficulties.map((level) => ({
    level,
    count: unlockedChallenges.filter((item) => item.difficulty === level).length,
  }));

  function selectChallenge(item: Challenge) {
    router.push(`/ctf-arena/challenge/${item.id}`);
  }


  const sampleLeaderboard = [
    { name: "Practice Champion", daily: 450, weekly: 1250, monthly: 1980, yearly: 2450, all: 8450 },
    { name: "CyberLearner", daily: 320, weekly: 980, monthly: 1540, yearly: 1980, all: 7200 },
    { name: "PacketPilot", daily: 250, weekly: 760, monthly: 1320, yearly: 1720, all: 6350 },
    { name: "RootExplorer", daily: 180, weekly: 540, monthly: 980, yearly: 1410, all: 5100 },
    { name: "ByteHunter", daily: 120, weekly: 400, monthly: 750, yearly: 1190, all: 4300 },
  ];
  const periodKey = leaderboardPeriod.toLowerCase() === "all-time" ? "all" : leaderboardPeriod.toLowerCase() as "daily" | "weekly" | "monthly" | "yearly" | "all";
  const leaderboard = [...sampleLeaderboard].sort((a, b) => b[periodKey] - a[periodKey]);

  return (
    <div className="mx-auto max-w-[1500px] space-y-7">
      <header className="relative overflow-hidden rounded-3xl border border-neutral-400/15 bg-[#0B1428] p-7 md:p-9">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 80% 20%, #737373 0, transparent 35%), radial-gradient(circle at 15% 90%, #7c3aed 0, transparent 30%)",
          }}
        />
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-300">
            PROBEFORGE / PRACTICE ENVIRONMENT
          </p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="text-3xl font-bold text-white md:text-4xl">CTF Arena</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
                Build practical security skills through structured challenges, progressive hints and timed exercises.
              </p>
            </div>
            <div className="rounded-xl border border-neutral-400/20 bg-neutral-500/10 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-neutral-200">Active challenge set</p>
              <p className="mt-1 text-xl font-bold text-white">Set {saved.batch}</p>
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Available", availableCount, "text-neutral-300"],
          ["In Progress", inProgressCount, "text-amber-300"],
          ["Completed", completedCount, "text-emerald-300"],
          ["XP Earned", score, "text-violet-300"],
        ].map(([label, value, color]) => (
          <div key={String(label)} className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4">
        {(["Challenges", "Leaderboard"] as MainTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setMainTab(tab)}
            className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${
              mainTab === tab
                ? "bg-neutral-600 text-white"
                : "border border-white/10 bg-[#10182A] text-slate-400 hover:text-white"
            }`}
          >
            {tab === "Leaderboard" ? "Leaderboard & Rankings" : "Challenge Arena"}
          </button>
        ))}
      </div>

      {mainTab === "Challenges" ? (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">Challenge categories</h2>
              <p className="text-xs text-slate-500">Choose a category to explore its challenges</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map((item) => (
                <button
                  key={item}
                  onClick={() => setCategory(item)}
                  className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                    category === item
                      ? "border-neutral-400/50 bg-neutral-500/15 text-neutral-200"
                      : "border-white/10 bg-[#10182A] text-slate-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Difficulty levels</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {levelCounts.map(({ level, count }) => (
                <button
                  key={level}
                  onClick={() => setDifficulty(difficulty === level ? "All Levels" : level)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    difficulty === level
                      ? "border-violet-400/50 bg-violet-500/10"
                      : "border-white/10 bg-[#10182A] hover:border-white/20"
                  }`}
                >
                  <p className="font-semibold text-white">{level}</p>
                  <p className="mt-1 text-xs text-slate-500">{count} challenges unlocked</p>
                </button>
              ))}
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Challenge catalogue</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Completed challenges move to your Completed history. New challenges do not appear immediately after solving.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["Available", "In Progress", "Completed"] as ChallengeStatus[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setStatusTab(tab)}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                        statusTab === tab
                          ? "bg-neutral-600 text-white"
                          : "border border-white/10 bg-[#10182A] text-slate-400"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-[#10182A] p-8 text-center">
                  <p className="text-sm font-semibold text-white">No challenges in this view</p>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Try another category, difficulty or progress tab. Unfinished challenges remain available when a new batch unlocks.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filtered.map((item) => {
                    const isStarted = Boolean(saved.started[item.id]);
                    const isCompleted = solved.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        onClick={() => selectChallenge(item)}
                        className={`group overflow-hidden rounded-2xl border text-left transition ${
                          false
                            ? "border-neutral-400/60 ring-1 ring-neutral-400/20"
                            : "border-white/10 hover:border-white/25"
                        } bg-[#10182A]`}
                      >
                        <div className="relative h-40 overflow-hidden bg-slate-900">
                          <Image
                            src={item.image}
                            alt=""
                            fill
                            unoptimized
                            sizes="(max-width: 768px) 100vw, 33vw"
                            className="object-cover opacity-65 transition duration-300 group-hover:scale-105 group-hover:opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#10182A] via-[#10182A]/20 to-transparent" />
                          <span className="absolute left-4 top-4 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                            {item.category}
                          </span>
                          <span className="absolute bottom-4 left-4 text-xs font-semibold text-neutral-200">
                            {item.difficulty}
                          </span>
                          <span className="absolute bottom-4 right-4 text-xs font-bold text-white">
                            {item.points} XP
                          </span>
                        </div>
                        <div className="p-4">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="font-semibold text-white">{item.title}</h3>
                            <span className={`text-[10px] ${
                              isCompleted ? "text-emerald-300" : isStarted ? "text-amber-300" : "text-slate-500"
                            }`}>
                              {isCompleted ? "Completed" : isStarted ? "In Progress" : "Available"}
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">{item.description}</p>
                          <div className="mt-4 flex items-center justify-between text-[10px] text-slate-500">
                            <span>{item.minutes} minute limit</span>
                            <span>Open workspace →</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <aside className="space-y-4"><div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
                <h3 className="text-sm font-semibold text-white">Next scheduled refresh</h3>
                <p className="mt-2 font-mono text-xl font-bold text-neutral-300">
                  {formatTime(Math.floor(nextRefresh / 1000))}
                </p>
                <p className="mt-2 text-[10px] leading-5 text-slate-500">
                  A new challenge set is scheduled every 48 hours. Completed challenges remain in your history; unfinished challenges rotate out until their set returns.
                </p>
              </div>
            </aside>
          </section>
        </>
      ) : (
        <section className="space-y-5">
          <div className="rounded-2xl border border-neutral-400/15 bg-[#10182A] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-300">Competition rankings</p>
            <h2 className="mt-2 text-2xl font-bold text-white">CTF Leaderboard</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Track challenge points across daily, weekly, monthly, yearly and all-time competitions. The yearly board represents the current calendar year&apos;s competition.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {["Daily", "Weekly", "Monthly", "Yearly", "All-time"].map((period) => (
              <button
                key={period}
                onClick={() => setLeaderboardPeriod(period)}
                className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                  leaderboardPeriod === period
                    ? "bg-neutral-600 text-white"
                    : "border border-white/10 bg-[#10182A] text-slate-400 hover:text-white"
                }`}
              >
                {period}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#10182A]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <h3 className="font-semibold text-white">{leaderboardPeriod} rankings</h3>
                <p className="mt-1 text-xs text-slate-500">Sample leaderboard preview</p>
              </div>
              <span className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[10px] font-semibold text-amber-200">
                Illustrative data
              </span>
            </div>

            <div className="grid grid-cols-[55px_minmax(0,1fr)_100px] gap-3 border-b border-white/10 px-5 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <span>Rank</span>
              <span>Player</span>
              <span className="text-right">XP</span>
            </div>

            {leaderboard.map((player, index) => (
              <div
                key={player.name}
                className="grid grid-cols-[55px_minmax(0,1fr)_100px] items-center gap-3 border-b border-white/5 px-5 py-4 last:border-0"
              >
                <span className={`font-bold ${index === 0 ? "text-amber-300" : "text-slate-500"}`}>
                  #{index + 1}
                </span>
                <span className="text-sm font-medium text-white">{player.name}</span>
                <span className="text-right font-mono text-sm font-semibold text-neutral-300">
                  {player[periodKey].toLocaleString()} XP
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-violet-400/15 bg-violet-500/[0.05] p-5">
            <h3 className="text-sm font-semibold text-white">Your local progress</h3>
            <p className="mt-2 text-2xl font-bold text-violet-300">{score.toLocaleString()} XP</p>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              Your score is calculated from challenges completed in this browser. It is not yet submitted to a shared competition leaderboard.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
            <h3 className="text-sm font-semibold text-white">Yearly championship</h3>
            <p className="mt-2 text-xs leading-6 text-slate-400">
              The planned yearly competition will rank XP earned during the calendar year, archive the final standings at year end and recognise the annual champion. Account-based rankings and archived results require the PROBEFORGE backend.
            </p>
          </div>
        </section>
      )}

      <p className="text-[10px] leading-5 text-slate-600">
        PROBEFORGE CTF Arena is currently a local practice prototype. Progress is stored in this browser. Global competition, account-based history, trusted server timers and verified leaderboard rankings require the backend.
      </p>
    </div>
  );
}



