export const BASE_SKILL_KEYS = ['Management', 'Stealth', 'Violence', 'Hardware', 'Software', 'Wetware'];
export const BASE_SKILL_POOL = 40;
export const BASE_SKILL_MIN = 4;
export const BASE_SKILL_MAX = 10;

export const SKILL_LABELS = {
  Management: '管理',
  Stealth: '潛行',
  Violence: '暴力',
  Hardware: '硬體',
  Software: '軟體',
  Wetware: '生體',
  'Energy Weapons': '能量武器'
};

export const WOUNDS = ['Okay', 'Snafued', 'Wounded', 'Maimed', 'Down', 'Killed', 'Vaporised'];
export const WOUND_LABELS = {
  Okay: '完好無傷',
  Snafued: '昏亂失常',
  Wounded: '受傷',
  Maimed: '重創殘廢',
  Down: '倒地失能',
  Killed: '死亡',
  Vaporised: '蒸發汽化'
};

export const MBD_OPTIONS = [
  { value: 'Team Leader', label: '隊長', desc: '負責提供建議與戰術指揮，並對已登記變異者安全負責。' },
  { value: 'Loyalty Officer', label: '忠誠官', desc: '勸阻叛國思想、監控隊友的忠誠度與可疑言行。' },
  { value: 'Hygiene Officer', label: '衛生官', desc: '監督小隊成員的個人衛生與儀容。' },
  { value: 'Communications and Recording Officer', label: '通訊與紀錄官', desc: '操作多用錄影機全程記錄任務供審查。' },
  { value: 'Happiness Officer', label: '快樂官', desc: '確保隊伍保持快樂，負責講笑話、帶活動與發放幸福藥物。' },
  { value: 'Equipment Guy', label: '裝備官', desc: '管理配發給小隊的機器人、載具與裝備，對遺失或損壞負責。' }
];

export const SERVICE_GROUPS = [
  'Armed Forces',
  'Central Processing Unit',
  'HPD & Mind Control',
  'Internal Security',
  'Production, Logistics & Commissary',
  'Power Services',
  'Research & Design',
  'Technical Services'
];

export const SERVICE_GROUP_LABELS = {
  'Armed Forces': '武裝部隊',
  'Central Processing Unit': '中央處理單位',
  'HPD & Mind Control': '住房、發展與心靈控制部',
  'Internal Security': '內務安全部',
  'Production, Logistics & Commissary': '生產、後勤與軍需處',
  'Power Services': '能源服務部',
  'Research & Design': '研究與設計部',
  'Technical Services': '技術服務部',
  'Industrial spy': '商業間諜／破壞者'
};

export const SERVICE_GROUP_DESCS = {
  'Armed Forces': '負責防禦來自外部與內部的威脅，維護複合體的武力安全。',
  'Central Processing Unit': '負責行政運作、法規、檔案紀錄、司法審判、人事與文化工程。',
  'HPD & Mind Control': '負責教育、娛樂、家務管理、育兒所營運與休閒活動。',
  'Internal Security': '負責維持良好秩序，並追查、清除所有叛徒。',
  'Power Services': '負責維護核能及其他能源來源，以及交通、空氣、水資源與廢棄物等基礎維生系統。',
  'Production, Logistics & Commissary': '負責食物與工業生產，以及各類資源的分配調度。',
  'Research & Design': '負責研發新科技與新型實驗裝備。',
  'Technical Services': '負責維護機器人、載具、複製人服務、工業生產系統與電子機械設備。'
};

export const SPECIALTY_LABELS = {
  // 管理 Management
  Bootlicking: '阿諛奉承',
  Chutzpah: '厚臉皮詭辯',
  'Con Games': '詐騙話術',
  Hygiene: '個人衛生',
  Interrogation: '審訊逼供',
  Intimidation: '威嚇脅迫',
  Moxie: '街頭機警',
  Oratory: '群眾演說',
  // 潛行 Stealth
  Concealment: '藏匿與搜查',
  Disguise: '喬裝偽裝',
  'Scam Radar': '陷阱直覺',
  'Security Systems': '安全系統',
  Shadowing: '跟蹤尾行',
  'Sleight of Hand': '妙手偷竊',
  Sneaking: '潛行匿蹤',
  Surveillance: '監聽與監視',
  // 暴力 Violence
  Agility: '敏捷身手',
  Demolition: '爆破',
  'Energy Weapons': '能量武器',
  'Field Weapons': '場域武器',
  'Fine Manipulation': '精細操作',
  'Hand Weapons': '近戰武器',
  'Projectile Weapons': '實彈武器',
  'Thrown Weapons': '投擲武器',
  'Unarmed Combat': '徒手格鬥',
  'Vehicular Combat': '載具武裝',
  // 硬體 Hardware
  'Bot Ops and Maintenance': '機器人操作與維修',
  'Chemical Engineering': '化學工程',
  'Electronic Engineering': '電子工程',
  'Habitat Engineering': '維生環境工程',
  'Mechanical Engineering': '機械工程',
  'Nuclear Engineering': '核子工程',
  'Operate Heavy Machinery': '重型機具操作',
  'Vehicle Ops and Maintenance': '載具操作與維修',
  'Weapon and Armour Maintenance': '武器與護甲維修',
  // 軟體 Software
  'Bot Programming': '機器人程式設計',
  'C-Bay': '拍賣平台操作',
  Cryptography: '密碼學',
  'Data Analysis': '資料分析',
  'Data Search': '資料檢索',
  'Financial Systems': '金融系統',
  Hacking: '駭客入侵',
  'Multicorder Operations': '多用錄影機操作',
  'Operating Systems': '作業系統',
  'Vehicle Programming': '載具程式設計',
  // 生體 Wetware
  Biosciences: '生物科學',
  Bioweapons: '生物武器',
  Cloning: '複製技術',
  Medical: '醫療急救',
  'Outdoor Life': '戶外常識',
  Pharmatherapy: '藥物治療',
  Psychotherapy: '心理治療',
  Suggestion: '潛意識暗示'
};

