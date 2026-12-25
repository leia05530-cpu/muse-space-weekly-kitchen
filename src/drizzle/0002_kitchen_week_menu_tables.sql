DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '晚餐',
  minutes INTEGER NOT NULL DEFAULT 30,
  servings INTEGER NOT NULL DEFAULT 2,
  ingredients TEXT NOT NULL DEFAULT '[]',
  steps TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE plan_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day INTEGER NOT NULL,
  meal TEXT NOT NULL,
  recipe_id INTEGER,
  custom_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE UNIQUE INDEX plan_slots_day_meal ON plan_slots (day, meal);
--> statement-breakpoint
CREATE TABLE fridge_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  qty TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '冷藏',
  expiry_date TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE shopping_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  qty TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '其他',
  checked INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '手动',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
