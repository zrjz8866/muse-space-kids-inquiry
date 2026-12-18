import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const questions = sqliteTable("questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  category: text("category").notNull().default("生活"),
  askedBy: text("asked_by").notNull().default(""),
  curiosity: integer("curiosity").notNull().default(3),
  status: text("status", { enum: ["waiting", "planned", "exploring", "done"] })
    .notNull()
    .default("waiting"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const explorations = sqliteTable("explorations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  questionId: integer("question_id"),
  title: text("title").notNull(),
  plannedDate: text("planned_date"),
  durationMin: integer("duration_min"),
  materials: text("materials").notNull().default(""),
  stepsJson: text("steps_json").notNull().default("[]"),
  safety: text("safety").notNull().default(""),
  status: text("status", { enum: ["planned", "doing", "done"] })
    .notNull()
    .default("planned"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  explorationId: integer("exploration_id"),
  kind: text("kind", { enum: ["process", "finding", "work", "quote"] })
    .notNull()
    .default("process"),
  content: text("content").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
