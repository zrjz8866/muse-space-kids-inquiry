import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Question = State["questions"][number];
type Exploration = State["explorations"][number];
type RecordItem = State["records"][number];

const CATEGORIES = ["自然", "天空", "身体", "机器", "食物", "动物", "生活"];
const NOTE_CLASSES = ["note-yellow", "note-mint", "note-sky", "note-peach"];
const Q_STATUS: Record<Question["status"], string> = {
  waiting: "待探究",
  planned: "已排进周末",
  exploring: "探究中",
  done: "已回顾",
};
const E_STATUS: Record<Exploration["status"], string> = {
  planned: "待出发",
  doing: "探究中",
  done: "已完成",
};
const KIND_LABEL: Record<RecordItem["kind"], string> = {
  process: "过程",
  finding: "发现",
  work: "作品",
  quote: "孩子的话",
};
const INSPIRATIONS = [
  "为什么月亮总是跟着我们走？",
  "影子为什么有时候长、有时候短？",
  "冰块放进热水里，为什么一下子就不见了？",
  "蚂蚁是怎么找到回家的路的？",
  "为什么气球一松手就往天上飞？",
];

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function fmtPlanned(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()] ?? "";
  return `${d.getMonth() + 1}月${d.getDate()}日 ${week}`;
}
function nextSaturday(): string {
  const d = new Date();
  const add = ((6 - d.getDay() + 7) % 7) || 7;
  d.setDate(d.getDate() + add);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const [tab, setTab] = useState<"questions" | "plans" | "records">("questions");
  const [notice, setNotice] = useState("");

  const data = state.data;
  const waiting = data?.questions.filter((q) => q.status === "waiting").length ?? 0;
  const upcoming =
    data?.explorations.filter((e) => e.status !== "done").length ?? 0;

  return (
    <div className="min-h-screen text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16">
        <header className="pt-6 pb-2">
          <h1 className="font-hand text-3xl leading-tight">
            孩子的小疑问，
            <span className="text-[var(--accent)]">周末一起探究</span>
          </h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            先记下来别让它溜走，周末把它变成一个小游戏，过程和作品都收藏好慢慢回顾。
          </p>
          {data && (
            <p className="mt-2 text-sm font-medium">
              疑问墙上 {data.questions.length} 个问题
              {waiting > 0 && <span className="text-[var(--coral)]"> · {waiting} 个待探究</span>}
              {upcoming > 0 && <span className="text-[var(--accent)]"> · {upcoming} 个探究待出发</span>}
              {data.records.length > 0 && <span> · 已收藏 {data.records.length} 条记录</span>}
            </p>
          )}
        </header>

        <CaptureForm
          onDone={(msg) => {
            setNotice(msg);
            invalidate();
          }}
        />
        {notice && (
          <p role="status" className="mt-2 text-sm font-medium text-[var(--mint)]">
            {notice}
          </p>
        )}

        <nav aria-label="探究空间分区" className="sticky top-0 z-10 -mx-4 mt-5 bg-[var(--bg)]/90 px-4 py-2 backdrop-blur">
          <div className="flex gap-2">
            {(
              [
                ["questions", `疑问墙${data ? ` ${data.questions.length}` : ""}`],
                ["plans", `周末探究${data ? ` ${data.explorations.length}` : ""}`],
                ["records", `回顾收藏${data ? ` ${data.records.length}` : ""}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
                className={`flex-1 rounded-full px-3 py-2 text-sm font-semibold transition ${
                  tab === key
                    ? "bg-[var(--accent)] text-[var(--on-accent)] shadow"
                    : "bg-[var(--surface)] text-[var(--dim)] border border-[var(--border)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </nav>

        {state.isPending && <p className="py-10 text-center text-[var(--dim)]">正在翻开探究手帐…</p>}
        {state.error && (
          <div className="py-10 text-center">
            <p className="text-[var(--coral)]">手帐没翻开：{String(state.error)}</p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--on-accent)]"
            >
              再试一次
            </button>
          </div>
        )}

        {data && tab === "questions" && (
          <QuestionWall
            questions={data.questions}
            onChanged={invalidate}
            onPlan={() => setTab("plans")}
          />
        )}
        {data && tab === "plans" && (
          <PlanList
            explorations={data.explorations}
            questions={data.questions}
            records={data.records}
            onChanged={invalidate}
            onGoRecords={() => setTab("records")}
          />
        )}
        {data && tab === "records" && (
          <RecordList records={data.records} explorations={data.explorations} onChanged={invalidate} />
        )}
      </main>
    </div>
  );
}

/* ---------- 捕捉疑问 ---------- */

function CaptureForm({ onDone }: { onDone: (msg: string) => void }) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("生活");
  const [askedBy, setAskedBy] = useState("");
  const [curiosity, setCuriosity] = useState(3);
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => api.addQuestion({ text: text.trim(), category, askedBy: askedBy.trim(), curiosity }),
    onSuccess: () => {
      setText("");
      setError("");
      onDone("记下啦，贴到疑问墙上了。");
    },
    onError: (e) => setError(`没记上：${e instanceof Error ? e.message : String(e)}`),
  });

  return (
    <section aria-label="记下孩子的问题" className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4 shadow-sm border border-[var(--border)]">
      <label htmlFor="q-text" className="font-hand text-lg">
        孩子刚刚问了什么？
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="q-text"
          value={text}
          {...FIELDS.addQuestion.text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (!text.trim()) setError("先写下孩子的问题，再贴上墙。");
              else add.mutate();
            }
          }}
          placeholder="比如：为什么月亮跟着我们走？"
          className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          disabled={add.isPending}
          onClick={() => {
            if (!text.trim()) setError("先写下孩子的问题，再贴上墙。");
            else add.mutate();
          }}
          className="shrink-0 rounded-xl bg-[var(--coral)] px-4 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {add.isPending ? "贴上墙…" : "贴上墙"}
        </button>
      </div>
      {error && <p className="mt-1.5 text-sm text-[var(--coral)]">{error}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="问题分类">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={`rounded-full px-3 py-1 text-sm ${
              category === c
                ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                : "bg-[var(--bg)] text-[var(--dim)] border border-[var(--border)]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
          谁问的
          <input
            aria-label="谁问的（孩子的名字或称呼）"
            value={askedBy}
            {...FIELDS.addQuestion.askedBy}
            onChange={(e) => setAskedBy(e.target.value)}
            placeholder="选填"
            className="w-24 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </label>
        <div className="flex items-center gap-1" role="group" aria-label="好奇程度">
          <span className="text-sm text-[var(--dim)]">好奇程度</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`好奇程度 ${n} 星`}
              aria-pressed={curiosity === n}
              onClick={() => setCuriosity(n)}
              className={`px-0.5 text-xl leading-none ${n <= curiosity ? "text-[var(--sun)]" : "text-[var(--border)]"}`}
            >
              ★
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 border-t border-dashed border-[var(--border)] pt-2.5">
        <span className="text-xs text-[var(--dim)]">没灵感？点一句示例填进来改一改：</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {INSPIRATIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setText(s)}
              className="rounded-full bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--dim)] border border-[var(--border)]"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- 疑问墙 ---------- */

function QuestionWall({
  questions,
  onChanged,
  onPlan,
}: {
  questions: Question[];
  onChanged: () => void;
  onPlan: () => void;
}) {
  const [filter, setFilter] = useState<"all" | Question["status"]>("all");
  const [planningId, setPlanningId] = useState<number | null>(null);
  const shown = useMemo(
    () =>
      [...questions]
        .filter((q) => filter === "all" || q.status === filter)
        .sort((a, b) => b.curiosity - a.curiosity || b.id - a.id),
    [questions, filter],
  );

  if (questions.length === 0) {
    return (
      <EmptyState
        title="疑问墙还空着"
        body="孩子下次问「为什么」的时候，把原话记在上面贴上墙——不用急着回答，周末一起探究。"
      />
    );
  }

  return (
    <section aria-label="疑问墙" className="mt-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="按状态筛选疑问">
        {(
          [
            ["all", "全部"],
            ["waiting", "待探究"],
            ["planned", "已排进周末"],
            ["exploring", "探究中"],
            ["done", "已回顾"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-3 py-1 text-sm ${
              filter === key
                ? "bg-[var(--text)] font-semibold text-[var(--bg)]"
                : "bg-[var(--surface)] text-[var(--dim)] border border-[var(--border)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="py-8 text-center text-[var(--dim)]">这个状态下还没有问题。</p>}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {shown.map((q, i) => (
          <QuestionNote
            key={q.id}
            q={q}
            noteClass={NOTE_CLASSES[q.id % NOTE_CLASSES.length] ?? "note-yellow"}
            tilt={i % 2 === 0 ? "-rotate-[0.6deg]" : "rotate-[0.6deg]"}
            planning={planningId === q.id}
            onTogglePlan={() => setPlanningId(planningId === q.id ? null : q.id)}
            onChanged={onChanged}
            onPlanned={() => {
              setPlanningId(null);
              onChanged();
              onPlan();
            }}
          />
        ))}
      </div>
    </section>
  );
}

function QuestionNote({
  q,
  noteClass,
  tilt,
  planning,
  onTogglePlan,
  onChanged,
  onPlanned,
}: {
  q: Question;
  noteClass: string;
  tilt: string;
  planning: boolean;
  onTogglePlan: () => void;
  onChanged: () => void;
  onPlanned: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(q.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const update = useMutation({
    mutationFn: (patch: Parameters<typeof api.updateQuestion>[0]) => api.updateQuestion(patch),
    onSuccess: onChanged,
  });
  const del = useMutation({
    mutationFn: () => api.deleteQuestion({ id: q.id }),
    onSuccess: onChanged,
  });

  return (
    <article className={`${noteClass} ${tilt} relative rounded-md p-4 pt-5 shadow-md`}>
      <span aria-hidden className="absolute -top-2 left-1/2 h-5 w-16 -translate-x-1/2 rotate-[-2deg] rounded-sm bg-white/50 shadow-sm" />
      {editing ? (
        <div>
          <label className="sr-only" htmlFor={`edit-q-${q.id}`}>修改问题</label>
          <textarea
            id={`edit-q-${q.id}`}
            value={draft}
            {...FIELDS.updateQuestion.text}
            rows={2}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full rounded-lg bg-white/70 px-2 py-1.5 text-base text-slate-800 outline-none"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={!draft.trim() || update.isPending}
              onClick={() =>
                update.mutate(
                  { id: q.id, text: draft.trim() },
                  { onSuccess: () => setEditing(false) },
                )
              }
              className="rounded-full bg-slate-800 px-3 py-1 text-sm font-semibold text-white disabled:opacity-50"
            >
              保存
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-full bg-white/60 px-3 py-1 text-sm">
              取消
            </button>
          </div>
        </div>
      ) : (
        <p className="font-hand text-lg leading-snug">{q.text}</p>
      )}

      <p className="mt-2 text-xs opacity-75">
        {q.category} · {fmtDate(q.createdAt)}记下
        {q.askedBy && ` · ${q.askedBy}问的`}
        <span aria-label={`好奇程度 ${q.curiosity} 星`} className="ml-1">
          {"★".repeat(q.curiosity)}
          <span className="opacity-40">{"★".repeat(5 - q.curiosity)}</span>
        </span>
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-white/60 px-2.5 py-1 text-xs font-semibold">{Q_STATUS[q.status]}</span>
        {q.status !== "done" && (
          <button
            type="button"
            onClick={onTogglePlan}
            aria-expanded={planning}
            className="rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white"
          >
            {planning ? "收起" : "变成周末探究"}
          </button>
        )}
        <button type="button" onClick={() => { setDraft(q.text); setEditing(true); }} className="rounded-full bg-white/60 px-3 py-1.5 text-sm">
          改一改
        </button>
        {q.status === "done" ? (
          <button
            type="button"
            onClick={() => update.mutate({ id: q.id, status: "waiting" })}
            className="rounded-full bg-white/60 px-3 py-1.5 text-sm"
          >
            再探究一次
          </button>
        ) : (
          <button
            type="button"
            onClick={() => update.mutate({ id: q.id, status: "done" })}
            className="rounded-full bg-white/60 px-3 py-1.5 text-sm"
          >
            标为已回顾
          </button>
        )}
        {confirmDelete ? (
          <>
            <button type="button" onClick={() => del.mutate()} className="rounded-full bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">
              确认撕掉
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full bg-white/60 px-3 py-1.5 text-sm">
              留着
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-full bg-white/40 px-3 py-1.5 text-sm opacity-80">
            撕掉
          </button>
        )}
      </div>

      {planning && (
        <ExplorationForm question={q} onSaved={onPlanned} onCancel={onTogglePlan} />
      )}
    </article>
  );
}

/* ---------- 探究计划表单 ---------- */

function ExplorationForm({
  question,
  existing,
  onSaved,
  onCancel,
}: {
  question?: Question;
  existing?: Exploration;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(existing?.title ?? "");
  const [date, setDate] = useState(existing?.plannedDate ?? nextSaturday());
  const [duration, setDuration] = useState(existing?.durationMin ? String(existing.durationMin) : "30");
  const [materials, setMaterials] = useState(existing?.materials ?? "");
  const [stepsText, setStepsText] = useState(
    existing ? existing.steps.map((s) => s.text).join("\n") : "",
  );
  const [safety, setSafety] = useState(existing?.safety ?? "");
  const [error, setError] = useState("");

  const suggest = useMutation({
    mutationFn: () =>
      api.suggestExploration({ questionText: question?.text ?? title, category: question?.category ?? "" }),
    onSuccess: (s) => {
      setTitle(s.title);
      setDuration(String(s.durationMin));
      setMaterials(s.materials);
      setStepsText(s.steps.join("\n"));
      setSafety(s.safety);
      setError("");
    },
    onError: (e) => setError(`没想出来：${e instanceof Error ? e.message : String(e)}，可以自己写。`),
  });

  const save = useMutation({
    mutationFn: async () => {
      const steps = stepsText
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => {
          const prev = existing?.steps.find((s) => s.text === t);
          return { text: t, done: prev?.done ?? false };
        });
      const payload = {
        title: title.trim(),
        plannedDate: date || null,
        durationMin: duration ? Number(duration) : null,
        materials: materials.trim(),
        steps,
        safety: safety.trim(),
      };
      if (existing) return await api.updateExploration({ id: existing.id, ...payload });
      return await api.addExploration({ questionId: question?.id ?? null, ...payload });
    },
    onSuccess: onSaved,
    onError: (e) => setError(`没存上：${e instanceof Error ? e.message : String(e)}`),
  });

  const inputCls =
    "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]";

  return (
    <form
      className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-[var(--text)] shadow-inner"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) setError("先给探究游戏起个名字。");
        else save.mutate();
      }}
    >
      {question && (
        <button
          type="button"
          disabled={suggest.isPending}
          onClick={() => suggest.mutate()}
          className="mb-3 w-full rounded-xl border-2 border-dashed border-[var(--accent)] px-3 py-2.5 font-semibold text-[var(--accent)] disabled:opacity-50"
        >
          {suggest.isPending ? "正在想游戏…" : "帮我想个探究游戏（想好后你再改）"}
        </button>
      )}
      <label className="block text-sm font-medium">
        游戏名字
        <input aria-label="游戏名字" value={title} {...FIELDS.addExploration.title} onChange={(e) => setTitle(e.target.value)} placeholder="比如：月亮追踪大作战" className={`${inputCls} mt-1`} />
      </label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="block text-sm font-medium">
          哪天玩
          <input aria-label="探究日期" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-sm font-medium">
          大约几分钟
          <input aria-label="预计时长（分钟）" type="number" {...FIELDS.addExploration.durationMin} value={duration} onChange={(e) => setDuration(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      </div>
      <label className="mt-2 block text-sm font-medium">
        要准备的材料
        <textarea aria-label="要准备的材料" value={materials} {...FIELDS.addExploration.materials} rows={2} onChange={(e) => setMaterials(e.target.value)} placeholder="手电筒、纸、彩笔…" className={`${inputCls} mt-1`} />
      </label>
      <label className="mt-2 block text-sm font-medium">
        探究步骤（一行一步）
        <textarea aria-label="探究步骤，一行一步" value={stepsText} rows={5} onChange={(e) => setStepsText(e.target.value)} placeholder={"先猜一猜会发生什么\n动手试一试\n把看到的画下来\n说说和猜的一不一样"} className={`${inputCls} mt-1`} />
      </label>
      <label className="mt-2 block text-sm font-medium">
        安全提醒
        <input aria-label="安全提醒" value={safety} {...FIELDS.addExploration.safety} onChange={(e) => setSafety(e.target.value)} placeholder="选填" className={`${inputCls} mt-1`} />
      </label>
      {error && <p className="mt-2 text-sm text-[var(--coral)]">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={save.isPending} className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50">
          {save.isPending ? "保存中…" : existing ? "保存修改" : "排进周末"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-[var(--border)] px-4 py-2.5">
          取消
        </button>
      </div>
    </form>
  );
}

/* ---------- 周末探究列表 ---------- */

function PlanList({
  explorations,
  questions,
  records,
  onChanged,
  onGoRecords,
}: {
  explorations: Exploration[];
  questions: Question[];
  records: RecordItem[];
  onChanged: () => void;
  onGoRecords: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const sorted = [...explorations].sort((a, b) => {
    const rank = (e: Exploration) => (e.status === "done" ? 2 : e.status === "doing" ? 0 : 1);
    return rank(a) - rank(b) || (a.plannedDate ?? "9999").localeCompare(b.plannedDate ?? "9999");
  });

  return (
    <section aria-label="周末探究计划" className="mt-4">
      {!creating && (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="w-full rounded-[var(--radius)] border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] px-4 py-3 font-semibold text-[var(--accent)]"
        >
          + 不靠疑问，自己排一个探究游戏
        </button>
      )}
      {creating && (
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-1 shadow-sm">
          <ExplorationForm
            onSaved={() => {
              setCreating(false);
              onChanged();
            }}
            onCancel={() => setCreating(false)}
          />
        </div>
      )}

      {explorations.length === 0 && !creating && (
        <EmptyState
          title="周末还没有安排"
          body="去疑问墙挑一个孩子最想知道的问题，点「变成周末探究」，就能排成一个小游戏。"
        />
      )}

      <div className="mt-4 space-y-3">
        {sorted.map((e) => (
          <PlanCard
            key={e.id}
            e={e}
            question={questions.find((q) => q.id === e.questionId)}
            recordCount={records.filter((r) => r.explorationId === e.id).length}
            onChanged={onChanged}
            onGoRecords={onGoRecords}
          />
        ))}
      </div>
    </section>
  );
}

function PlanCard({
  e,
  question,
  recordCount,
  onChanged,
  onGoRecords,
}: {
  e: Exploration;
  question?: Question;
  recordCount: number;
  onChanged: () => void;
  onGoRecords: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const update = useMutation({
    mutationFn: (patch: Parameters<typeof api.updateExploration>[0]) => api.updateExploration(patch),
    onSuccess: onChanged,
  });
  const del = useMutation({
    mutationFn: () => api.deleteExploration({ id: e.id }),
    onSuccess: onChanged,
  });
  const doneSteps = e.steps.filter((s) => s.done).length;

  return (
    <article className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-hand text-xl leading-snug">{e.title}</h3>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            e.status === "done"
              ? "bg-emerald-100 text-emerald-800"
              : e.status === "doing"
                ? "bg-orange-100 text-orange-800"
                : "bg-blue-100 text-blue-800"
          }`}
        >
          {E_STATUS[e.status]}
        </span>
      </div>
      {question && <p className="mt-1 text-sm text-[var(--dim)]">来自疑问：{question.text}</p>}
      <p className="mt-1 text-sm text-[var(--dim)]">
        {e.plannedDate ? fmtPlanned(e.plannedDate) : "还没定日子"}
        {e.durationMin ? ` · 约 ${e.durationMin} 分钟` : ""}
        {recordCount > 0 ? ` · 已收藏 ${recordCount} 条` : ""}
      </p>
      {e.materials && (
        <p className="mt-2 text-sm">
          <span className="font-semibold">材料：</span>
          {e.materials}
        </p>
      )}

      {e.steps.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-semibold">
            探究步骤 <span className="font-normal text-[var(--dim)]">（{doneSteps}/{e.steps.length}）</span>
          </p>
          <ul className="mt-1.5 space-y-1">
            {e.steps.map((s, i) => (
              <li key={`${i}-${s.text}`}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--bg)]">
                  <input
                    type="checkbox"
                    checked={s.done}
                    aria-label={`步骤：${s.text}`}
                    onChange={() =>
                      update.mutate({
                        id: e.id,
                        steps: e.steps.map((x, j) => (j === i ? { ...x, done: !x.done } : x)),
                      })
                    }
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
                  />
                  <span className={s.done ? "text-[var(--dim)] line-through" : ""}>{s.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {e.safety && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">安全提醒：{e.safety}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {e.status === "planned" && (
          <button type="button" onClick={() => update.mutate({ id: e.id, status: "doing" })} className="rounded-full bg-[var(--coral)] px-4 py-2 text-sm font-semibold text-white">
            开始探究
          </button>
        )}
        {e.status === "doing" && (
          <button type="button" onClick={() => update.mutate({ id: e.id, status: "done" })} className="rounded-full bg-[var(--mint)] px-4 py-2 text-sm font-semibold text-white">
            探究完成
          </button>
        )}
        {e.status === "done" && (
          <button type="button" onClick={() => update.mutate({ id: e.id, status: "planned" })} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
            再玩一次
          </button>
        )}
        <button type="button" onClick={onGoRecords} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
          收藏过程 / 作品
        </button>
        <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
          {editing ? "收起" : "改一改"}
        </button>
        {confirmDelete ? (
          <>
            <button type="button" onClick={() => del.mutate()} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white">
              确认删掉
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm">
              留着
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-full px-3 py-2 text-sm text-[var(--dim)]">
            删掉
          </button>
        )}
      </div>

      {editing && (
        <ExplorationForm
          existing={e}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </article>
  );
}

/* ---------- 回顾收藏 ---------- */

function RecordList({
  records,
  explorations,
  onChanged,
}: {
  records: RecordItem[];
  explorations: Exploration[];
  onChanged: () => void;
}) {
  const [kind, setKind] = useState<RecordItem["kind"]>("process");
  const [explorationId, setExplorationId] = useState<string>("");
  const [content, setContent] = useState("");
  const [image, setImage] = useState<{ dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const add = useMutation({
    mutationFn: () =>
      api.addRecord({
        explorationId: explorationId ? Number(explorationId) : null,
        kind,
        content: content.trim(),
        image,
      }),
    onSuccess: () => {
      setContent("");
      setImage(null);
      setPreview(null);
      setError("");
      if (fileRef.current) fileRef.current.value = "";
      onChanged();
    },
    onError: (e) => setError(`没收藏上：${e instanceof Error ? e.message : String(e)}`),
  });

  const onFile = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setError("这张图格式不支持，换一张 JPG 或 PNG 试试。");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("照片太大了（超过 8MB），换一张小一点的。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setPreview(url);
      setImage({
        dataBase64: url.split(",")[1] ?? "",
        mimeType: file.type as (typeof allowed)[number],
      });
      setError("");
    };
    reader.readAsDataURL(file);
  };

  return (
    <section aria-label="回顾收藏" className="mt-4">
      <form
        className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          if (!content.trim() && !image) setError("写点什么，或者加一张照片再收藏。");
          else add.mutate();
        }}
      >
        <h3 className="font-hand text-lg">收藏这一刻</h3>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="记录类型">
          {(Object.keys(KIND_LABEL) as RecordItem["kind"][]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                kind === k
                  ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                  : "bg-[var(--bg)] text-[var(--dim)] border border-[var(--border)]"
              }`}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {explorations.length > 0 && (
          <label className="mt-3 block text-sm font-medium">
            属于哪次探究
            <select
              aria-label="属于哪次探究"
              value={explorationId}
              onChange={(e) => setExplorationId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-sm outline-none focus:border-[var(--accent)]"
            >
              <option value="">不关联，单独收藏</option>
              {explorations.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="mt-3 block text-sm font-medium">
          {kind === "quote" ? "孩子原话" : kind === "finding" ? "发现了什么" : "记一笔"}
          <textarea
            aria-label="收藏内容"
            value={content}
            {...FIELDS.addRecord.content}
            rows={3}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              kind === "quote"
                ? "比如：「月亮不是跟着我们，是它太远啦！」"
                : kind === "work"
                  ? "给作品起个名字，写写它是怎么来的…"
                  : "探究中发生了什么、孩子试了什么…"
            }
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
        </label>
        <div className="mt-2 flex items-center gap-2">
          <label className="cursor-pointer rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium">
            {image ? "换一张照片" : "加一张照片（作品/过程）"}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={onFile} className="sr-only" aria-label="上传照片" />
          </label>
          {preview && (
            <>
              <img src={preview} alt="待收藏的照片预览" className="h-12 w-12 rounded-lg object-cover" />
              <button
                type="button"
                onClick={() => {
                  setImage(null);
                  setPreview(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="text-sm text-[var(--dim)]"
              >
                去掉照片
              </button>
            </>
          )}
        </div>
        {error && <p className="mt-2 text-sm text-[var(--coral)]">{error}</p>}
        <button type="submit" disabled={add.isPending} className="mt-3 w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50">
          {add.isPending ? "收藏中…" : "收藏起来"}
        </button>
      </form>

      {records.length === 0 ? (
        <EmptyState title="还没有收藏" body="探究的时候拍下过程、留住作品，再把孩子蹦出的金句记下来——过段时间翻回来，就是一本成长手帐。" />
      ) : (
        <ol className="relative mt-6 space-y-3 border-l-2 border-dashed border-[var(--border)] pl-5">
          {records.map((r) => (
            <RecordCard
              key={r.id}
              r={r}
              exploration={explorations.find((e) => e.id === r.explorationId)}
              onChanged={onChanged}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

function RecordCard({
  r,
  exploration,
  onChanged,
}: {
  r: RecordItem;
  exploration?: Exploration;
  onChanged: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteRecord({ id: r.id }),
    onSuccess: onChanged,
  });
  return (
    <li className="relative rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      <span aria-hidden className="absolute -left-[27px] top-5 h-3 w-3 rounded-full border-2 border-[var(--bg)] bg-[var(--coral)]" />
      <p className="text-xs text-[var(--dim)]">
        <span className="mr-2 rounded-full bg-[var(--bg)] px-2 py-0.5 font-semibold text-[var(--accent)]">{KIND_LABEL[r.kind]}</span>
        {fmtDate(r.createdAt)}
        {exploration && ` · ${exploration.title}`}
      </p>
      {r.imageUrl && (
        <img src={r.imageUrl} alt={r.content ? `收藏照片：${r.content}` : "收藏的探究照片"} className="mt-2 max-h-80 w-full rounded-xl object-cover" loading="lazy" />
      )}
      {r.content && (
        <p className={`mt-2 whitespace-pre-wrap ${r.kind === "quote" ? "font-hand text-lg leading-snug" : "text-[15px] leading-relaxed"}`}>
          {r.content}
        </p>
      )}
      <div className="mt-2 text-right">
        {confirmDelete ? (
          <>
            <button type="button" onClick={() => del.mutate()} className="rounded-full bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">
              确认删掉
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="ml-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm">
              留着
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="px-2 py-1 text-sm text-[var(--dim)]">
            删掉
          </button>
        )}
      </div>
    </li>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-6 rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] bg-[var(--surface)]/60 px-5 py-10 text-center">
      <p className="font-hand text-xl">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]">{body}</p>
    </div>
  );
}
