import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(40),
  qty: z.string().trim().max(30).default(""),
  category: z.string().trim().max(20).default("其他"),
});
type Ingredient = z.infer<typeof ingredientSchema>;

const recipeInput = z.object({
  name: z.string().trim().min(1, "菜名不能为空").max(60),
  category: z.string().trim().min(1).max(20),
  minutes: z.number().int().min(1).max(600),
  servings: z.number().int().min(1).max(20),
  ingredients: z.array(ingredientSchema).max(40),
  steps: z.string().max(4000).default(""),
  tags: z.string().max(120).default(""),
});

const recipeOut = z.object({
  id: z.number(),
  name: z.string(),
  category: z.string(),
  minutes: z.number(),
  servings: z.number(),
  ingredients: z.array(ingredientSchema),
  steps: z.string(),
  tags: z.string(),
  favorite: z.boolean(),
});

const mealEnum = z.enum(["breakfast", "lunch", "dinner"]);

function parseIngredients(raw: string): Ingredient[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = z.array(ingredientSchema).safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

function toRecipeOut(row: typeof schema.recipes.$inferSelect): z.infer<typeof recipeOut> {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    minutes: row.minutes,
    servings: row.servings,
    ingredients: parseIngredients(row.ingredients),
    steps: row.steps,
    tags: row.tags,
    favorite: row.favorite === 1,
  };
}

async function loadState(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [recipeRows, slotRows, fridgeRows, shoppingRows, settingRows] = await Promise.all([
    db.select().from(schema.recipes).orderBy(desc(schema.recipes.favorite), desc(schema.recipes.updatedAt)),
    db.select().from(schema.planSlots).orderBy(asc(schema.planSlots.day)),
    db.select().from(schema.fridgeItems).orderBy(asc(schema.fridgeItems.expiryDate), asc(schema.fridgeItems.id)),
    db.select().from(schema.shoppingItems).orderBy(asc(schema.shoppingItems.checked), asc(schema.shoppingItems.id)),
    db.select().from(schema.settings),
  ]);
  const peopleRaw = settingRows.find((s) => s.key === "people")?.value;
  const people = Math.min(12, Math.max(1, Number.parseInt(peopleRaw ?? "2", 10) || 2));
  const avoid = settingRows.find((s) => s.key === "avoid")?.value ?? "";
  return {
    recipes: recipeRows.map(toRecipeOut),
    slots: slotRows.map((s) => ({
      day: s.day,
      meal: s.meal,
      recipeId: s.recipeId,
      customName: s.customName,
      note: s.note,
    })),
    fridge: fridgeRows.map((f) => ({
      id: f.id,
      name: f.name,
      qty: f.qty,
      location: f.location,
      expiryDate: f.expiryDate,
    })),
    shopping: shoppingRows.map((s) => ({
      id: s.id,
      name: s.name,
      qty: s.qty,
      category: s.category,
      checked: s.checked === 1,
      source: s.source,
    })),
    people,
    avoid,
  };
}