// 規則書 p.14-15 常見專長清單
export const COMMON_SPECIALTIES = {
  Management: ['Bootlicking', 'Chutzpah', 'Con Games', 'Hygiene', 'Interrogation', 'Intimidation', 'Moxie', 'Oratory'],
  Stealth: ['Concealment', 'Disguise', 'Scam Radar', 'Security Systems', 'Shadowing', 'Sleight of Hand', 'Sneaking', 'Surveillance'],
  Violence: ['Agility', 'Demolition', 'Field Weapons', 'Fine Manipulation', 'Hand Weapons', 'Projectile Weapons', 'Thrown Weapons', 'Unarmed Combat', 'Vehicular Combat'],
  Hardware: ['Bot Ops and Maintenance', 'Chemical Engineering', 'Electronic Engineering', 'Habitat Engineering', 'Mechanical Engineering', 'Nuclear Engineering', 'Operate Heavy Machinery', 'Vehicle Ops and Maintenance', 'Weapon and Armour Maintenance'],
  Software: ['Bot Programming', 'C-Bay', 'Cryptography', 'Data Analysis', 'Data Search', 'Financial Systems', 'Hacking', 'Multicorder Operations', 'Operating Systems', 'Vehicle Programming'],
  Wetware: ['Biosciences', 'Bioweapons', 'Cloning', 'Medical', 'Outdoor Life', 'Pharmatherapy', 'Psychotherapy', 'Suggestion']
};

export const SERVICE_GROUP_SPECIALTIES = {
  'Armed Forces': [
    { name: 'Demolition', parent: 'Violence' },
    { name: 'Energy Weapons', parent: 'Violence' },
    { name: 'Hand Weapons', parent: 'Violence' },
    { name: 'Projectile Weapons', parent: 'Violence' },
    { name: 'Thrown Weapons', parent: 'Violence' },
    { name: 'Unarmed Combat', parent: 'Violence' },
    { name: 'Vehicle Ops and Maintenance', parent: 'Hardware' }
  ],
  'Central Processing Unit': [
    { name: 'Security Systems', parent: 'Stealth' },
    { name: 'Electronic Engineering', parent: 'Hardware' },
    { name: 'Bot Programming', parent: 'Software' },
    { name: 'Data Analysis', parent: 'Software' },
    { name: 'Financial Systems', parent: 'Software' },
    { name: 'Data Search', parent: 'Software' },
    { name: 'Vehicle Programming', parent: 'Software' }
  ],
  'HPD & Mind Control': [
    { name: 'Bootlicking', parent: 'Management' },
    { name: 'Chutzpah', parent: 'Management' },
    { name: 'Con Games', parent: 'Management' },
    { name: 'Moxie', parent: 'Management' },
    { name: 'Bot Ops and Maintenance', parent: 'Hardware' },
    { name: 'Multicorder Operations', parent: 'Software' },
    { name: 'Pharmatherapy', parent: 'Wetware' },
    { name: 'Medical', parent: 'Wetware' }
  ],
  'Internal Security': [
    { name: 'Interrogation', parent: 'Management' },
    { name: 'Intimidation', parent: 'Management' },
    { name: 'Security Systems', parent: 'Stealth' },
    { name: 'Surveillance', parent: 'Stealth' },
    { name: 'Energy Weapons', parent: 'Violence' },
    { name: 'Hand Weapons', parent: 'Violence' },
    { name: 'Unarmed Combat', parent: 'Violence' }
  ],
  'Production, Logistics & Commissary': [
    { name: 'Chutzpah', parent: 'Management' },
    { name: 'Con Games', parent: 'Management' },
    { name: 'Bot Ops and Maintenance', parent: 'Hardware' },
    { name: 'Habitat Engineering', parent: 'Hardware' },
    { name: 'Operate Heavy Machinery', parent: 'Hardware' },
    { name: 'Vehicle Ops and Maintenance', parent: 'Hardware' },
    { name: 'Data Search', parent: 'Software' },
    { name: 'Biosciences', parent: 'Wetware' }
  ],
  'Power Services': [
    { name: 'Data Analysis', parent: 'Software' },
    { name: 'Data Search', parent: 'Software' },
    { name: 'Chemical Engineering', parent: 'Hardware' },
    { name: 'Electronic Engineering', parent: 'Hardware' },
    { name: 'Habitat Engineering', parent: 'Hardware' },
    { name: 'Mechanical Engineering', parent: 'Hardware' },
    { name: 'Nuclear Engineering', parent: 'Hardware' }
  ],
  'Research & Design': [
    { name: 'Chemical Engineering', parent: 'Hardware' },
    { name: 'Mechanical Engineering', parent: 'Hardware' },
    { name: 'Nuclear Engineering', parent: 'Hardware' },
    { name: 'Bot Programming', parent: 'Software' },
    { name: 'Vehicle Programming', parent: 'Software' },
    { name: 'Bioweapons', parent: 'Wetware' },
    { name: 'Cloning', parent: 'Wetware' }
  ],
  'Technical Services': [
    { name: 'Chemical Engineering', parent: 'Hardware' },
    { name: 'Electronic Engineering', parent: 'Hardware' },
    { name: 'Habitat Engineering', parent: 'Hardware' },
    { name: 'Vehicle Ops and Maintenance', parent: 'Hardware' },
    { name: 'Operate Heavy Machinery', parent: 'Hardware' },
    { name: 'Bot Programming', parent: 'Software' },
    { name: 'Vehicle Programming', parent: 'Software' },
    { name: 'Pharmatherapy', parent: 'Wetware' }
  ]
};

