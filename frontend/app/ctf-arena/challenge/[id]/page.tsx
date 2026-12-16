"use client";

import Image from "next/image";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { challenges } from "../../challenges";

const PROGRESS_KEY = "probeforge-ctf-progress";
const STATE_KEY = "probeforge-ctf-state-v2";

type SavedState = {
  started: Record<string, number>;
  completionTimes?: Record<string, number>;
  batch: number;
  lastRefreshAt: number;
};

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function CtfChallengeContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const challenge = challenges.find((item) => item.id === params.id);

  const [hydrated, setHydrated] = useState(false);
  const [solved, setSolved] = useState<string[]>([]);
  const [saved, setSaved] = useState<SavedState>({
    started: {},
    completionTimes: {},
    batch: 1,
    lastRefreshAt: 0,
  });

  const [now, setNow] = useState(0);
  const [revealedHints, setRevealedHints] = useState(0);
  const [flagInput, setFlagInput] = useState("");
  const [feedback, setFeedback] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect -- Restore browser-only challenge state after hydration. */
  useEffect(() => {
    try {
      const progress = localStorage.getItem(PROGRESS_KEY);
      if (progress) {
        const parsed = JSON.parse(progress);
        if (Array.isArray(parsed)) setSolved(parsed);
      }

      const state = localStorage.getItem(STATE_KEY);
      if (state) {
        const parsed = JSON.parse(state) as SavedState;

        if (parsed && typeof parsed === "object") {
          setSaved({
            started: parsed.started || {},
            completionTimes: parsed.completionTimes || {},
            batch: parsed.batch || 1,
            lastRefreshAt: parsed.lastRefreshAt || 0,
          });
        }
      }
    } catch {
      setFeedback("Saved progress could not be loaded. Your challenge remains available.");
    }

    setNow(Date.now());
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated) return;

    localStorage.setItem(PROGRESS_KEY, JSON.stringify(solved));
    localStorage.setItem(STATE_KEY, JSON.stringify(saved));
  }, [hydrated, solved, saved]);

  const startedAt = challenge ? saved.started[challenge!.id] : undefined;
  const isStarted = Boolean(startedAt);
  const isCompleted = challenge ? solved.includes(challenge!.id) : false;

  useEffect(() => {
    if (!startedAt) return;

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [startedAt]);

  if (!challenge) {
    return (
      <main className="min-h-screen bg-[#080D1B] px-6 py-16 text-white">
        <div className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#10182A] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-300">
            CTF Arena
          </p>
          <h1 className="mt-3 text-2xl font-bold">Challenge not found</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            This challenge ID does not exist in the current catalogue.
          </p>
          <button
            onClick={() => router.push("/ctf-arena")}
            className="mt-6 rounded-xl bg-neutral-400 px-5 py-3 text-sm font-semibold text-slate-950"
          >
            Back to CTF Arena
          </button>
        </div>
      </main>
    );
  }

  const elapsedSeconds = startedAt
    ? Math.floor((now - startedAt) / 1000)
    : 0;

  const remainingSeconds = Math.max(
    0,
    challenge!.minutes * 60 - elapsedSeconds
  );

  function startChallenge() {
    if (!challenge || isStarted || isCompleted) return;

    const timestamp = Date.now();

    setSaved((current) => ({
      ...current,
      started: {
        ...current.started,
        [challenge!.id]: timestamp,
      },
    }));

    setNow(timestamp);
    setFeedback("Challenge started. Good luck!");
  }

  function revealHint() {
    if (!isStarted || isCompleted) return;

    setRevealedHints((current) =>
      Math.min(current + 1, challenge!.hints.length)
    );
  }

  function submitFlag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isStarted || isCompleted) return;

    const submitted = flagInput.trim().toUpperCase();
    const expected = challenge!.flag.trim().toUpperCase();

    if (submitted !== expected) {
      setFeedback("That answer is not correct yet. Review the scenario and hints.");
      return;
    }

    const completedAt = Date.now();

    setSolved((current) =>
      current.includes(challenge!.id)
        ? current
        : [...current, challenge!.id]
    );

    setSaved((current) => ({
      ...current,
      completionTimes: {
        ...(current.completionTimes || {}),
        [challenge!.id]: completedAt,
      },
    }));

    setFeedback("Correct! Challenge completed. Your progress has been saved.");
    setFlagInput("");
  }

  return (
    <main className="min-h-screen bg-[#080D1B] px-4 py-8 text-white md:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <button
          onClick={() => router.push("/ctf-arena")}
          className="text-sm text-neutral-300 transition hover:text-white"
        >
          ← Back to CTF Arena
        </button>

        <header className="overflow-hidden rounded-2xl border border-white/10 bg-[#10182A]">
          <div className="relative h-52 bg-slate-900">
            <Image
              src={challenge!.image}
              alt=""
              fill
              unoptimized
              sizes="(max-width: 768px) 100vw, 1024px"
              className="object-cover opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#10182A] to-transparent" />
            <div className="absolute bottom-5 left-6 right-6">
              <div className="flex flex-wrap gap-2">
                <span className="rounded-lg border border-white/20 bg-black/30 px-3 py-1 text-xs">
                  {challenge!.category}
                </span>
                <span className="rounded-lg border border-white/20 bg-black/30 px-3 py-1 text-xs">
                  {challenge!.difficulty}
                </span>
              </div>
              <h1 className="mt-3 text-2xl font-bold md:text-3xl">
                {challenge!.title}
              </h1>
            </div>
          </div>

          <div className="grid gap-4 p-6 sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-500">Challenge value</p>
              <p className="mt-1 font-semibold text-neutral-300">{challenge!.points} XP</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Time limit</p>
              <p className="mt-1 font-semibold">{challenge!.minutes} minutes</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Status</p>
              <p className={`mt-1 font-semibold ${
                isCompleted ? "text-emerald-300" : isStarted ? "text-amber-300" : "text-slate-300"
              }`}>
                {isCompleted ? "Completed" : isStarted ? "In Progress" : "Available"}
              </p>
            </div>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-white/10 bg-[#10182A] p-6">
              <h2 className="text-lg font-bold">Challenge overview</h2>
              <p className="mt-3 text-sm leading-7 text-slate-300">
                {challenge!.description}
              </p>

              <h3 className="mt-6 text-sm font-semibold text-neutral-300">Scenario</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">
                {challenge!.scenario}
              </p>

              <h3 className="mt-6 text-sm font-semibold text-neutral-300">Learning objectives</h3>
              <ul className="mt-3 space-y-3">
                {challenge!.objectives.map((objective, index) => (
                  <li key={index} className="flex gap-3 text-sm leading-6 text-slate-300">
                    <span className="text-neutral-300">{index + 1}.</span>
                    {objective}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#10182A] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Progressive hints</h2>
                <span className="text-xs text-slate-500">
                  {revealedHints}/{challenge!.hints.length} revealed
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {challenge!.hints.slice(0, revealedHints).map((hint, index) => (
                  <div key={index} className="rounded-xl border border-neutral-300/10 bg-neutral-300/5 p-4 text-sm leading-6 text-slate-300">
                    <span className="mr-2 font-semibold text-neutral-300">
                      Hint {index + 1}
                    </span>
                    {hint}
                  </div>
                ))}
              </div>

              <button
                onClick={revealHint}
                disabled={!isStarted || isCompleted || revealedHints >= challenge!.hints.length}
                className="mt-5 rounded-xl border border-neutral-300/30 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-300/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {revealedHints >= challenge!.hints.length ? "All hints revealed" : "Reveal next hint"}
              </button>
              {!isStarted && !isCompleted && (
                <p className="mt-2 text-xs text-slate-500">Start the challenge to reveal hints.</p>
              )}
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#10182A] p-6">
              <h2 className="text-lg font-bold">Submit your answer</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Enter the challenge flag in the expected format.
              </p>

              <form onSubmit={submitFlag} className="mt-5 space-y-3">
                <input
                  value={flagInput}
                  onChange={(event) => setFlagInput(event.target.value)}
                  placeholder="PF{YOUR_ANSWER}"
                  disabled={!isStarted || isCompleted}
                  autoComplete="off"
                  className="w-full rounded-xl border border-white/10 bg-[#080D1B] px-4 py-3 text-sm text-white outline-none transition focus:border-neutral-300/50 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!isStarted || isCompleted || !flagInput.trim()}
                  className="rounded-xl bg-neutral-400 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Submit flag
                </button>
              </form>

              {feedback && (
                <p className="mt-4 text-sm leading-6 text-neutral-200" role="status">
                  {feedback}
                </p>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
              <h2 className="text-sm font-semibold">Challenge timer</h2>
              <p className="mt-3 font-mono text-3xl font-bold text-neutral-300">
                {isStarted ? formatTime(remainingSeconds) : formatTime(challenge!.minutes * 60)}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {!isStarted
                  ? "The timer begins when you start."
                  : remainingSeconds === 0
                    ? "Time limit reached. You can still submit your answer."
                    : "Countdown is active."}
              </p>

              {!isStarted && !isCompleted && (
                <button
                  onClick={startChallenge}
                  className="mt-5 w-full rounded-xl bg-neutral-400 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-neutral-300"
                >
                  Start Challenge
                </button>
              )}

              {isStarted && !isCompleted && (
                <div className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-xs text-amber-200">
                  Your challenge is in progress. Your start time is saved in this browser.
                </div>
              )}

              {isCompleted && (
                <div className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-3 text-xs text-emerald-200">
                  Challenge completed. Your progress has been saved.
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
              <h2 className="text-sm font-semibold">Challenge information</h2>
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Challenge ID</span>
                  <span className="font-mono text-slate-300">{challenge!.id}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Release set</span>
                  <span className="text-slate-300">{challenge!.batch}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Points</span>
                  <span className="text-slate-300">{challenge!.points} XP</span>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default function CtfChallengePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#080D1B] px-6 py-16 text-white">
          <div className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#10182A] p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-300">
              CTF Arena
            </p>
            <h1 className="mt-3 text-2xl font-bold">Loading challenge...</h1>
            <p className="mt-3 text-sm text-slate-400">
              Preparing your challenge workspace.
            </p>
          </div>
        </main>
      }
    >
      <CtfChallengeContent />
    </Suspense>
  );
}
