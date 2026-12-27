"use client";
import Login, { logout } from "./login";
import { LinkPhone, Insights } from "./pair";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  SlidersHorizontal,
  Sparkles,
  ScanEye,
  ArrowRight,
  Smartphone,
  BookOpen,
  Gamepad2,
  Clock3,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const base = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");
const pages = ["Dashboard", "Predictor", "AI Coach"];
const labels = {
  previous_marks: "Previous marks",
  attendance: "Attendance",
  study_hours: "Study",
  social_hours: "Social media",
  gaming_hours: "Gaming",
  sleep_hours: "Sleep",
};
const initial = {
  previous_marks: 65,
  attendance: 80,
  study_hours: 2,
  social_hours: 3,
  gaming_hours: 1,
  sleep_hours: 7,
};
const fmt = (s) =>
  Math.floor(s / 3600) +
  "h " +
  Math.floor((s % 3600) / 60) +
  "m " +
  Math.floor(s % 60) +
  "s";
const colors = ["#118674", "#ec9562", "#9384d6"];
function Art() {
  return (
    <svg
      className="land"
      viewBox="0 0 440 240"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <circle cx="373" cy="106" r="39" fill="#daf896" />
      {[59, 78, 99, 120].map((r) => (
        <circle
          key={r}
          cx="373"
          cy="106"
          r={r}
          stroke="#fff"
          opacity=".15"
          fill="none"
        />
      ))}
      <path d="M120 240 Q270 95 340 128 T490 80 V260Z" fill="#248775" />
      <path d="M100 240 Q240 140 320 169 T490 120 V260Z" fill="#1a6b60" />
      <path d="M180 240 Q300 210 450 150 V260Z" fill="#11423d" />
    </svg>
  );
}
function Logo() {
  return (
    <div className="brand">
      <ScanEye />
      FocusIQ
    </div>
  );
}
function Dashboard({ data, go }) {
  const { apps, trend, updated } = data;
  const total = apps.reduce((a, b) => a + b.seconds, 0);
  const cats = ["Productive", "Non-productive", "Other"];
  const sums = cats.map((c) =>
    apps.reduce((v, a) => v + (a.category === c ? a.seconds : 0), 0),
  );
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {["Screen time", ...cats.slice(0, 2)].map((name, i) => {
        let Icon = [Smartphone, BookOpen, Gamepad2][i];
        return (
          <div className="card" key={name}>
            <div className="row">
              <p>{name}</p>
              <Icon
                className="icon"
                style={{
                  background: ["#f0edfc", "#def6ee", "#fff0e6"][i],
                  color: ["#7762be", ...colors][i],
                }}
              />
            </div>
            <strong className="metric">
              {updated ? fmt([total, ...sums][i]) : "—"}
            </strong>
            <small>
              {!updated
                ? "Waiting for a snapshot"
                : i === 0
                  ? apps.length + " apps today"
                  : (total ? Math.round((100 * sums[i - 1]) / total) : 0) +
                    "% of screen time"}
            </small>
          </div>
        );
      })}
      <section className="card md:col-span-2">
        <div className="row">
          <h2>Screen time trend</h2>
          <small>Last 7 days · min</small>
        </div>
        <div className="h-60 mt-5">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend}>
              <CartesianGrid
                vertical={false}
                stroke="#e6eeeb"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="day"
                tickFormatter={(d) => d.slice(5)}
                tickLine={false}
                axisLine={false}
                fontSize={12}
              />
              <YAxis
                width={40}
                axisLine={false}
                tickLine={false}
                fontSize={12}
              />
              <Tooltip cursor={{ fill: "#edf7f4" }} />
              <Bar
                isAnimationActive={false}
                dataKey="minutes"
                fill="#238c79"
                radius={[8, 8, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <small>Blank days have no recorded activity snapshot.</small>
      </section>
      <section className="card">
        <h2>Time breakdown</h2>
        <p>Today by app category</p>
        <div className="flex rounded-full overflow-hidden my-6 h-4 bg-slate-100">
          {sums.map((v, i) => (
            <div
              key={i}
              style={{
                background: colors[i],
                width: (total ? (v / total) * 100 : 0) + "%",
              }}
            />
          ))}
        </div>
        {cats.map((c, i) => (
          <div className="row mb-4" key={c}>
            <span>
              <span style={{ color: colors[i] }}>●　</span>
              {c}
            </span>
            <b>{updated ? fmt(sums[i]) : "—"}</b>
          </div>
        ))}
        <small>
          Categories use app names. Mixed and unknown apps count as Other.
        </small>
      </section>
      <section className="card md:col-span-2">
        <div className="row">
          <h2>App activity</h2>
          <small>
            {updated
              ? "Synced " + updated.slice(11, 19) + " IST"
              : "No sync yet"}
          </small>
        </div>
        {!apps.length && (
          <p className="py-5">
            {data.source === "synthetic"
              ? "Use Generate synthetic week to explore example usage."
              : "Connect your phone and start live sync in FocusIQ."}
          </p>
        )}
        {apps.map((a) => (
          <div key={a.name} className="row border-t border-slate-100 py-3">
            <span className="truncate flex-1">{a.name}</span>
            <small className="hidden sm:block flex-1">{a.category}</small>
            <div className="w-1/4 h-2 rounded bg-slate-100">
              <div
                className="h-full rounded"
                style={{
                  background: colors[cats.indexOf(a.category)],
                  width: (total ? (a.seconds / total) * 100 : 0) + "%",
                }}
              />
            </div>
            <b className="w-28 text-right">{fmt(a.seconds)}</b>
          </div>
        ))}
      </section>
      <section className="hero">
        <Art />
        <small>WHAT-IF LAB</small>
        <h2 className="text-2xl max-w-48 mt-3">
          Trade scrolling for study time.
        </h2>
        <button onClick={() => go(1)}>
          Try a routine <ArrowRight size={17} />
        </button>
      </section>
    </div>
  );
}
export default function App() {
  return (
    <Login Logo={Logo} Art={Art}>
      {(user) => <Workspace user={user} key={user.uid} />}
    </Login>
  );
}
function Workspace({ user }) {
  const [revision, refresh] = useState(0),
    [checked, check] = useState(false),
    [open, setOpen] = useState(false),
    [ending, setEnding] = useState(""),
    [source, setSource] = useState("android"),
    [data, setData] = useState(),
    [page, go] = useState(0);
  const [profile, setProfile] = useState(initial),
    [score, setScore] = useState(),
    [plan, setPlan] = useState(),
    [err, error] = useState(""),
    [offline, network] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false);
  const [target, setTarget] = useState(85),
    [date, setDate] = useState("");
  async function api(path, body, method = body ? "POST" : "GET", retried = false) {
    const token = await user.getIdToken(retried);
    const r = await fetch(base + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401 && !retried) {
      return api(path, body, method, true);
    }
    const v = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Error(
        Array.isArray(v.detail)
          ? v.detail[0].msg
          : v.detail || "API request failed",
      );
    return v;
  }
  async function run(fn) {
    error("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      error(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let mounted = true;
    api("/account")
      .then((r) => {
        if (mounted) {
          setOpen(r.consent);
          setEnding(r.ending || "");
        }
      })
      .catch((e) => error(e.message))
      .finally(() => {
        if (mounted) check(true);
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    let inFlight = false;
    const poll = () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      api("/dashboard?source=" + source)
        .then((d) => {
          if (active) {
            setData(d);
            if (d.ending) setEnding(d.ending);
            network("");
          }
        })
        .catch((e) => {
          if (active) network("Sync paused · " + e.message);
        })
        .finally(() => {
          inFlight = false;
        });
    };
    const onVisible = () => {
      if (!document.hidden && page === 0) poll();
    };
    poll();
    const id = setInterval(() => {
      if (!document.hidden && page === 0) poll();
    }, 10000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [open, source, revision, page]);
  useEffect(() => {
    setSaved(false);
    setScore(null);
    error("");
    if (!open || page !== 1) return;
    let active = true;
    const id = setTimeout(
      () =>
        api("/predict?preview=true", profile)
          .then((s) => {
            if (active) setScore(s);
          })
          .catch((e) => {
            if (active) error(e.message);
          }),
      250,
    );
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [profile, open, page]);
  if (!checked) return <main className="py-12">Opening your workspace…</main>;
  if (!open)
    return (
      <main className="min-h-screen grid place-items-center">
        <div className="grid md:grid-cols-2 max-w-4xl rounded-3xl overflow-hidden shadow-xl shadow-emerald-900/5 bg-white my-6">
          <div className="hero !rounded-none !p-9 min-h-72">
            <Art />
            <Logo />
            <h1 className="mt-12 max-w-64">Make time for what matters.</h1>
            <p className="max-w-56 mt-5">
              Explore your screen time and build a routine around your next
              exam.
            </p>
          </div>
          <form
            className="p-8 space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api("/consent", {});
                setOpen(true);
              });
            }}
          >
            <ShieldCheck color="#087764" size={32} />
            <h2 className="text-2xl">Your data, your choice</h2>
            <p>
              Phone sync shares only app names and daily usage durations. The
              server dates snapshots and stores saved predictions, plans and
              their inputs. If enabled, Bedrock receives routine comparisons and
              goals.
            </p>
            <p>
              Demo usage and initial training records are synthetic. Delete your
              workspace data anytime from the footer.
            </p>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#f5f8f7] border border-[#dee7e5]">
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "Profile"}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover"
                />
              )}
              <div className="min-w-0">
                {user.displayName && (
                  <strong className="block truncate">{user.displayName}</strong>
                )}
                <small className="block truncate">
                  {user.email || user.uid.slice(0, 6)}
                  {ending ? ` · Account ID •••• ${ending}` : ""}
                </small>
              </div>
            </div>
            <button type="button" className="quiet" onClick={logout}>
              Sign out
            </button>
            <label className="flex gap-3">
              <input type="checkbox" required />I agree to this data use.
            </label>
            {err && <div className="error">{err}</div>}
            <button className="w-full" disabled={busy}>
              Enter workspace <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </main>
    );
  const m = data?.metrics;
  const total = Object.values(profile)
    .slice(2)
    .reduce((a, b) => a + b, 0);
  function update(changes) {
    setPlan(null);
    setProfile({ ...profile, ...changes });
  }
  function useSnapshot() {
    const hours = (re) =>
      Math.round(
        data.apps
          .filter((a) => re.test(a.name))
          .reduce((v, a) => v + a.seconds, 0) / 900,
      ) / 4;
    update({
      social_hours: hours(/instagram|facebook|snapchat|tiktok|reddit/i),
      gaming_hours: hours(/gaming|games|pubg|minecraft/i),
    });
  }
  return (
    <>
      <header>
        <div>
          <Logo />
          <nav>
            {pages.map((p, i) => {
              const I = [LayoutDashboard, SlidersHorizontal, Sparkles][i];
              return (
                <button
                  key={p}
                  className={page === i ? "selected" : ""}
                  onClick={() => go(i)}
                >
                  <I size={17} />
                  {p}
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            {user.photoURL && (
              <img
                src={user.photoURL}
                alt={user.displayName || "Profile"}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#dee7e5]"
              />
            )}
            <small className="hidden sm:block truncate max-w-44">
              {user.displayName || user.email}
            </small>
            <button className="quiet" onClick={logout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="row title">
          <div>
            <div className="eyebrow">
              Student workspace　/　{data?.today} IST
            </div>
            <h1>
              {
                ["Your day in focus", "What-if simulator", "Your study coach"][
                  page
                ]
              }
            </h1>
            <p>
              {
                [
                  "Latest activity · Dashboard checks every 10 seconds.",
                  "Change one habit at a time and compare estimates.",
                  "Choose a goal and see how your routine could change.",
                ][page]
              }
            </p>
          </div>
          {page === 0 ? (
            <div className="tabs">
              {["synthetic", "android"].map((s) => (
                <button
                  className={s === source ? "selected" : ""}
                  key={s}
                  onClick={() => {
                    if (source !== s) {
                      setData(null);
                      setSource(s);
                    }
                  }}
                >
                  {s === "synthetic" ? "Synthetic demo" : "Android"}
                </button>
              ))}
            </div>
          ) : (
            <span className="pill">Model includes synthetic data</span>
          )}
        </div>
        {(offline || err) && (
          <div role="alert" className="error">
            {offline || err}
          </div>
        )}
        {!data && !offline && <p>Connecting to your workspace…</p>}
        {data && page === 0 && (
          <>
            {source === "android" ? (
              <LinkPhone
                data={data}
                user={user}
                ending={data?.ending || ending}
                offline={offline}
                base={base}
                api={api}
                refresh={() => refresh((n) => n + 1)}
              />
            ) : (
              <div className="card mb-5 row flex-wrap">
                <p>Synthetic examples are separate from your phone.</p>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      for (let i = 6; i >= 0; i--) {
                        const date = new Date(data.today + "T00:00:00Z");
                        date.setUTCDate(date.getUTCDate() - i);
                        const apps = Object.fromEntries(
                          [
                            "Instagram",
                            "LeetCode",
                            "YouTube",
                            "Gaming",
                            "Notion",
                          ].map((k) => [
                            k,
                            Math.floor(120 + Math.random() * 4800),
                          ]),
                        );
                        await api("/demo", {
                          day: date.toISOString().slice(0, 10),
                          apps,
                        });
                      }
                      refresh((n) => n + 1);
                    })
                  }
                >
                  Generate synthetic week
                </button>
              </div>
            )}
            <Dashboard data={data} go={go} />
            <Insights
              data={data}
              apply={(obj) => {
                update(obj);
                go(1);
              }}
            />
          </>
        )}
        {data && page === 1 && (
          <div className="grid md:grid-cols-2 gap-5">
            <section className="card">
              <div className="row mb-4">
                <h2>Daily routine</h2>
                <button className="quiet" onClick={() => update(initial)}>
                  Reset
                </button>
              </div>
              <p className="mb-4">
                Starts with a synthetic example. Enter your own daily averages
                below.
              </p>
              {data.updated && (
                <button className="quiet mb-4" onClick={useSnapshot}>
                  Use {source} social & gaming hours today
                </button>
              )}
              {Object.entries(labels).map(([k, l], i) => (
                <label className="block" key={k}>
                  <span className="row">
                    {l}
                    <b>
                      {profile[k]}
                      {i < 2 ? "%" : " h"}
                    </b>
                  </span>
                  <input
                    aria-label={l}
                    type="range"
                    min={0}
                    max={i < 2 ? 100 : 12}
                    step={i < 2 ? 1 : 0.25}
                    value={profile[k]}
                    onChange={(e) => update({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              <p>{total} / 24 hours allocated · Keep activities separate.</p>
            </section>
            <div className="space-y-5">
              <section className="hero">
                <Art />
                <small>ESTIMATED FINAL MARKS</small>
                <strong className="block text-6xl my-5">
                  {score ? score.score + "%" : "—"}
                </strong>
                <p className="max-w-60">
                  An estimate from synthetic training data. Results can vary.
                </p>
                <button disabled={!score} onClick={() => go(2)}>
                  Plan for my exam <ArrowRight size={16} />
                </button>
              </section>
              <section className="card">
                <h2>Why this score?</h2>
                <p>
                  Model contributions in marks compared with the average
                  training profile. These are associations, not proven effects.
                </p>
                {score &&
                  Object.entries(score.effects)
                    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
                    .map(([k, v]) => (
                      <div key={k} className="row mt-3">
                        <span>{labels[k]}</span>
                        <b style={{ color: v < 0 ? "#b84a2c" : "#087764" }}>
                          {v > 0 ? "+" : ""}
                          {v}
                        </b>
                      </div>
                    ))}
                <button
                  className="quiet mt-5"
                  disabled={!score || busy || saved}
                  onClick={() =>
                    run(async () => {
                      await api("/predict", profile);
                      setSaved(true);
                    })
                  }
                >
                  {saved ? "Prediction saved" : "Save prediction"}
                </button>
              </section>
            </div>
          </div>
        )}
        {data && page === 2 && (
          <div className="grid md:grid-cols-5 gap-5">
            <form
              className="card md:col-span-2 space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () =>
                  setPlan(
                    await api("/plan", { ...profile, target, exam_date: date }),
                  ),
                );
              }}
            >
              <h2>Exam goal</h2>
              <p>Check your inputs before planning. Defaults are synthetic.</p>
              <fieldset disabled={busy} className="space-y-4">
                <label className="block">
                  Target marks (%)
                  <input
                    type="number"
                    required
                    min="0"
                    max="100"
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setPlan(null);
                    }}
                  />
                </label>
                <label className="block">
                  Exam date
                  <input
                    type="date"
                    required
                    min={data.today}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setPlan(null);
                    }}
                  />
                </label>
                {Object.entries(labels).map(([k, l], i) => (
                  <div key={k} className="row">
                    <span>{l}</span>
                    <b>
                      {profile[k]}
                      {i < 2 ? "%" : " h"}
                    </b>
                  </div>
                ))}
                <button
                  className="quiet w-full"
                  type="button"
                  onClick={() => go(1)}
                >
                  Edit routine
                </button>
                <button className="w-full">
                  <Sparkles size={16} />
                  {busy ? "Comparing…" : "Generate & save plan"}
                </button>
              </fieldset>
            </form>
            <div className="md:col-span-3 space-y-5">
              <div className="hero min-h-60">
                <Art />
                <small>{plan ? plan.engine : "ROUTINE COMPARISON"}</small>
                <h2 className="text-3xl mt-4 max-w-xs">
                  {plan
                    ? (plan.limited ? "Smaller goal · " : "Your goal · ") +
                      plan.goal +
                      "%"
                    : "Find a routine that fits your day."}
                </h2>
                <p className="max-w-xs mt-4">
                  {plan
                    ? plan.tip
                    : "Compare 15-minute swaps from social media and gaming to study, keeping sleep unchanged."}
                </p>
              </div>
              {plan && (
                <section className="card">
                  <h2>{plan.days} days to your exam</h2>
                  <p>
                    {plan.compared} routines compared · Estimated marks{" "}
                    {plan.baseline}% → {plan.routine.score}%
                  </p>
                  {plan.limited && (
                    <p className="mt-3">
                      Your target exceeds the best estimate among these
                      routines. Treat this smaller goal as a checkpoint.
                    </p>
                  )}
                  {["study", "social", "gaming"].map((k) => (
                    <div key={k} className="row my-3">
                      <span>{labels[k + "_hours"]}</span>
                      <b>
                        {profile[k + "_hours"]} → {plan.routine[k]} h/day
                      </b>
                    </div>
                  ))}
                  <div className="pill">
                    {plan.routine.extra} extra min/day ·{" "}
                    {+((plan.routine.extra * plan.days) / 60).toFixed(2)} hours
                    by exam
                  </div>
                  <h2 className="mt-5">Repeat each day</h2>
                  {Object.entries(plan.schedule).map(([k, v]) => (
                    <div key={k} className="row mt-2">
                      <span>{k}</span>
                      <b>{v} min</b>
                    </div>
                  ))}
                  <small>Estimates cannot guarantee results.</small>
                </section>
              )}
            </div>
          </div>
        )}
        {m && (
          <footer>
            <span>Training · synthetic + {m.actual} actual records</span>
            <span>
              Test n={m.test} · R² {m.r2.toFixed(3)} · MAE {m.mae.toFixed(2)}{" "}
              marks
            </span>
            <span>{data.db}</span>
            <span>{data.pipeline}</span>
            <span>{data.coach}</span>
          </footer>
        )}
        <button
          className="quiet mt-5"
          onClick={() => {
            if (
              confirm(
                "Delete all snapshots, predictions, plans and consent for this workspace?",
              )
            )
              run(async () => {
                await api("/consent", null, "DELETE");
                await logout();
              });
          }}
        >
          Withdraw consent & delete data
        </button>
      </main>
    </>
  );
}