export const MUTANT_CATEGORY_LABELS = {
  Deviant: '異常類',
  Dangerous: '危險類',
  Disgusting: '噁心類'
};

export const MUTANT_POWER_LABELS = {
  'Not A Mutant*': '並非變異者＊',
  Charm: '魅惑',
  'Detect Mutant Power': '偵測變異能力',
  Empathy: '共感',
  Hypersenses: '超感官',
  'Uncanny Luck': '詭異好運',
  Puppeteer: '傀儡操控',
  Ventriloquist: '腹語術',
  'Bureaucratic Intuition': '官僚直覺',
  'Death Simulation': '假死模擬',
  'Deep Thought': '深度思考',
  'Mechanical Intuition': '機械直覺',
  'Push Mutant Power': '增幅變異能力',
  'Doom Magnet': '厄運磁鐵',
  'Psychic Flash': '靈能閃現',
  'Evil Twin': '邪惡分身',
  'Surveillance Intuition': '監視直覺',
  'Empathic Liar': '共感說謊者',
  'Copy Mutant Power': '複製變異能力',
  Corrosion: '腐蝕',
  Electroshock: '電擊',
  'Energy Field': '能量力場',
  'Mental Blast': '精神衝擊',
  Pyrokinesis: '控火術',
  Telekinesis: '念動力',
  'X-Ray Vision': '透視視覺',
  Absorption: '能量吸收',
  'Adrenalin Control': '腎上腺素控制',
  Bouncy: '彈力體質',
  Haze: '迷霧生成',
  Magnetise: '磁力操控',
  Cryokinesis: '控冰術',
  Teleportation: '瞬間移動',
  'Laser Reflection': '雷射反射',
  Hyperspeed: '超高速',
  Infravision: '紅外線視覺',
  Invisibility: '隱形',
  'Energy Suppression': '能量抑制',
  Levitation: '漂浮',
  'Matter Eater': '萬物吞噬',
  Polymorphism: '形態變化',
  'Slippery Skin': '滑溜皮膚',
  Regeneration: '再生',
  Vampire: '吸血體質',
  Shrinking: '縮小',
  Transmutation: '物質轉化',
  Growth: '巨大化',
  Chameleon: '變色龍',
  Desolidity: '非實體化',
  'Toxic Metabolism': '毒素代謝',
  'Adhesive Skin': '黏性皮膚',
  'Rubbery Bones': '橡膠骨骼',
  Stench: '惡臭',
  Stretchy: '伸縮自如',
  'Acidic Blood': '強酸血液',
  'Ink Spray': '噴墨',
  'Hurricane Lungs': '颶風肺活量',
  'Machine Empathy**': '機械共感＊＊（立即處決）'
};

