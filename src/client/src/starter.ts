// 内置家常菜参考目录：只是建议，使用者点选后才进入自己的菜谱与菜单。
export interface StarterIngredient {
  name: string;
  qty: string;
  category: string;
}
export interface StarterRecipe {
  name: string;
  category: string;
  minutes: number;
  servings: number;
  ingredients: StarterIngredient[];
  steps: string;
  tags: string;
}

const ing = (name: string, qty: string, category: string): StarterIngredient => ({ name, qty, category });

export const STARTER_RECIPES: StarterRecipe[] = [
  {
    name: "小米粥配水煮蛋",
    category: "早餐",
    minutes: 25,
    servings: 2,
    ingredients: [ing("小米", "80g", "主食干货"), ing("鸡蛋", "2个", "蛋奶"), ing("红枣", "4颗", "主食干货")],
    steps: "小米淘洗后加水大火煮开，转小火熬20分钟至浓稠；鸡蛋冷水下锅煮8分钟，捞出过凉水剥壳。",
    tags: "清淡 养胃",
  },
  {
    name: "葱油拌面",
    category: "早餐",
    minutes: 15,
    servings: 2,
    ingredients: [ing("细面条", "200g", "主食干货"), ing("小葱", "1把", "蔬菜"), ing("生抽", "2勺", "调料")],
    steps: "小葱切段，热油小火炸至焦黄捞出；葱油加生抽、少许糖熬成酱汁；面条煮熟过凉水，拌酱汁撒葱段。",
    tags: "快手",
  },
  {
    name: "番茄鸡蛋面",
    category: "早餐",
    minutes: 15,
    servings: 2,
    ingredients: [ing("面条", "200g", "主食干货"), ing("番茄", "2个", "蔬菜"), ing("鸡蛋", "2个", "蛋奶"), ing("小葱", "2根", "蔬菜")],
    steps: "鸡蛋炒散盛出；番茄切块炒出汁，加水煮开下面条，面熟后倒回鸡蛋，加盐调味撒葱花。",
    tags: "快手 酸甜",
  },
  {
    name: "皮蛋瘦肉粥",
    category: "早餐",
    minutes: 40,
    servings: 2,
    ingredients: [ing("大米", "100g", "主食干货"), ing("皮蛋", "1个", "蛋奶"), ing("瘦肉", "100g", "肉类"), ing("生姜", "1小块", "蔬菜")],
    steps: "大米提前浸泡，煮成粥底；瘦肉切丝用盐和淀粉抓匀，皮蛋切块；粥浓稠后下肉丝和皮蛋，煮5分钟加姜丝盐调味。",
    tags: "暖胃",
  },
  {
    name: "蒸玉米配牛奶",
    category: "早餐",
    minutes: 20,
    servings: 2,
    ingredients: [ing("玉米", "2根", "蔬菜"), ing("牛奶", "2盒", "蛋奶"), ing("鸡蛋", "2个", "蛋奶")],
    steps: "玉米带皮上锅蒸15分钟；鸡蛋水煮8分钟；配热牛奶，简单顶饱。",
    tags: "粗粮 省事",
  },
  {
    name: "番茄炒蛋",
    category: "午餐",
    minutes: 15,
    servings: 2,
    ingredients: [ing("番茄", "3个", "蔬菜"), ing("鸡蛋", "3个", "蛋奶"), ing("小葱", "2根", "蔬菜")],
    steps: "鸡蛋加盐打散，热油炒至凝固盛出；番茄切块下锅炒出汁，加少许糖和盐，倒回鸡蛋翻匀撒葱花。",
    tags: "下饭 经典",
  },
  {
    name: "青椒肉丝",
    category: "午餐",
    minutes: 20,
    servings: 2,
    ingredients: [ing("猪里脊", "200g", "肉类"), ing("青椒", "2个", "蔬菜"), ing("生姜", "1小块", "蔬菜")],
    steps: "肉丝加生抽、淀粉抓匀腌10分钟；热油滑炒肉丝变色盛出；青椒丝爆炒，倒回肉丝加盐调味。",
    tags: "下饭",
  },
  {
    name: "蒜蓉西兰花",
    category: "午餐",
    minutes: 12,
    servings: 2,
    ingredients: [ing("西兰花", "1颗", "蔬菜"), ing("大蒜", "4瓣", "蔬菜")],
    steps: "西兰花切小朵，盐水焯1分钟捞出；蒜末爆香，下西兰花大火快炒，加盐和少许蚝油。",
    tags: "清爽 快手",
  },
  {
    name: "麻婆豆腐",
    category: "午餐",
    minutes: 20,
    servings: 2,
    ingredients: [ing("嫩豆腐", "1盒", "豆制品"), ing("牛肉末", "80g", "肉类"), ing("豆瓣酱", "1勺", "调料"), ing("花椒粉", "少许", "调料")],
    steps: "豆腐切块盐水焯烫；牛肉末炒散，加豆瓣酱炒出红油，加水下豆腐小火烧5分钟，勾芡撒花椒粉和葱花。",
    tags: "麻辣 下饭",
  },
  {
    name: "黄焖鸡米饭",
    category: "午餐",
    minutes: 35,
    servings: 2,
    ingredients: [ing("鸡腿肉", "400g", "肉类"), ing("土豆", "1个", "蔬菜"), ing("青椒", "1个", "蔬菜"), ing("香菇", "4朵", "蔬菜")],
    steps: "鸡块焯水，冰糖炒糖色下鸡块上色；加生抽、料酒、水炖20分钟，下土豆香菇再炖10分钟，收汁加青椒。",
    tags: "下饭 一锅出",
  },
  {
    name: "清蒸鲈鱼",
    category: "晚餐",
    minutes: 25,
    servings: 2,
    ingredients: [ing("鲈鱼", "1条", "水产"), ing("生姜", "1块", "蔬菜"), ing("小葱", "3根", "蔬菜"), ing("蒸鱼豉油", "2勺", "调料")],
    steps: "鲈鱼处理干净，两面划刀，肚里塞姜葱；水开大火蒸8分钟，倒掉腥水，铺葱丝姜丝，浇热油和蒸鱼豉油。",
    tags: "清淡 宴客",
  },
  {
    name: "红烧排骨",
    category: "晚餐",
    minutes: 50,
    servings: 3,
    ingredients: [ing("排骨", "500g", "肉类"), ing("生姜", "1块", "蔬菜"), ing("冰糖", "1小把", "调料"), ing("八角", "1个", "调料")],
    steps: "排骨焯水；冰糖小火炒糖色，下排骨上色，加生抽老抽料酒和热水，小火炖40分钟，大火收汁。",
    tags: "硬菜 下饭",
  },
  {
    name: "蚝油生菜",
    category: "晚餐",
    minutes: 8,
    servings: 2,
    ingredients: [ing("生菜", "1颗", "蔬菜"), ing("大蒜", "3瓣", "蔬菜"), ing("蚝油", "1勺", "调料")],
    steps: "生菜整叶焯水10秒捞出摆盘；蒜末爆香，加蚝油、生抽、少许水和糖熬成汁，浇在生菜上。",
    tags: "快手 清爽",
  },
  {
    name: "冬瓜排骨汤",
    category: "晚餐",
    minutes: 45,
    servings: 3,
    ingredients: [ing("排骨", "300g", "肉类"), ing("冬瓜", "300g", "蔬菜"), ing("生姜", "1块", "蔬菜")],
    steps: "排骨焯水后加姜片炖30分钟；冬瓜切块下锅再炖10分钟至透明，加盐调味。",
    tags: "汤 清淡",
  },
  {
    name: "土豆炖牛肉",
    category: "晚餐",
    minutes: 70,
    servings: 3,
    ingredients: [ing("牛腩", "500g", "肉类"), ing("土豆", "2个", "蔬菜"), ing("胡萝卜", "1根", "蔬菜"), ing("番茄", "1个", "蔬菜")],
    steps: "牛腩切块焯水；炒香姜葱八角，下牛肉加生抽料酒热水炖50分钟；下土豆胡萝卜番茄再炖15分钟，收汁调味。",
    tags: "炖菜 暖身",
  },
  {
    name: "凉拌黄瓜",
    category: "晚餐",
    minutes: 10,
    servings: 2,
    ingredients: [ing("黄瓜", "2根", "蔬菜"), ing("大蒜", "3瓣", "蔬菜"), ing("香醋", "1勺", "调料")],
    steps: "黄瓜拍碎切段，加盐腌10分钟倒掉水；蒜末、生抽、香醋、香油调汁拌匀。",
    tags: "凉菜 开胃",
  },
  {
    name: "紫菜蛋花汤",
    category: "晚餐",
    minutes: 10,
    servings: 2,
    ingredients: [ing("紫菜", "1小把", "主食干货"), ing("鸡蛋", "1个", "蛋奶"), ing("虾皮", "1勺", "水产")],
    steps: "水开下紫菜虾皮，淋入蛋液成蛋花，加盐、香油、葱花即可。",
    tags: "汤 快手",
  },
  {
    name: "可乐鸡翅",
    category: "晚餐",
    minutes: 30,
    servings: 2,
    ingredients: [ing("鸡翅中", "8个", "肉类"), ing("可乐", "1罐", "调料"), ing("生姜", "1块", "蔬菜")],
    steps: "鸡翅两面划刀焯水；煎至两面金黄，加生抽和可乐没过鸡翅，中火炖15分钟大火收汁。",
    tags: "孩子爱吃 甜口",
  },
];
