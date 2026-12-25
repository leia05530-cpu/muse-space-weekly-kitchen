import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const recipes = sqliteTable("recipes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull().default("晚餐"),
  minutes: integer("minutes").notNull().default(30),
  servings: integer("servings").notNull().default(2),
  ingredients: text("ingredients").notNull().default("[]"),
  steps: text("steps").notNull().default(""),
  tags: text("tags").notNull().default(""),
  favorite: integer("favorite").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const planSlots = sqliteTable(
  "plan_slots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    day: integer("day").notNull(),
    meal: text("meal", { enum: ["breakfast", "lunch", "dinner"] }).notNull(),
    recipeId: integer("recipe_id"),
    customName: text("custom_name").notNull().default(""),
    note: text("note").notNull().default(""),
  },
  (t) => [uniqueIndex("plan_slots_day_meal").on(t.day, t.meal)],
);

export const fridgeItems = sqliteTable("fridge_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  qty: text("qty").notNull().default(""),
  location: text("location").notNull().default("冷藏"),
  expiryDate: text("expiry_date"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const shoppingItems = sqliteTable("shopping_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  qty: text("qty").notNull().default(""),
  category: text("category").notNull().default("其他"),
  checked: integer("checked").notNull().default(0),
  source: text("source").notNull().default("手动"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