// 規則書 p.17 Mutant Powers Table (1-10 Deviant, 11-15 Dangerous, 16-20 Disgusting)
export const MUTANT_POWERS = {
  Deviant: [
    'Not A Mutant*', 'Charm', 'Detect Mutant Power', 'Empathy', 'Hypersenses',
    'Uncanny Luck', 'Puppeteer', 'Ventriloquist', 'Bureaucratic Intuition', 'Death Simulation',
    'Deep Thought', 'Mechanical Intuition', 'Push Mutant Power', 'Doom Magnet', 'Psychic Flash',
    'Evil Twin', 'Surveillance Intuition', 'Empathic Liar', 'Copy Mutant Power', 'Machine Empathy**'
  ],
  Dangerous: [
    'Corrosion', 'Electroshock', 'Energy Field', 'Mental Blast', 'Pyrokinesis',
    'Telekinesis', 'X-Ray Vision', 'Absorption', 'Adrenalin Control', 'Bouncy',
    'Haze', 'Magnetise', 'Cryokinesis', 'Teleportation', 'Laser Reflection',
    'Hyperspeed', 'Infravision', 'Invisibility', 'Energy Suppression', 'Machine Empathy**'
  ],
  Disgusting: [
    'Levitation', 'Matter Eater', 'Polymorphism', 'Slippery Skin', 'Regeneration',
    'Vampire', 'Shrinking', 'Transmutation', 'Growth', 'Chameleon',
    'Desolidity', 'Toxic Metabolism', 'Adhesive Skin', 'Rubbery Bones', 'Stench',
    'Stretchy', 'Acidic Blood', 'Ink Spray', 'Hurricane Lungs', 'Machine Empathy**'
  ]
};

export const SECRET_SOCIETY_LABELS = {
  'Anti-Mutant': '反變異者聯盟',
  'Computer Phreaks': '電腦怪客',
  Communists: '共產主義者',
  'Corpore Metal': '鋼鐵之軀',
  'Death Leopard': '死亡花豹',
  'FCCC-P': '全能電腦基督徒教會',
  'Frankenstein Destroyers': '科學怪人破壞者',
  'Free Enterprise': '自由企業派',
  Humanists: '人文主義者',
  Illuminati: '光明會',
  'Pro Tech': '科技至上派',
  Psion: '靈能結社',
  PURGE: '肅清者',
  Romantics: '浪漫主義者',
  Mystics: '神秘主義者',
  'Sierra Club': '塞拉自然社',
  Other: '其他（由主持決定）',
  'Undercover agent**': '雙面臥底＊＊'
};

