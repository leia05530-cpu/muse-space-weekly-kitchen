import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
  CalendarDays,
  ChefHat,
  Clock,
  Heart,
  Pencil,
  Plus,
  Refrigerator,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { STARTER_RECIPES, type StarterRecipe } from "./starter";
import heroUrl from "./assets/hero.webp";

setFailureNoticeText(() => "操作没成功，请检查网络后重试。");

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Recipe = State["recipes"][number];
type Meal = "breakfast" | "lunch" | "dinner";
type Tab = "menu" | "shopping" | "fridge" | "recipes";

const DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const MEALS: { key: Meal; label: string; category: string }[] = [
  { key: "breakfast", label: "早餐", category: "早餐" },
  { key: "lunch", label: "午餐", category: "午餐" },
  { key: "dinner", label: "晚餐", category: "晚餐" },
];
const SHOP_CATEGORIES = ["蔬菜", "肉类", "水产", "蛋奶", "豆制品", "主食干货", "调料", "其他"];
const RECIPE_CATEGORIES = ["早餐", "午餐", "晚餐", "汤羹", "凉菜", "主食", "甜点"];

function todayIndex(): number {
  return (new Date().getDay() + 6) % 7;
}

function daysLeft(expiryDate: string | null): number | null {
  if (!expiryDate) return null;
  const target = new Date(`${expiryDate}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function expiryLabel(expiryDate: string | null): { text: string; urgent: boolean } {
  const left = daysLeft(expiryDate);
  if (left === null) return { text: "没记到期日", urgent: false };
  if (left < 0) return { text: `已过期 ${-left} 天`, urgent: true };
  if (left === 0) return { text: "今天到期，先吃它", urgent: true };
  if (left === 1) return { text: "明天到期", urgent: true };
  if (left <= 3) return { text: `还剩 ${left} 天`, urgent: true };
  return { text: `还剩 ${left} 天`, urgent: false };
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<Tab>("menu");
  const [notice, setNotice] = useState("");
  const [picker, setPicker] = useState<{ day: number; meal: Meal } | null>(null);
  const [recipeForm, setRecipeForm] = useState<Recipe | "new" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const onError = () => setNotice("操作没成功，请重试。");

  const setSlot = useMutation({
    mutationFn: (args: { day: number; meal: Meal; recipeId: number | null; customName: string }) =>
      api.setSlot({ ...args, note: "" }),
    onSuccess: () => {
      setPicker(null);
      invalidate();
    },
    onError,
  });
  const clearSlot = useMutation({
    mutationFn: (args: { day: number; meal: Meal }) => api.clearSlot(args),
    onSuccess: () => {
      setPicker(null);
      invalidate();
    },
    onError,
  });
  const clearWeek = useMutation({
    mutationFn: () => api.clearWeek({}),
    onSuccess: () => {
      setConfirmClear(false);
      setNotice("本周菜单已清空，可以重新排了。");
      invalidate();
    },
    onError,
  });
  const importRecipes = useMutation({
    mutationFn: (args: {
      recipes: StarterRecipe[];
      assignments: { day: number; meal: Meal; recipeIndex: number }[];
    }) => api.importRecipes(args),
    onSuccess: (result) => {
      setNotice(
        result.placed > 0
          ? `已补齐 ${result.placed} 餐，${result.imported} 道新菜进了你的菜谱。`
          : `已加入菜谱。`,
      );
      invalidate();
    },
    onError,
  });
  const generateShopping = useMutation({
    mutationFn: () => api.generateShopping({}),
    onSuccess: (result) => {
      if (result.plannedMeals === 0) {
        setNotice("菜单里还没有从菜谱排的菜，先排几餐再生成购物清单。");
        return;
      }
      const skipped =
        result.skippedInFridge.length > 0 ? `冰箱里已有的 ${result.skippedInFridge.join("、")} 没重复加。` : "";
      setNotice(`购物清单新增 ${result.added} 样。${skipped}`);
      setTab("shopping");
      invalidate();
    },
    onError,
  });

  const data = state.data;
  const slotMap = useMemo(() => {
    const map = new Map<string, State["slots"][number]>();
    for (const s of data?.slots ?? []) map.set(`${s.day}-${s.meal}`, s);
    return map;
  }, [data]);
  const recipeById = useMemo(() => new Map((data?.recipes ?? []).map((r) => [r.id, r])), [data]);

  const plannedCount = (data?.slots ?? []).filter((s) => s.recipeId || s.customName).length;
  const urgentFridge = (data?.fridge ?? []).filter((f) => expiryLabel(f.expiryDate).urgent);
  const pendingShopping = (data?.shopping ?? []).filter((s) => !s.checked).length;

  function fillEmptySlots() {
    if (!data) return;
    const usedNames = new Set<string>();
    for (const s of data.slots) {
      const r = s.recipeId ? recipeById.get(s.recipeId) : undefined;
      if (r) usedNames.add(r.name);
      if (s.customName) usedNames.add(s.customName);
    }
    const chosen: StarterRecipe[] = [];
    const assignments: { day: number; meal: Meal; recipeIndex: number }[] = [];
    const counters: Record<string, number> = {};
    for (let day = 0; day < 7; day++) {
      for (const meal of MEALS) {
        const existing = slotMap.get(`${day}-${meal.key}`);
        if (existing && (existing.recipeId || existing.customName)) continue;
        const pool = STARTER_RECIPES.filter((r) => r.category === meal.category);
        if (pool.length === 0) continue;
        let idx = counters[meal.key] ?? 0;
        let pick = pool[idx % pool.length];
        let guard = 0;
        while (pick && usedNames.has(pick.name) && guard < pool.length) {
          idx += 1;
          pick = pool[idx % pool.length];
          guard += 1;
        }
        if (!pick) continue;
        counters[meal.key] = idx + 1;
        usedNames.add(pick.name);
        let recipeIndex = chosen.findIndex((r) => r.name === pick.name);
        if (recipeIndex < 0) {
          chosen.push(pick);
          recipeIndex = chosen.length - 1;
        }
        assignments.push({ day, meal: meal.key, recipeIndex });
      }
    }
    if (assignments.length === 0) {
      setNotice("一周已经排满了，想换菜点任意一格就行。");
      return;
    }
    importRecipes.mutate({ recipes: chosen, assignments });
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-28">
        {/* 头图与本周概览 */}
        <section className="relative -mx-4 overflow-hidden">
          <img
            src={heroUrl}
            alt="餐桌上的家常菜、菜单本和购物清单插画"
            className="h-44 w-full object-cover object-[50%_38%] sm:h-56"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-4 pb-3 pt-10 text-white">
            <h1 className="font-display text-2xl font-black">这周吃什么，先排好再买菜</h1>
            <p className="mt-1 text-sm text-white/90">
              已排 {plannedCount}/21 餐 · 待买 {pendingShopping} 样
              {urgentFridge.length > 0 ? ` · 冰箱 ${urgentFridge.length} 样要先吃` : ""}
            </p>
          </div>
        </section>

        {notice && (
          <p role="status" className="mt-3 rounded-[var(--radius)] bg-[var(--surface-alt)] px-3 py-2 text-sm">
            {notice}
            <button type="button" aria-label="关闭提示" className="float-right px-1" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </p>
        )}

        {state.isPending && <p className="py-10 text-center text-[var(--dim)]">正在翻开菜单本…</p>}
        {state.error && (
          <div className="py-10 text-center">
            <p className="text-[var(--dim)]">菜单没打开，检查一下网络。</p>
            <button
              type="button"
              className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]"
              onClick={() => state.refetch()}
            >
              重新打开
            </button>
          </div>
        )}

        {data && tab === "menu" && (
          <MenuTab
            data={data}
            slotMap={slotMap}
            recipeById={recipeById}
            urgentFridge={urgentFridge}
            onPick={(day, meal) => setPicker({ day, meal })}
            onFill={fillEmptySlots}
            filling={importRecipes.isPending}
            onGenerate={() => generateShopping.mutate()}
            generating={generateShopping.isPending}
            confirmClear={confirmClear}
            setConfirmClear={setConfirmClear}
            onClearWeek={() => clearWeek.mutate()}
            setNotice={setNotice}
            invalidate={invalidate}
          />
        )}
        {data && tab === "shopping" && (
          <ShoppingTab
            data={data}
            invalidate={invalidate}
            setNotice={setNotice}
            onGenerate={() => generateShopping.mutate()}
            generating={generateShopping.isPending}
          />
        )}
        {data && tab === "fridge" && <FridgeTab data={data} invalidate={invalidate} setNotice={setNotice} />}
        {data && tab === "recipes" && (
          <RecipesTab
            data={data}
            invalidate={invalidate}
            setNotice={setNotice}
            onNew={() => setRecipeForm("new")}
            onEdit={(r) => setRecipeForm(r)}
            onImport={(r) => importRecipes.mutate({ recipes: [r], assignments: [] })}
          />
        )}
      </main>

      {/* 底部页签 */}
      <nav
        aria-label="主要页面"
        className="fixed inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--surface)] pb-safe"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {(
            [
              { key: "menu", label: "菜单", icon: CalendarDays },
              { key: "shopping", label: "购物", icon: ShoppingBasket },
              { key: "fridge", label: "冰箱", icon: Refrigerator },
              { key: "recipes", label: "菜谱", icon: ChefHat },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-current={tab === key ? "page" : undefined}
              onClick={() => setTab(key)}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs ${
                tab === key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              <Icon size={22} />
              {label}
              {key === "fridge" && urgentFridge.length > 0 && (
                <span className="absolute right-[22%] top-1 rounded-full bg-[var(--accent)] px-1.5 text-[10px] font-bold text-white">
                  {urgentFridge.length}
                </span>
              )}
              {key === "shopping" && pendingShopping > 0 && (
                <span className="absolute right-[22%] top-1 rounded-full bg-[var(--green)] px-1.5 text-[10px] font-bold text-white">
                  {pendingShopping}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {data && picker && (
        <SlotPicker
          day={picker.day}
          meal={picker.meal}
          data={data}
          current={slotMap.get(`${picker.day}-${picker.meal}`)}
          recipeById={recipeById}
          onClose={() => setPicker(null)}
          onChooseRecipe={(recipeId) =>
            setSlot.mutate({ day: picker.day, meal: picker.meal, recipeId, customName: "" })
          }
          onChooseCustom={(name) =>
            setSlot.mutate({ day: picker.day, meal: picker.meal, recipeId: null, customName: name })
          }
          onChooseStarter={(starter) => {
            importRecipes.mutate(
              {
                recipes: [starter],
                assignments: [{ day: picker.day, meal: picker.meal, recipeIndex: 0 }],
              },
              { onSuccess: () => setPicker(null) },
            );
          }}
          onClear={() => clearSlot.mutate({ day: picker.day, meal: picker.meal })}
        />
      )}

      {recipeForm && (
        <RecipeForm
          initial={recipeForm === "new" ? null : recipeForm}
          onClose={() => setRecipeForm(null)}
          invalidate={invalidate}
          setNotice={setNotice}
        />
      )}
    </div>
  );
}

/* ---------------- 菜单页 ---------------- */

function MenuTab(props: {
  data: State;
  slotMap: Map<string, State["slots"][number]>;
  recipeById: Map<number, Recipe>;
  urgentFridge: State["fridge"];
  onPick: (day: number, meal: Meal) => void;
  onFill: () => void;
  filling: boolean;
  onGenerate: () => void;
  generating: boolean;
  confirmClear: boolean;
  setConfirmClear: (v: boolean) => void;
  onClearWeek: () => void;
  setNotice: (s: string) => void;
  invalidate: () => void;
}) {
  const { data } = props;
  const today = todayIndex();
  const updateSettings = useMutation({
    mutationFn: (args: { people: number; avoid: string }) => api.updateSettings(args),
    onSuccess: props.invalidate,
    onError: () => props.setNotice("设置没存上，请重试。"),
  });
  const [avoidDraft, setAvoidDraft] = useState<string | null>(null);

  return (
    <div className="pt-4">
      {props.urgentFridge.length > 0 && (
        <section aria-label="冰箱先吃提醒" className="rounded-[var(--radius)] border border-[var(--yellow)] bg-[var(--surface)] p-3">
          <h2 className="font-display font-bold text-[var(--accent)]">冰箱先吃，别浪费</h2>
          <ul className="mt-1 space-y-0.5 text-sm">
            {props.urgentFridge.slice(0, 4).map((f) => (
              <li key={f.id}>
                {f.name}
                {f.qty ? `（${f.qty}）` : ""} · {expiryLabel(f.expiryDate).text}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={props.onFill}
          disabled={props.filling}
          className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)] disabled:opacity-60"
        >
          <Sparkles size={18} /> {props.filling ? "正在排…" : "用家常菜补齐一周"}
        </button>
        <button
          type="button"
          onClick={props.onGenerate}
          disabled={props.generating}
          className="flex items-center gap-1.5 rounded-full bg-[var(--green)] px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          <ShoppingBasket size={18} /> {props.generating ? "汇总中…" : "生成购物清单"}
        </button>
        {props.confirmClear ? (
          <span className="flex items-center gap-2 text-sm">
            清空整周？
            <button type="button" className="font-bold text-[var(--accent)]" onClick={props.onClearWeek}>
              确定清空
            </button>
            <button type="button" className="text-[var(--dim)]" onClick={() => props.setConfirmClear(false)}>
              取消
            </button>
          </span>
        ) : (
          <button type="button" className="px-2 text-sm text-[var(--dim)]" onClick={() => props.setConfirmClear(true)}>
            清空本周
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--dim)]">
        <span className="flex items-center gap-1.5">
          <Users size={16} /> 吃饭人数
          <button
            type="button"
            aria-label="减少吃饭人数"
            className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-base"
            onClick={() => updateSettings.mutate({ people: Math.max(1, data.people - 1), avoid: data.avoid })}
          >
            −
          </button>
          <strong className="min-w-6 text-center text-[var(--text)]">{data.people} 人</strong>
          <button
            type="button"
            aria-label="增加吃饭人数"
            className="h-8 w-8 rounded-full border border-[var(--border)] bg-[var(--surface)] text-base"
            onClick={() => updateSettings.mutate({ people: Math.min(12, data.people + 1), avoid: data.avoid })}
          >
            +
          </button>
        </span>
        <label className="flex items-center gap-1.5">
          忌口
          <input
            {...FIELDS.updateSettings.avoid}
            aria-label="忌口备注"
            className="w-36 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[var(--text)]"
            placeholder="如：不吃辣、花生过敏"
            value={avoidDraft ?? data.avoid}
            onChange={(e) => setAvoidDraft(e.target.value)}
            onBlur={() => {
              if (avoidDraft !== null && avoidDraft !== data.avoid) {
                updateSettings.mutate({ people: data.people, avoid: avoidDraft });
              }
              setAvoidDraft(null);
            }}
          />
        </label>
      </div>

      <section aria-label="一周菜单" className="mt-4 space-y-3">
        {DAYS.map((dayLabel, day) => (
          <article
            key={dayLabel}
            className={`rounded-[var(--radius)] border bg-[var(--surface)] p-3 ${
              day === today ? "border-[var(--accent)] shadow-[0_0_0_1px_var(--accent)]" : "border-[var(--border)]"
            }`}
          >
            <h2 className="font-display text-lg font-bold">
              {dayLabel}
              {day === today && <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs text-white">今天</span>}
            </h2>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {MEALS.map((meal) => {
                const slot = props.slotMap.get(`${day}-${meal.key}`);
                const recipe = slot?.recipeId ? props.recipeById.get(slot.recipeId) : undefined;
                const name = recipe?.name ?? slot?.customName ?? "";
                return (
                  <button
                    key={meal.key}
                    type="button"
                    aria-label={`${dayLabel}${meal.label}${name ? `：${name}，点按换菜` : "，点按排菜"}`}
                    onClick={() => props.onPick(day, meal.key)}
                    className={`min-h-20 rounded-xl border p-2 text-left ${
                      name
                        ? "border-[var(--border)] bg-[var(--surface-alt)]"
                        : "border-dashed border-[var(--border)] text-[var(--dim)]"
                    }`}
                  >
                    <span className="text-xs font-medium text-[var(--dim)]">{meal.label}</span>
                    {name ? (
                      <>
                        <span className="mt-0.5 block font-medium leading-snug">{name}</span>
                        {recipe && (
                          <span className="mt-1 flex items-center gap-1 text-xs text-[var(--dim)]">
                            <Clock size={12} /> {recipe.minutes} 分钟
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="mt-1 flex items-center gap-1 text-sm">
                        <Plus size={14} /> 排菜
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </article>
        ))}
      </section>
      <p className="mt-4 text-center text-xs text-[var(--dim)]">点任意一格选菜或手写菜名；生成购物清单时会自动跳过冰箱里已有的食材。</p>
    </div>
  );
}

/* ---------------- 选菜面板 ---------------- */

function SlotPicker(props: {
  day: number;
  meal: Meal;
  data: State;
  current: State["slots"][number] | undefined;
  recipeById: Map<number, Recipe>;
  onClose: () => void;
  onChooseRecipe: (id: number) => void;
  onChooseCustom: (name: string) => void;
  onChooseStarter: (r: StarterRecipe) => void;
  onClear: () => void;
}) {
  const meal = MEALS.find((m) => m.key === props.meal) ?? MEALS[2]!;
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState("");
  const myNames = new Set(props.data.recipes.map((r) => r.name));
  const mine = props.data.recipes.filter((r) => !query || r.name.includes(query));
  const starters = STARTER_RECIPES.filter(
    (r) => !myNames.has(r.name) && (!query || r.name.includes(query)),
  ).sort((a, b) => Number(b.category === meal.category) - Number(a.category === meal.category));
  const currentName =
    (props.current?.recipeId ? props.recipeById.get(props.current.recipeId)?.name : undefined) ??
    props.current?.customName ??
    "";

  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/45 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label={`为${DAYS[props.day]}${meal.label}选菜`}>
      <div className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">
            {DAYS[props.day]} · {meal.label}
          </h2>
          <button type="button" aria-label="关闭选菜" onClick={props.onClose} className="p-2">
            <X size={22} />
          </button>
        </div>
        {currentName && (
          <p className="mt-1 text-sm text-[var(--dim)]">
            现在排的是「{currentName}」
            <button type="button" className="ml-3 font-medium text-[var(--accent)]" onClick={props.onClear}>
              清空这一餐
            </button>
          </p>
        )}

        <form
          className="mt-3 flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!custom.trim()) {
              setCustomError("先写个菜名，比如「外卖麻辣烫」。");
              return;
            }
            props.onChooseCustom(custom.trim());
          }}
        >
          <input
            {...FIELDS.setSlot.customName}
            aria-label="手写菜名"
            className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="手写菜名，如：外卖 / 剩菜热一热"
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              setCustomError("");
            }}
          />
          <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 font-medium text-[var(--on-accent)]">
            就它
          </button>
        </form>
        {customError && <p className="mt-1 text-sm text-[var(--accent)]">{customError}</p>}

        <label className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3">
          <Search size={18} className="text-[var(--dim)]" />
          <input
            aria-label="搜索菜谱"
            className="min-w-0 flex-1 bg-transparent py-2 outline-none"
            placeholder="搜菜名"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        {mine.length > 0 && (
          <>
            <h3 className="mt-4 font-display font-bold">我的菜谱</h3>
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {mine.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between py-2.5 text-left"
                    onClick={() => props.onChooseRecipe(r.id)}
                  >
                    <span>
                      {r.name}
                      {r.favorite && <Heart size={14} className="ml-1 inline fill-[var(--accent)] text-[var(--accent)]" />}
                      <span className="block text-xs text-[var(--dim)]">
                        {r.category} · {r.minutes} 分钟 · {r.ingredients.map((i) => i.name).join("、")}
                      </span>
                    </span>
                    <Plus size={18} className="text-[var(--accent)]" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="mt-4 font-display font-bold">家常菜参考</h3>
        <p className="text-xs text-[var(--dim)]">点选后会同时加入你的菜谱，之后可以改食材和步骤。</p>
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {starters.map((r) => (
            <li key={r.name}>
              <button
                type="button"
                className="flex w-full items-center justify-between py-2.5 text-left"
                onClick={() => props.onChooseStarter(r)}
              >
                <span>
                  {r.name}
                  <span className="block text-xs text-[var(--dim)]">
                    {r.category} · {r.minutes} 分钟 · {r.ingredients.map((i) => i.name).join("、")}
                  </span>
                </span>
                <Plus size={18} className="text-[var(--accent)]" />
              </button>
            </li>
          ))}
          {starters.length === 0 && mine.length === 0 && (
            <li className="py-4 text-sm text-[var(--dim)]">没找到这个菜，可以在上面手写菜名。</li>
          )}
        </ul>
      </div>
    </div>
  );
}

/* ---------------- 购物页 ---------------- */

function ShoppingTab(props: {
  data: State;
  invalidate: () => void;
  setNotice: (s: string) => void;
  onGenerate: () => void;
  generating: boolean;
}) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [category, setCategory] = useState("蔬菜");
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: () => api.saveShoppingItem({ name: name.trim(), qty: qty.trim(), category }),
    onSuccess: () => {
      setName("");
      setQty("");
      props.invalidate();
    },
    onError: () => props.setNotice("没加上，请重试。"),
  });
  const toggle = useMutation({
    mutationFn: (id: number) => api.toggleShoppingItem({ id }),
    onSuccess: props.invalidate,
    onError: () => props.setNotice("没勾上，请重试。"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteShoppingItem({ id }),
    onSuccess: props.invalidate,
    onError: () => props.setNotice("没删掉，请重试。"),
  });
  const clearChecked = useMutation({
    mutationFn: () => api.clearCheckedShopping({}),
    onSuccess: (r) => {
      props.setNotice(`清掉了 ${r.removed} 样已买的。`);
      props.invalidate();
    },
    onError: () => props.setNotice("清理没成功，请重试。"),
  });

  const pending = props.data.shopping.filter((s) => !s.checked);
  const done = props.data.shopping.filter((s) => s.checked);
  const grouped = SHOP_CATEGORIES.map((cat) => ({
    cat,
    items: pending.filter((s) => s.category === cat),
  })).filter((g) => g.items.length > 0);
  const otherPending = pending.filter((s) => !SHOP_CATEGORIES.includes(s.category));

  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={props.onGenerate}
          disabled={props.generating}
          className="flex items-center gap-1.5 rounded-full bg-[var(--green)] px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          <Sparkles size={18} /> {props.generating ? "汇总中…" : "按菜单汇总食材"}
        </button>
        {done.length > 0 && (
          <button type="button" className="px-2 text-sm text-[var(--dim)]" onClick={() => clearChecked.mutate()}>
            清除已买（{done.length}）
          </button>
        )}
      </div>

      <form
        className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!name.trim()) {
            setError("先写要买什么。");
            return;
          }
          add.mutate();
        }}
      >
        <div className="flex flex-wrap gap-2">
          <input
            {...FIELDS.saveShoppingItem.name}
            aria-label="要买的东西"
            className="min-w-32 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="要买什么，如：鸡蛋"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
          <input
            {...FIELDS.saveShoppingItem.qty}
            aria-label="数量"
            className="w-24 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="数量"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          <select
            aria-label="分类"
            className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {SHOP_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 font-medium text-[var(--on-accent)]">
            加入
          </button>
        </div>
        {error && <p className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      </form>

      {pending.length === 0 && done.length === 0 && (
        <p className="py-10 text-center text-[var(--dim)]">
          清单是空的。先去菜单排几餐，点「按菜单汇总食材」，或者在上面手动加。
        </p>
      )}

      {[...grouped, ...(otherPending.length ? [{ cat: "其他", items: otherPending }] : [])].map((group) => (
        <section key={group.cat} aria-label={`${group.cat}类待买`} className="mt-4">
          <h2 className="font-display font-bold">{group.cat}</h2>
          <ul className="mt-1 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3">
            {group.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-1">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[var(--green)]"
                    checked={false}
                    aria-label={`买到了${item.name}`}
                    onChange={() => toggle.mutate(item.id)}
                  />
                  <span>
                    {item.name}
                    {item.qty && <span className="ml-2 text-sm text-[var(--dim)]">{item.qty}</span>}
                    {item.source !== "手动" && (
                      <span className="block text-xs text-[var(--dim)]">用于：{item.source}</span>
                    )}
                  </span>
                </label>
                <button
                  type="button"
                  aria-label={`删除${item.name}`}
                  className="p-2 text-[var(--dim)]"
                  onClick={() => remove.mutate(item.id)}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {done.length > 0 && (
        <section aria-label="已买到" className="mt-5">
          <h2 className="font-display font-bold text-[var(--dim)]">已买到</h2>
          <ul className="mt-1 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 opacity-70">
            {done.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-1">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[var(--green)]"
                    checked
                    aria-label={`取消买到${item.name}`}
                    onChange={() => toggle.mutate(item.id)}
                  />
                  <span className="line-through">
                    {item.name}
                    {item.qty && <span className="ml-2 text-sm">{item.qty}</span>}
                  </span>
                </label>
                <button
                  type="button"
                  aria-label={`删除${item.name}`}
                  className="p-2 text-[var(--dim)]"
                  onClick={() => remove.mutate(item.id)}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------------- 冰箱页 ---------------- */

function FridgeTab(props: { data: State; invalidate: () => void; setNotice: (s: string) => void }) {
  const [editing, setEditing] = useState<State["fridge"][number] | null>(null);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [location, setLocation] = useState<"冷藏" | "冷冻" | "常温">("冷藏");
  const [expiry, setExpiry] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api.saveFridgeItem({
        id: editing?.id,
        name: name.trim(),
        qty: qty.trim(),
        location,
        expiryDate: expiry || null,
      }),
    onSuccess: () => {
      setEditing(null);
      setName("");
      setQty("");
      setExpiry("");
      props.invalidate();
    },
    onError: () => props.setNotice("库存没存上，请重试。"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteFridgeItem({ id }),
    onSuccess: props.invalidate,
    onError: () => props.setNotice("没删掉，请重试。"),
  });

  function startEdit(item: State["fridge"][number]) {
    setEditing(item);
    setName(item.name);
    setQty(item.qty);
    setLocation(item.location === "冷冻" || item.location === "常温" ? item.location : "冷藏");
    setExpiry(item.expiryDate ?? "");
  }

  return (
    <div className="pt-4">
      <p className="text-sm text-[var(--dim)]">记下冰箱里有什么、哪天到期，快到期的会排在最前面提醒先吃。</p>
      <form
        className="mt-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!name.trim()) {
            setError("先写食材名。");
            return;
          }
          save.mutate();
        }}
      >
        <div className="flex flex-wrap gap-2">
          <input
            {...FIELDS.saveFridgeItem.name}
            aria-label="食材名"
            className="min-w-32 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="食材，如：牛奶"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
          <input
            {...FIELDS.saveFridgeItem.qty}
            aria-label="库存数量"
            className="w-24 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="数量"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          <select
            aria-label="存放位置"
            className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2"
            value={location}
            onChange={(e) => setLocation(e.target.value as "冷藏" | "冷冻" | "常温")}
          >
            <option value="冷藏">冷藏</option>
            <option value="冷冻">冷冻</option>
            <option value="常温">常温</option>
          </select>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
            到期日
            <input
              type="date"
              aria-label="到期日"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[var(--text)]"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            />
          </label>
          <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)]">
            {editing ? "保存修改" : "记进冰箱"}
          </button>
          {editing && (
            <button
              type="button"
              className="px-2 text-sm text-[var(--dim)]"
              onClick={() => {
                setEditing(null);
                setName("");
                setQty("");
                setExpiry("");
              }}
            >
              取消编辑
            </button>
          )}
        </div>
        {error && <p className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      </form>

      {props.data.fridge.length === 0 ? (
        <p className="py-10 text-center text-[var(--dim)]">冰箱清单是空的。买菜回来记一笔，下次排菜就知道先吃什么。</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {props.data.fridge.map((item) => {
            const label = expiryLabel(item.expiryDate);
            return (
              <li
                key={item.id}
                className={`flex items-center gap-2 rounded-[var(--radius)] border bg-[var(--surface)] p-3 ${
                  label.urgent ? "border-[var(--yellow)]" : "border-[var(--border)]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{item.name}</span>
                  {item.qty && <span className="ml-2 text-sm text-[var(--dim)]">{item.qty}</span>}
                  <span className="block text-xs text-[var(--dim)]">
                    {item.location}
                    {item.expiryDate ? ` · ${item.expiryDate} 到期` : ""}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    label.urgent ? "bg-[var(--accent)] text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"
                  }`}
                >
                  {label.text}
                </span>
                <button type="button" aria-label={`编辑${item.name}`} className="p-2 text-[var(--dim)]" onClick={() => startEdit(item)}>
                  <Pencil size={18} />
                </button>
                <button
                  type="button"
                  aria-label={`${item.name}吃完了，移除`}
                  className="p-2 text-[var(--dim)]"
                  onClick={() => remove.mutate(item.id)}
                >
                  <Trash2 size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- 菜谱页 ---------------- */

function RecipesTab(props: {
  data: State;
  invalidate: () => void;
  setNotice: (s: string) => void;
  onNew: () => void;
  onEdit: (r: Recipe) => void;
  onImport: (r: StarterRecipe) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const toggleFavorite = useMutation({
    mutationFn: (id: number) => api.toggleFavorite({ id }),
    onSuccess: props.invalidate,
    onError: () => props.setNotice("收藏没成功，请重试。"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteRecipe({ id }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      props.setNotice("菜谱已删除，菜单里排它的格子也清空了。");
      props.invalidate();
    },
    onError: () => props.setNotice("没删掉，请重试。"),
  });

  const myNames = new Set(props.data.recipes.map((r) => r.name));
  const mine = props.data.recipes.filter(
    (r) => (category === "全部" || r.category === category) && (!query || r.name.includes(query) || r.tags.includes(query)),
  );
  const starters = STARTER_RECIPES.filter(
    (r) => !myNames.has(r.name) && (category === "全部" || r.category === category) && (!query || r.name.includes(query)),
  );

  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-40 flex-1 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3">
          <Search size={18} className="text-[var(--dim)]" />
          <input
            aria-label="搜索菜谱"
            className="min-w-0 flex-1 bg-transparent py-2 outline-none"
            placeholder="搜菜名或标签"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={props.onNew}
          className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2 font-medium text-[var(--on-accent)]"
        >
          <Plus size={18} /> 写新菜谱
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="按分类筛选">
        {["全部", ...RECIPE_CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={`rounded-full px-3 py-1.5 text-sm ${
              category === c ? "bg-[var(--accent)] font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <h2 className="mt-5 font-display text-lg font-bold">我的菜谱（{props.data.recipes.length}）</h2>
      {mine.length === 0 && (
        <p className="py-6 text-center text-sm text-[var(--dim)]">
          {props.data.recipes.length === 0
            ? "还没有自己的菜谱。可以写一道拿手菜，或者从下面家常菜参考里加。"
            : "这个分类下没找到，换个关键词试试。"}
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {mine.map((r) => (
          <li key={r.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex items-start gap-2">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                aria-expanded={openId === r.id}
                onClick={() => setOpenId(openId === r.id ? null : r.id)}
              >
                <span className="font-display font-bold">{r.name}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {r.category} · {r.minutes} 分钟 · {r.servings} 人份{r.tags ? ` · ${r.tags}` : ""}
                </span>
                <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                  {r.ingredients.map((i) => i.name).join("、")}
                </span>
              </button>
              <button
                type="button"
                aria-label={r.favorite ? `取消收藏${r.name}` : `收藏${r.name}`}
                className="p-2"
                onClick={() => toggleFavorite.mutate(r.id)}
              >
                <Heart size={20} className={r.favorite ? "fill-[var(--accent)] text-[var(--accent)]" : "text-[var(--dim)]"} />
              </button>
              <button type="button" aria-label={`编辑${r.name}`} className="p-2 text-[var(--dim)]" onClick={() => props.onEdit(r)}>
                <Pencil size={18} />
              </button>
            </div>
            {openId === r.id && (
              <div className="mt-2 border-t border-[var(--border)] pt-2 text-sm">
                <h3 className="font-medium">食材</h3>
                <ul className="mt-1 grid grid-cols-2 gap-x-4">
                  {r.ingredients.map((i, idx) => (
                    <li key={idx} className="flex justify-between py-0.5">
                      <span>{i.name}</span>
                      <span className="text-[var(--dim)]">{i.qty}</span>
                    </li>
                  ))}
                </ul>
                {r.steps && (
                  <>
                    <h3 className="mt-3 font-medium">做法</h3>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">{r.steps}</p>
                  </>
                )}
                {confirmDeleteId === r.id ? (
                  <p className="mt-3 flex items-center gap-3">
                    删除这道菜？
                    <button type="button" className="font-bold text-[var(--accent)]" onClick={() => remove.mutate(r.id)}>
                      确定删除
                    </button>
                    <button type="button" className="text-[var(--dim)]" onClick={() => setConfirmDeleteId(null)}>
                      取消
                    </button>
                  </p>
                ) : (
                  <button
                    type="button"
                    className="mt-3 flex items-center gap-1 text-sm text-[var(--dim)]"
                    onClick={() => setConfirmDeleteId(r.id)}
                  >
                    <Trash2 size={16} /> 删除菜谱
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {starters.length > 0 && (
        <>
          <h2 className="mt-6 font-display text-lg font-bold">家常菜参考</h2>
          <p className="text-xs text-[var(--dim)]">内置的家常做法，点「加入」变成你的菜谱，之后随便改。</p>
          <ul className="mt-2 space-y-2">
            {starters.map((r) => (
              <li
                key={r.name}
                className="flex items-center gap-2 rounded-[var(--radius)] border border-dashed border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-display font-bold">{r.name}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {r.category} · {r.minutes} 分钟 · {r.tags}
                  </span>
                  <span className="block truncate text-sm text-[var(--dim)]">
                    {r.ingredients.map((i) => i.name).join("、")}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`把${r.name}加入我的菜谱`}
                  className="rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-medium"
                  onClick={() => props.onImport(r)}
                >
                  加入
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ---------------- 菜谱表单 ---------------- */

function RecipeForm(props: {
  initial: Recipe | null;
  onClose: () => void;
  invalidate: () => void;
  setNotice: (s: string) => void;
}) {
  const [name, setName] = useState(props.initial?.name ?? "");
  const [category, setCategory] = useState(props.initial?.category ?? "晚餐");
  const [minutes, setMinutes] = useState(String(props.initial?.minutes ?? 30));
  const [servings, setServings] = useState(String(props.initial?.servings ?? 2));
  const [ingredientsText, setIngredientsText] = useState(
    (props.initial?.ingredients ?? []).map((i) => `${i.name} ${i.qty} ${i.category}`.trim()).join("\n"),
  );
  const [steps, setSteps] = useState(props.initial?.steps ?? "");
  const [tags, setTags] = useState(props.initial?.tags ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () => {
      const ingredients = ingredientsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(/\s+/);
          const first = parts[0] ?? line;
          const last = parts[parts.length - 1] ?? "";
          const hasCategory = parts.length >= 3 && SHOP_CATEGORIES.includes(last);
          return {
            name: first,
            qty: parts.slice(1, hasCategory ? -1 : undefined).join(" "),
            category: hasCategory ? last : "其他",
          };
        });
      return api.saveRecipe({
        id: props.initial?.id,
        name: name.trim(),
        category,
        minutes: Math.min(600, Math.max(1, Number.parseInt(minutes, 10) || 30)),
        servings: Math.min(20, Math.max(1, Number.parseInt(servings, 10) || 2)),
        ingredients,
        steps: steps.trim(),
        tags: tags.trim(),
      });
    },
    onSuccess: () => {
      props.setNotice(props.initial ? "菜谱已更新。" : "新菜谱写好了，去菜单排上吧。");
      props.invalidate();
      props.onClose();
    },
    onError: () => setError("没存上，检查一下内容再试。"),
  });

  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/45 sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label={props.initial ? "编辑菜谱" : "写新菜谱"}>
      <form
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe sm:max-w-lg sm:rounded-3xl"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!name.trim()) {
            setError("菜名不能为空。");
            return;
          }
          save.mutate();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{props.initial ? "编辑菜谱" : "写新菜谱"}</h2>
          <button type="button" aria-label="关闭菜谱表单" onClick={props.onClose} className="p-2">
            <X size={22} />
          </button>
        </div>

        <label className="mt-3 block text-sm font-medium">
          菜名
          <input
            {...FIELDS.saveRecipe.name}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="如：外婆的红烧肉"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
          />
        </label>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <label className="text-sm font-medium">
            分类
            <select
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {RECIPE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            耗时（分钟）
            <input
              type="number"
              min={1}
              max={600}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            几人份
            <input
              type="number"
              min={1}
              max={20}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </label>
        </div>
        <label className="mt-3 block text-sm font-medium">
          食材（一行一样：名称 数量 分类）
          <textarea
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            rows={5}
            placeholder={"番茄 3个 蔬菜\n鸡蛋 3个 蛋奶\n小葱 2根 蔬菜"}
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
          />
          <span className="text-xs font-normal text-[var(--dim)]">
            分类可选：{SHOP_CATEGORIES.join(" / ")}，写了生成购物清单时会自动分组。
          </span>
        </label>
        <label className="mt-3 block text-sm font-medium">
          做法
          <textarea
            {...FIELDS.saveRecipe.steps}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            rows={4}
            placeholder="一步步写，或者写给自己看的要点就行。"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
          />
        </label>
        <label className="mt-3 block text-sm font-medium">
          标签
          <input
            {...FIELDS.saveRecipe.tags}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            placeholder="如：下饭 快手 孩子爱吃"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </label>
        {error && <p className="mt-2 text-sm text-[var(--accent)]">{error}</p>}
        <button
          type="submit"
          disabled={save.isPending}
          className="mt-4 w-full rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] disabled:opacity-60"
        >
          {save.isPending ? "保存中…" : "保存菜谱"}
        </button>
      </form>
    </div>
  );
}
