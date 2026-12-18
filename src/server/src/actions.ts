import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const questionStatus = z.enum(["waiting", "planned", "exploring", "done"]);
const explorationStatus = z.enum(["planned", "doing", "done"]);
const recordKind = z.enum(["process", "finding", "work", "quote"]);
const stepSchema = z.object({ text: z.string().max(200), done: z.boolean() });

const questionOut = z.object({
  id: z.number(),
  text: z.string(),
  category: z.string(),
  askedBy: z.string(),
  curiosity: z.number(),
  status: questionStatus,
  createdAt: z.string(),
});
const explorationOut = z.object({
  id: z.number(),
  questionId: z.number().nullable(),
  title: z.string(),
  plannedDate: z.string().nullable(),
  durationMin: z.number().nullable(),
  materials: z.string(),
  steps: z.array(stepSchema),
  safety: z.string(),
  status: explorationStatus,
  createdAt: z.string(),
});
const recordOut = z.object({
  id: z.number(),
  explorationId: z.number().nullable(),
  kind: recordKind,
  content: z.string(),
  imageUrl: z.string().nullable(),
  createdAt: z.string(),
});

function parseSteps(json: string): { text: string; done: boolean }[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is { text: string; done: boolean } =>
          typeof s === "object" && s !== null && typeof (s as { text?: unknown }).text === "string",
      )
      .map((s) => ({ text: s.text, done: s.done === true }));
  } catch {
    return [];
  }
}