// 規則書 p.19 各服務部門 Secret Society 1d20 擲骰表
const SOCIETY_TABLES = {
  'Armed Forces': [
    [2, 'Anti-Mutant'], [4, 'FCCC-P'], [7, 'Humanists'], [11, 'Romantics'], [13, 'Sierra Club'],
    [14, 'Communists'], [15, 'Mystics'], [16, 'Psion'], [17, 'PURGE'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Central Processing Unit': [
    [3, 'Anti-Mutant'], [6, 'Death Leopard'], [9, 'FCCC-P'], [12, 'Frankenstein Destroyers'],
    [13, 'Communists'], [14, 'Free Enterprise'], [15, 'Pro Tech'], [16, 'Psion'], [17, 'PURGE'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'HPD & Mind Control': [
    [4, 'Computer Phreaks'], [8, 'Corpore Metal'], [10, 'FCCC-P'], [12, 'Sierra Club'],
    [13, 'Anti-Mutant'], [14, 'Communists'], [15, 'Pro Tech'], [16, 'Psion'], [17, 'PURGE'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Internal Security': [
    [3, 'Anti-Mutant'], [6, 'Death Leopard'], [9, 'Frankenstein Destroyers'], [12, 'PURGE'],
    [13, 'Communists'], [14, 'FCCC-P'], [15, 'Free Enterprise'], [16, 'Pro Tech'], [17, 'Psion'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Production, Logistics & Commissary': [
    [5, 'Free Enterprise'], [9, 'Humanists'], [11, 'Mystics'], [13, 'Romantics'],
    [14, 'Communists'], [15, 'Pro Tech'], [16, 'Psion'], [17, 'Sierra Club'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Power Services': [
    [2, 'Computer Phreaks'], [4, 'Death Leopard'], [6, 'FCCC-P'], [8, 'Frankenstein Destroyers'], [10, 'Free Enterprise'],
    [12, 'Mystics'], [14, 'Pro Tech'], [16, 'PURGE'], [17, 'Communists'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Research & Design': [
    [3, 'Computer Phreaks'], [6, 'Corpore Metal'], [9, 'Pro Tech'], [12, 'Psion'], [15, 'PURGE'],
    [16, 'FCCC-P'], [17, 'Communists'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ],
  'Technical Services': [
    [2, 'Computer Phreaks'], [4, 'Corpore Metal'], [6, 'Death Leopard'], [8, 'Frankenstein Destroyers'], [10, 'Mystics'],
    [12, 'Pro Tech'], [14, 'Psion'], [16, 'Sierra Club'], [17, 'Communists'], [18, 'Illuminati*'], [19, 'Other'], [20, 'Undercover agent**']
  ]
};

export const SECRET_SKILL_CAT_LABELS = {
  Uncommon: '不常見技能',
  Unlikely: '派不上用場技能',
  Unhealthy: '有害技能'
};

export const SECRET_SKILL_LABELS = {
  'Power Studies': '變異能力研究',
  'Comic Book Trivia': '舊世紀漫畫雜學',
  Twitchtalk: '抽搐暗語',
  'Cash Hacking': '現金竄改',
  'Hacking / Programming': '駭客與程式設計',
  Jargon: '上古電腦術語',
  Demolition: '爆破',
  'Tractor Maintenance': '曳引機維修',
  'Propaganda (Communists)': '共產主義宣傳',
  Cyborging: '半機械改造',
  Botspotting: '機器人辨識狂熱',
  Bioweapons: '生物武器',
  'Action Movies / Gambling': '動作電影與賭博',
  Partying: '派對狂歡',
  'Alpha Complex History': '阿爾法複合體史',
  'Liturgical Studies': '禮儀神學',
  'Eschatological Studies': '末世論研究',
  Toolmaking: '工具製造',
  Programming: '程式設計',
  Haggling: '討價還價',
  'Advertising & Marketing': '廣告與行銷',
  'Bribery / Forgery': '賄賂與偽造',
  'Marital Arts': '閨房之術（原書拼寫如此）',
  'Hobbies / Languages': '嗜好與外語',
  'Old Reckoning Cultures': '舊紀元文化',
  'Follow Cover Society': '依掩護結社學習',
  'Experimental Equipment Repair/Maintenance': '實驗裝備維修',
  'Drug Procurement': '非法藥物取得',
  WMD: '大規模毀滅性武器',
  'Video Games': '電玩遊戲',
  'Bioweapons / Twitchtalk': '生物武器與抽搐暗語',
  'Archival Studies': '檔案研究',
  'Cooking / Knitting / Music': '烹飪、編織與音樂',
  Meditation: '冥想',
  'Old Reckoning Drugs': '舊紀元藥物',
  Survival: '野外求生',
  'Birdwatching / Botany / Wild Lore': '賞鳥、植物學與荒野知識'
};

// 規則書 p.21 Secret Skills 建議表（每個結社 Uncommon / Unlikely / Unhealthy）
export const SECRET_SKILLS_BY_SOCIETY = {
  'Anti-Mutant': { Uncommon: 'Power Studies', Unlikely: 'Comic Book Trivia', Unhealthy: 'Twitchtalk' },
  'Computer Phreaks': { Uncommon: 'Cash Hacking', Unlikely: 'Hacking / Programming', Unhealthy: 'Jargon' },
  Communists: { Uncommon: 'Demolition', Unlikely: 'Tractor Maintenance', Unhealthy: 'Propaganda (Communists)' },
  'Corpore Metal': { Uncommon: 'Cyborging', Unlikely: 'Botspotting', Unhealthy: 'Bioweapons' },
  'Death Leopard': { Uncommon: 'Demolition', Unlikely: 'Action Movies / Gambling', Unhealthy: 'Partying' },
  'FCCC-P': { Uncommon: 'Alpha Complex History', Unlikely: 'Liturgical Studies', Unhealthy: 'Eschatological Studies' },
  'Frankenstein Destroyers': { Uncommon: 'Demolition', Unlikely: 'Toolmaking', Unhealthy: 'Programming' },
  'Free Enterprise': { Uncommon: 'Haggling', Unlikely: 'Advertising & Marketing', Unhealthy: 'Bribery / Forgery' },
  Humanists: { Uncommon: 'Marital Arts', Unlikely: 'Hobbies / Languages', Unhealthy: 'Old Reckoning Cultures' },
  Illuminati: { Uncommon: 'Follow Cover Society', Unlikely: 'Follow Cover Society', Unhealthy: 'Follow Cover Society' },
  'Pro Tech': { Uncommon: 'Experimental Equipment Repair/Maintenance', Unlikely: 'Drug Procurement', Unhealthy: 'WMD' },
  Psion: { Uncommon: 'Power Studies', Unlikely: 'Video Games', Unhealthy: 'Twitchtalk' },
  PURGE: { Uncommon: 'Demolition', Unlikely: 'Comic Book Trivia', Unhealthy: 'Bioweapons / Twitchtalk' },
  Romantics: { Uncommon: 'Archival Studies', Unlikely: 'Cooking / Knitting / Music', Unhealthy: 'Old Reckoning Cultures' },
  Mystics: { Uncommon: 'Meditation', Unlikely: 'Partying', Unhealthy: 'Old Reckoning Drugs' },
  'Sierra Club': { Uncommon: 'Survival', Unlikely: 'Birdwatching / Botany / Wild Lore', Unhealthy: 'Bioweapons' }
};

export const EQUIPMENT_TABLE_LABELS = {
  Common: '一般裝備',
  Controversial: '爭議裝備',
  Contraband: '違禁品'
};

export const EQUIPMENT_LABELS = {
  'Teela-O fanclub badge': '蒂拉-O粉絲會徽章',
  'A pack of rubber bands': '一包橡皮筋',
  'Folder of very dull documents': '一疊極度無聊的文件',
  'Can of boot polish': '一罐鞋油',
  'Assorted lengths of wire': '各式長短電線',
  'Can of Bouncy Bubble Beverage': '一罐彈跳氣泡飲料',
  'Transtube ticket stub (used)': '用過的傳輸管票根',
  'Plastic spork': '塑膠叉匙',
  'Red balloon': '紅色氣球',
  'Packet of algae chips': '一包藻類洋芋片',
  'Visomorpain (happy) tablet': '維索摩疼（快樂）藥片',
  'Rubber gloves': '橡膠手套',
  "'Refer to Committee' rubber stamp": '「移交委員會」橡皮章',
  'I Love The Computer badge': '「我愛朋友電腦」徽章',
  'Safety pin': '別針',
  'Xanitrick (wakey) tablet': '醒神（提神）藥片',
  'Information leaflet about dangers of mutants': '變異者危害宣導傳單',
  'Plasticreds (2d20)': '塑膠信用點（2d20）',
  'Corrective glasses': '矯正眼鏡',
  'RED laser barrel': '紅色雷射槍管',
  'YELLOW laser barrel': '黃色雷射槍管',
  'Plans of nuclear reactor': '核反應爐設計圖',
  'Can of toxic waste': '一罐有毒廢棄物',
  Spanner: '扳手',
  "'Denied' rubber stamp": '「駁回」橡皮章',
  "'Approved' rubber stamp": '「核准」橡皮章',
  'Plasticreds (1d20x50)': '塑膠信用點（1d20×50）',
  'Electric drill': '電鑽',
  'Frag grenade': '破片手榴彈',
  'Rolactin (very very happy) tablet (BLUE)': '羅樂亭（超級快樂）藥片（藍權限）',
  'Smoke grenade': '煙霧彈',
  'Sticky bandage': '自黏繃帶',
  "IntSec 'report on your friends' loyalty card": '內務安全部「舉報朋友」忠誠卡',
  Whistle: '哨子',
  'Suicide pill': '自殺藥丸',
  'Secret society propaganda': '秘密結社宣傳品',
  '10 foot pole': '十呎長竿',
  'Sandallathon (sleepy) tablet': '舒眠（助眠）藥片',
  'Illegal black-market hallucinogenic tablet': '非法黑市致幻藥片',
  'Gelgernine (very happy) tablet': '潔格寧（非常快樂）藥片',
  'ME card belonging to another citizen': '他人所有的身分信用卡',
  'Uranium fuel rod': '鈾燃料棒',
  'Plastic knife': '塑膠刀',
  'Shaken can of Bouncy Bubble Beverage': '搖過的彈跳氣泡飲料',
  'Geiger counter (BLUE)': '蓋格計數器（藍權限）',
  'Genuine realfood apple': '真正的天然蘋果',
  'Can of black spraypaint': '一罐黑色噴漆',
  'Tube of Cold Fun': '一條冰冷樂趣膏',
  'Gas mask': '防毒面具',
  'Telescopalmine (truth) pill (GREEN)': '吐真（誠實）藥丸（綠權限）',
  'Old Reckoning literature': '舊紀元文學刊物',
  'Stolen gadget - unknown function': '偷來的未知功能小裝置',
  'Communist party membership card': '共產黨員證',
  'Biohazard sign sticker': '生物危害標誌貼紙',
  'Communist propaganda': '共產宣傳品',
  'Secret Society propaganda': '秘密結社宣傳品',
  'Secret Society I.O.U': '秘密結社欠條'
};

// 規則書 p.23 Random Equipment Tables（1-19 裝備，20 = 再擲兩次）
export const RANDOM_EQUIPMENT_TABLES = {
  Common: [
    'Teela-O fanclub badge', 'A pack of rubber bands', 'Folder of very dull documents', 'Can of boot polish',
    'Assorted lengths of wire', 'Can of Bouncy Bubble Beverage', 'Transtube ticket stub (used)', 'Plastic spork',
    'Red balloon', 'Packet of algae chips', 'Visomorpain (happy) tablet', 'Rubber gloves',
    "'Refer to Committee' rubber stamp", 'I Love The Computer badge', 'Safety pin', 'Xanitrick (wakey) tablet',
    'Information leaflet about dangers of mutants', 'Plasticreds (2d20)', 'Corrective glasses'
  ],
  Controversial: [
    'RED laser barrel', 'YELLOW laser barrel', 'Plans of nuclear reactor', 'Can of toxic waste',
    'Spanner', "'Denied' rubber stamp", "'Approved' rubber stamp", 'Plasticreds (1d20x50)',
    'Electric drill', 'Frag grenade', 'Rolactin (very very happy) tablet (BLUE)', 'Smoke grenade',
    'Sticky bandage', "IntSec 'report on your friends' loyalty card", 'Whistle', 'Suicide pill',
    'Secret society propaganda', '10 foot pole', 'Sandallathon (sleepy) tablet'
  ],
  Contraband: [
    'Illegal black-market hallucinogenic tablet', 'Gelgernine (very happy) tablet', 'ME card belonging to another citizen',
    'Uranium fuel rod', 'Plastic knife', 'Shaken can of Bouncy Bubble Beverage',
    'Geiger counter (BLUE)', 'Genuine realfood apple', 'Can of black spraypaint',
    'Tube of Cold Fun', 'Gas mask', 'Telescopalmine (truth) pill (GREEN)',
    'Old Reckoning literature', 'Stolen gadget - unknown function', 'Communist party membership card',
    'Biohazard sign sticker', 'Communist propaganda', 'Secret Society propaganda', 'Secret Society I.O.U'
  ]
};

export function labelServiceGroup(key) {
  return SERVICE_GROUP_LABELS[key] || String(key);
}

export function labelSpecialty(key) {
  return SPECIALTY_LABELS[key] || String(key);
}

export function labelMutantPower(key) {
  return MUTANT_POWER_LABELS[key] || String(key);
}

export function labelSecretSociety(key) {
  return SECRET_SOCIETY_LABELS[key] || String(key);
}

export function labelSecretSkill(key) {
  return SECRET_SKILL_LABELS[key] || String(key);
}

export function labelEquipment(key) {
  return EQUIPMENT_LABELS[key] || String(key);
}

export function rollD20() {
  return Math.floor(Math.random() * 20) + 1;
}

export function rollBaseSkillsRandom() {
  const skills = {};
  BASE_SKILL_KEYS.forEach((k) => {
    const val = Math.ceil(rollD20() / 2);
    skills[k] = val < 4 ? 4 : val;
  });
  return skills;
}

export function rollServiceGroup() {
  const r = rollD20();
  const mapGroup = (n) => {
    if (n <= 2) return 'Armed Forces';
    if (n <= 4) return 'Central Processing Unit';
    if (n <= 6) return 'HPD & Mind Control';
    if (n <= 10) return 'Internal Security';
    if (n <= 13) return 'Production, Logistics & Commissary';
    if (n <= 15) return 'Power Services';
    if (n <= 17) return 'Research & Design';
    if (n <= 19) return 'Technical Services';
    return 'Industrial spy';
  };
  if (r === 7 || r === 8) {
    const cover = mapGroup(rollD20());
    const coverSafe = cover === 'Industrial spy' ? 'Central Processing Unit' : cover;
    return {
      roll: r,
      group: coverSafe,
      display: `${labelServiceGroup(coverSafe)}（實為內務安全部臥底）`,
      actualForSpecialty: 'Internal Security'
    };
  }
  if (r === 20) {
    const actual = mapGroup(Math.min(19, rollD20()));
    const target = mapGroup(Math.min(19, rollD20()));
    return {
      roll: r,
      group: actual,
      display: `${labelServiceGroup(actual)}（間諜／破壞目標：${labelServiceGroup(target)}）`,
      actualForSpecialty: actual
    };
  }
  const g = mapGroup(r);
  return { roll: r, group: g, display: labelServiceGroup(g), actualForSpecialty: g };
}

export function rollMutantPower() {
  const catRoll = rollD20();
  const idxRoll = rollD20();
  const category = catRoll <= 10 ? 'Deviant' : catRoll <= 15 ? 'Dangerous' : 'Disgusting';
  const power = MUTANT_POWERS[category][idxRoll - 1];
  return {
    catRoll,
    idxRoll,
    category,
    power,
    display: `${labelMutantPower(power)}〔${MUTANT_CATEGORY_LABELS[category]}〕`
  };
}

function lookupSociety(group, n) {
  const table = SOCIETY_TABLES[group] || SOCIETY_TABLES['Central Processing Unit'];
  for (const [max, name] of table) {
    if (n <= max) return name;
  }
  return 'Other';
}

export function rollSecretSociety(serviceGroup) {
  const groupKey =
    SERVICE_GROUPS.find((g) => String(serviceGroup || '').startsWith(g) || String(serviceGroup || '').startsWith(labelServiceGroup(g))) ||
    'Central Processing Unit';
  const r = rollD20();
  const raw = lookupSociety(groupKey, r);
  if (raw === 'Illuminati*') {
    const cover = lookupSociety(groupKey, Math.min(17, rollD20()));
    return {
      roll: r,
      society: cover,
      display: `${labelSecretSociety('Illuminati')}（掩護結社：${labelSecretSociety(cover)}）`
    };
  }
  if (raw === 'Undercover agent**') {
    const forWho = lookupSociety(groupKey, Math.min(17, rollD20()));
    const target = lookupSociety(groupKey, Math.min(17, rollD20()));
    return {
      roll: r,
      society: forWho,
      display: `${labelSecretSociety(forWho)}（臥底目標：${labelSecretSociety(target)}）`
    };
  }
  return { roll: r, society: raw, display: labelSecretSociety(raw) };
}

export function rollSecretDegree() {
  const r = rollD20();
  return { roll: r, degree: Math.ceil(r / 4) };
}

export function rollRandomEquipment(tableName) {
  const list = RANDOM_EQUIPMENT_TABLES[tableName] || RANDOM_EQUIPMENT_TABLES.Common;
  const items = [];
  let pending = 1;
  while (pending > 0 && items.length < 6) {
    pending--;
    const r = rollD20();
    if (r === 20) {
      pending += 2;
    } else {
      const rawItem = list[r - 1];
      if (rawItem === 'Plasticreds (2d20)') {
        items.push(`塑膠信用點（${rollD20() + rollD20()} 點）`);
      } else if (rawItem === 'Plasticreds (1d20x50)') {
        items.push(`塑膠信用點（${rollD20() * 50} 點）`);
      } else {
        items.push(labelEquipment(rawItem));
      }
    }
  }
  return items;
}

export function rollHiddenAttributes() {
  const p = rollD20();
  return {
    power: p < 8 ? 8 : p,
    access: Math.ceil(rollD20() / 4)
  };
}

const SAMPLE_NAMES = ['Ben', 'Ken', 'Sue', 'Joe', 'Bob', 'Tim', 'Ada', 'Max', 'Ray', 'Ivy'];
const SAMPLE_SECTORS = ['GOX', 'VLK', 'LKN', 'XTU', 'RON', 'BCN', 'DJO', 'BLG'];
const SAMPLE_TICS = [
  '緊張時會一直舔嘴唇',
  '說話前會先清喉嚨兩次',
  '聽到「共產」就會眨眼',
  '總是不斷檢查雷射槍套',
  '回答問題時會露出過分燦爛的微笑',
  '手指會不自覺敲打桌面'
];

export function generateRandomTroubleshooter(role) {
  const name = `${SAMPLE_NAMES[Math.floor(Math.random() * SAMPLE_NAMES.length)]}-R-${SAMPLE_SECTORS[Math.floor(Math.random() * SAMPLE_SECTORS.length)]}-1`;
  const skills = rollBaseSkillsRandom();
  const sg = rollServiceGroup();
  const mp = rollMutantPower();
  const ss = rollSecretSociety(sg.group);
  const deg = rollSecretDegree();
  const mbd = MBD_OPTIONS[Math.floor(Math.random() * MBD_OPTIONS.length)].value;
  const attrs = rollHiddenAttributes();
  const sgSpecs = SERVICE_GROUP_SPECIALTIES[sg.actualForSpecialty] || SERVICE_GROUP_SPECIALTIES['Central Processing Unit'];
  const pickedSgSpec = sgSpecs[Math.floor(Math.random() * sgSpecs.length)];
  const societySkillHints = SECRET_SKILLS_BY_SOCIETY[ss.society] || SECRET_SKILLS_BY_SOCIETY['Free Enterprise'];

  const specialties = [
    { name: 'Energy Weapons', parent: 'Violence', value: skills.Violence + 4, type: 'vital' }
  ];
  if (pickedSgSpec.name === 'Energy Weapons') {
    specialties[0].value = Math.min(18, skills.Violence + 8);
  } else {
    specialties.push({
      name: pickedSgSpec.name,
      parent: pickedSgSpec.parent,
      value: (skills[pickedSgSpec.parent] || 6) + 4,
      type: 'service_group'
    });
  }

  const secretSkills = {
    Uncommon: { name: labelSecretSkill(societySkillHints.Uncommon), value: rollD20() },
    Unlikely: { name: labelSecretSkill(societySkillHints.Unlikely), value: rollD20() },
    Unhealthy: { name: labelSecretSkill(societySkillHints.Unhealthy), value: rollD20() }
  };

  const commonGear = rollRandomEquipment('Common');
  const tic = SAMPLE_TICS[Math.floor(Math.random() * SAMPLE_TICS.length)];

  return {
    role,
    name,
    service_group: sg.display,
    mbd,
    clearance: 'RED',
    clone_no: 1,
    wound: 'Okay',
    treason: 1,
    perversity: 25,
    credits: 100,
    skills,
    specialties,
    public_gear: ['無槍管雷射槍身', '紅色反光連身服', '1300型個人數位夥伴通訊機', '身分信用卡', ...commonGear].join('、'),
    mutant_power: mp.display,
    secret_society: ss.display,
    secret_degree: deg.degree,
    secret_skills: secretSkills,
    tics: tic,
    hidden_power_attr: attrs.power,
    hidden_access_attr: attrs.access
  };
}