const stateResponse = z.object({
  recipes: z.array(recipeOut),
  slots: z.array(
    z.object({
      day: z.number(),
      meal: mealEnum,
      recipeId: z.number().nullable(),
      customName: z.string(),
      note: z.string(),
    }),
  ),
  fridge: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      qty: z.string(),
      location: z.string(),
      expiryDate: z.string().nullable(),
    }),
  ),
  shopping: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      qty: z.string(),
      category: z.string(),
      checked: z.boolean(),
      source: z.string(),
    }),
  ),
  people: z.number(),
  avoid: z.string(),
});

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description: "读取本周菜单、菜谱、冰箱库存、购物清单与家庭设置。",
    request: z.object({}),
    response: stateResponse,
    handler: async (ctx): Promise<z.infer<typeof stateResponse>> => loadState(ctx),
  }),

  saveRecipe: defineAction({
    description: "新建或更新一道菜谱（含食材、步骤、耗时与份量）。",
    request: recipeInput.extend({ id: z.number().int().positive().optional() }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        name: args.name,
        category: args.category,
        minutes: args.minutes,
        servings: args.servings,
        ingredients: JSON.stringify(args.ingredients),
        steps: args.steps,
        tags: args.tags,
        updatedAt: new Date(),
      };
      let id = args.id;
      if (id) {
        await db.update(schema.recipes).set(values).where(eq(schema.recipes.id, id));
      } else {
        const [row] = await db.insert(schema.recipes).values(values).returning({ id: schema.recipes.id });
        if (!row) throw new Error("菜谱保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteRecipe: defineAction({
    description: "删除一道菜谱，并清空菜单里引用它的格子。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.planSlots).where(eq(schema.planSlots.recipeId, args.id)),
        db.delete(schema.recipes).where(eq(schema.recipes.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "收藏或取消收藏一道菜谱。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.recipes).where(eq(schema.recipes.id, args.id));
      if (row) {
        await db
          .update(schema.recipes)
          .set({ favorite: row.favorite === 1 ? 0 : 1 })
          .where(eq(schema.recipes.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  importRecipes: defineAction({
    description: "把参考菜谱加入我的菜谱（按菜名去重），可同时把它们排进指定的一周格子。",
    request: z.object({
      recipes: z.array(recipeInput).min(1).max(30),
      assignments: z
        .array(
          z.object({
            day: z.number().int().min(0).max(6),
            meal: mealEnum,
            recipeIndex: z.number().int().min(0),
          }),
        )
        .max(21)
        .default([]),
    }),
    response: z.object({ imported: z.number(), placed: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.recipes);
      const byName = new Map(existing.map((r) => [r.name, r.id]));
      const ids: number[] = [];
      let imported = 0;
      for (const recipe of args.recipes) {
        const found = byName.get(recipe.name);
        if (found) {
          ids.push(found);
          continue;
        }
        const [row] = await db
          .insert(schema.recipes)
          .values({
            name: recipe.name,
            category: recipe.category,
            minutes: recipe.minutes,
            servings: recipe.servings,
            ingredients: JSON.stringify(recipe.ingredients),
            steps: recipe.steps,
            tags: recipe.tags,
          })
          .returning({ id: schema.recipes.id });
        if (!row) throw new Error("菜谱导入失败，请重试");
        byName.set(recipe.name, row.id);
        ids.push(row.id);
        imported += 1;
      }
      let placed = 0;
      for (const a of args.assignments) {
        const recipeId = ids[a.recipeIndex];
        if (!recipeId) continue;
        await db
          .insert(schema.planSlots)
          .values({ day: a.day, meal: a.meal, recipeId, customName: "", note: "" })
          .onConflictDoUpdate({
            target: [schema.planSlots.day, schema.planSlots.meal],
            set: { recipeId, customName: "" },
          });
        placed += 1;
      }
      ctx.invalidateQueries();
      return { imported, placed };
    },
  }),

  setSlot: defineAction({
    description: "把一道菜（菜谱或手写菜名）排进某天某一餐。",
    request: z.object({
      day: z.number().int().min(0).max(6),
      meal: mealEnum,
      recipeId: z.number().int().positive().nullable().default(null),
      customName: z.string().trim().max(60).default(""),
      note: z.string().trim().max(80).default(""),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.planSlots)
        .values({
          day: args.day,
          meal: args.meal,
          recipeId: args.recipeId,
          customName: args.recipeId ? "" : args.customName,
          note: args.note,
        })
        .onConflictDoUpdate({
          target: [schema.planSlots.day, schema.planSlots.meal],
          set: {
            recipeId: args.recipeId,
            customName: args.recipeId ? "" : args.customName,
            note: args.note,
          },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearSlot: defineAction({
    description: "清空某天某一餐的排菜。",
    request: z.object({ day: z.number().int().min(0).max(6), meal: mealEnum }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.planSlots).where(eq(schema.planSlots.day, args.day));
      const target = rows.find((r) => r.meal === args.meal);
      if (target) await db.delete(schema.planSlots).where(eq(schema.planSlots.id, target.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearWeek: defineAction({
    description: "清空整周排菜（菜谱、冰箱和购物清单不受影响）。",
    request: z.object({}),
    response: okResponse,
    handler: async (ctx): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.planSlots);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveFridgeItem: defineAction({
    description: "新建或更新一条冰箱库存（含数量、存放位置与到期日）。",
    request: z.object({
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1, "食材名不能为空").max(40),
      qty: z.string().trim().max(30).default(""),
      location: z.enum(["冷藏", "冷冻", "常温"]),
      expiryDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "到期日格式不对")
        .nullable()
        .default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { name: args.name, qty: args.qty, location: args.location, expiryDate: args.expiryDate };
      let id = args.id;
      if (id) {
        await db.update(schema.fridgeItems).set(values).where(eq(schema.fridgeItems.id, id));
      } else {
        const [row] = await db.insert(schema.fridgeItems).values(values).returning({ id: schema.fridgeItems.id });
        if (!row) throw new Error("库存保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteFridgeItem: defineAction({
    description: "删除一条冰箱库存（吃完了或扔掉了）。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.fridgeItems).where(eq(schema.fridgeItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveShoppingItem: defineAction({
    description: "手动添加或修改一条购物清单条目。",
    request: z.object({
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1, "名称不能为空").max(40),
      qty: z.string().trim().max(30).default(""),
      category: z.string().trim().min(1).max(20),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { name: args.name, qty: args.qty, category: args.category };
      let id = args.id;
      if (id) {
        await db.update(schema.shoppingItems).set(values).where(eq(schema.shoppingItems.id, id));
      } else {
        const [row] = await db
          .insert(schema.shoppingItems)
          .values({ ...values, source: "手动" })
          .returning({ id: schema.shoppingItems.id });
        if (!row) throw new Error("购物条目保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  toggleShoppingItem: defineAction({
    description: "勾选或取消勾选一条购物条目（买到了）。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.shoppingItems).where(eq(schema.shoppingItems.id, args.id));
      if (row) {
        await db
          .update(schema.shoppingItems)
          .set({ checked: row.checked === 1 ? 0 : 1 })
          .where(eq(schema.shoppingItems.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteShoppingItem: defineAction({
    description: "删除一条购物清单条目。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.shoppingItems).where(eq(schema.shoppingItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearCheckedShopping: defineAction({
    description: "清除购物清单里所有已买到的条目。",
    request: z.object({}),
    response: z.object({ removed: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.shoppingItems).where(eq(schema.shoppingItems.checked, 1));
      await db.delete(schema.shoppingItems).where(eq(schema.shoppingItems.checked, 1));
      ctx.invalidateQueries();
      return { removed: rows.length };
    },
  }),

  generateShopping: defineAction({
    description: "根据本周菜单汇总食材生成购物清单，冰箱里已有的和清单上未买的会自动跳过。",
    request: z.object({}),
    response: z.object({
      added: z.number(),
      skippedInFridge: z.array(z.string()),
      plannedMeals: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [slots, recipeRows, fridgeRows, shoppingRows] = await Promise.all([
        db.select().from(schema.planSlots),
        db.select().from(schema.recipes),
        db.select().from(schema.fridgeItems),
        db.select().from(schema.shoppingItems),
      ]);
      const recipeById = new Map(recipeRows.map((r) => [r.id, r]));
      const fridgeNames = new Set(fridgeRows.map((f) => f.name.trim()));
      const pendingNames = new Set(shoppingRows.filter((s) => s.checked === 0).map((s) => s.name.trim()));

      const wanted = new Map<string, { qtyParts: string[]; category: string; from: string[] }>();
      let plannedMeals = 0;
      for (const slot of slots) {
        if (!slot.recipeId) continue;
        const recipe = recipeById.get(slot.recipeId);
        if (!recipe) continue;
        plannedMeals += 1;
        for (const ing of parseIngredients(recipe.ingredients)) {
          const entry = wanted.get(ing.name) ?? { qtyParts: [], category: ing.category, from: [] };
          if (ing.qty) entry.qtyParts.push(ing.qty);
          if (!entry.from.includes(recipe.name)) entry.from.push(recipe.name);
          wanted.set(ing.name, entry);
        }
      }

      const skippedInFridge: string[] = [];
      let added = 0;
      for (const [name, entry] of wanted) {
        if (fridgeNames.has(name)) {
          skippedInFridge.push(name);
          continue;
        }
        if (pendingNames.has(name)) continue;
        await db.insert(schema.shoppingItems).values({
          name,
          qty: entry.qtyParts.join(" + "),
          category: entry.category || "其他",
          source: entry.from.slice(0, 2).join("、"),
        });
        added += 1;
      }
      ctx.invalidateQueries();
      return { added, skippedInFridge, plannedMeals };
    },
  }),

  updateSettings: defineAction({
    description: "更新家庭设置：吃饭人数与忌口备注。",
    request: z.object({
      people: z.number().int().min(1).max(12),
      avoid: z.string().trim().max(120).default(""),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db
          .insert(schema.settings)
          .values({ key: "people", value: String(args.people) })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: String(args.people) } }),
        db
          .insert(schema.settings)
          .values({ key: "avoid", value: args.avoid })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: args.avoid } }),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