export const Actions = {
  getState: defineAction({
    description: "读取全部疑问、周末探究计划和收藏记录。",
    request: z.object({}),
    response: z.object({
      questions: z.array(questionOut),
      explorations: z.array(explorationOut),
      records: z.array(recordOut),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [qs, exs, recs] = await Promise.all([
        db.select().from(schema.questions).orderBy(desc(schema.questions.id)),
        db.select().from(schema.explorations).orderBy(desc(schema.explorations.id)),
        db.select().from(schema.records).orderBy(desc(schema.records.id)),
      ]);
      const records = await Promise.all(
        recs.map(async (r) => ({
          id: r.id,
          explorationId: r.explorationId,
          kind: r.kind,
          content: r.content,
          imageUrl: r.imageBlobKey ? await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null) : null,
          createdAt: r.createdAt.toISOString(),
        })),
      );
      return {
        questions: qs.map((q) => ({
          id: q.id,
          text: q.text,
          category: q.category,
          askedBy: q.askedBy,
          curiosity: q.curiosity,
          status: q.status,
          createdAt: q.createdAt.toISOString(),
        })),
        explorations: exs.map((e) => ({
          id: e.id,
          questionId: e.questionId,
          title: e.title,
          plannedDate: e.plannedDate,
          durationMin: e.durationMin,
          materials: e.materials,
          steps: parseSteps(e.stepsJson),
          safety: e.safety,
          status: e.status,
          createdAt: e.createdAt.toISOString(),
        })),
        records,
      };
    },
  }),

  addQuestion: defineAction({
    description: "记下孩子刚问的一个小疑问。",
    request: z.object({
      text: z.string().trim().min(1, "先写下孩子的问题").max(200),
      category: z.string().trim().min(1).max(20).default("生活"),
      askedBy: z.string().trim().max(20).default(""),
      curiosity: z.number().int().min(1).max(5).default(3),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.questions)
        .values({
          text: args.text,
          category: args.category,
          askedBy: args.askedBy,
          curiosity: args.curiosity,
        })
        .returning();
      if (!row) throw new Error("没记上，再试一次");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateQuestion: defineAction({
    description: "修改疑问的文字、分类、好奇程度或状态。",
    request: z.object({
      id: z.number().int().positive(),
      text: z.string().trim().min(1).max(200).optional(),
      category: z.string().trim().min(1).max(20).optional(),
      askedBy: z.string().trim().max(20).optional(),
      curiosity: z.number().int().min(1).max(5).optional(),
      status: questionStatus.optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...patch } = args;
      await db.update(schema.questions).set(patch).where(eq(schema.questions.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteQuestion: defineAction({
    description: "删掉一条疑问（关联的探究计划保留，只解除关联）。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.explorations)
        .set({ questionId: null })
        .where(eq(schema.explorations.questionId, args.id));
      await db.delete(schema.questions).where(eq(schema.questions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  suggestExploration: defineAction({
    description: "根据孩子的问题，生成一个周末探究游戏的建议（标题、材料、步骤、安全提醒），供家长改好再保存。",
    request: z.object({
      questionText: z.string().trim().min(1).max(200),
      category: z.string().trim().max(20).default(""),
    }),
    response: z.object({
      title: z.string(),
      durationMin: z.number(),
      materials: z.string(),
      steps: z.array(z.string()),
      safety: z.string(),
    }),
    async handler(ctx, args) {
      const result = await ctx.inference.complete(
        `孩子问了一个问题：「${args.questionText}」${args.category ? `（分类：${args.category}）` : ""}。请为家长设计一个周末在家或小区里就能做的亲子探究小游戏，让孩子通过亲手观察、动手试、记录发现来自己接近答案，而不是直接讲道理。要求：材料都是家里常见或容易买到的；步骤 4-6 步，每步一句话、孩子能参与；总时长 20-60 分钟；安全提醒具体。全部用简体中文。`,
        {
          schema: z.object({
            title: z.string().describe("游戏标题，简短有趣，不超过20字"),
            durationMin: z.number().int().min(10).max(120).describe("预计时长（分钟）"),
            materials: z.string().describe("材料清单，用顿号或换行分隔"),
            steps: z.array(z.string()).min(3).max(8).describe("探究步骤，每步一句话"),
            safety: z.string().describe("安全提醒，一两句"),
          }),
        },
      );
      return result;
    },
  }),

  addExploration: defineAction({
    description: "把一个疑问（或独立想法）存成周末探究计划，并把关联疑问标为已计划。",
    request: z.object({
      questionId: z.number().int().positive().nullable().default(null),
      title: z.string().trim().min(1, "给探究游戏起个名字").max(80),
      plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
      durationMin: z.number().int().min(5).max(600).nullable().default(null),
      materials: z.string().max(500).default(""),
      steps: z.array(stepSchema).max(20).default([]),
      safety: z.string().max(300).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.explorations)
        .values({
          questionId: args.questionId,
          title: args.title,
          plannedDate: args.plannedDate,
          durationMin: args.durationMin,
          materials: args.materials,
          stepsJson: JSON.stringify(args.steps),
          safety: args.safety,
        })
        .returning();
      if (!row) throw new Error("没存上，再试一次");
      if (args.questionId) {
        await db
          .update(schema.questions)
          .set({ status: "planned" })
          .where(eq(schema.questions.id, args.questionId));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateExploration: defineAction({
    description: "修改探究计划的标题、日期、材料、步骤（含勾选完成）或状态；标为完成时关联疑问同步完成。",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(80).optional(),
      plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      durationMin: z.number().int().min(5).max(600).nullable().optional(),
      materials: z.string().max(500).optional(),
      steps: z.array(stepSchema).max(20).optional(),
      safety: z.string().max(300).optional(),
      status: explorationStatus.optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, steps, ...rest } = args;
      await db
        .update(schema.explorations)
        .set({ ...rest, ...(steps ? { stepsJson: JSON.stringify(steps) } : {}) })
        .where(eq(schema.explorations.id, id));
      if (args.status === "done" || args.status === "doing") {
        const [ex] = await db
          .select()
          .from(schema.explorations)
          .where(eq(schema.explorations.id, id));
        if (ex?.questionId) {
          await db
            .update(schema.questions)
            .set({ status: args.status === "done" ? "done" : "exploring" })
            .where(eq(schema.questions.id, ex.questionId));
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteExploration: defineAction({
    description: "删掉一个探究计划（它的收藏记录保留，只解除关联）。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.records)
        .set({ explorationId: null })
        .where(eq(schema.records.explorationId, args.id));
      await db.delete(schema.explorations).where(eq(schema.explorations.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addRecord: defineAction({
    description: "收藏一条探究过程、发现、作品（可带照片）或孩子的话。",
    request: z.object({
      explorationId: z.number().int().positive().nullable().default(null),
      kind: recordKind.default("process"),
      content: z.string().trim().max(1000).default(""),
      image: z
        .object({
          dataBase64: z.string().min(1).max(12_000_000),
          mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
        })
        .nullable()
        .default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      if (!args.content && !args.image) {
        throw new Error("写点什么，或者加一张照片再收藏");
      }
      const db = ctx.db<typeof schema>();
      let imageBlobKey: string | null = null;
      if (args.image) {
        const ext = args.image.mimeType.split("/")[1] ?? "jpg";
        imageBlobKey = `records/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
        const bytes = Uint8Array.from(atob(args.image.dataBase64), (c) => c.charCodeAt(0));
        await ctx.blobs.put(imageBlobKey, bytes, { contentType: args.image.mimeType });
      }
      const [row] = await db
        .insert(schema.records)
        .values({
          explorationId: args.explorationId,
          kind: args.kind,
          content: args.content,
          imageBlobKey,
        })
        .returning();
      if (!row) throw new Error("没收藏上，再试一次");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteRecord: defineAction({
    description: "删掉一条收藏记录及其照片。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [rec] = await db.select().from(schema.records).where(eq(schema.records.id, args.id));
      if (rec?.imageBlobKey) {
        await ctx.blobs.delete(rec.imageBlobKey).catch(() => undefined);
      }
      await db.delete(schema.records).where(eq(schema.records.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
