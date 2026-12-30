// NOVA HIGH — all tunable content: city config, powers, skills, enemies,
// crimes, school schedule & quiz banks, cast, story chapters and controls.

export const GAME = {
  title: 'NOVA HIGH',
  subtitle: 'DOUBLE LIFE',
  tagline: 'By day, a student. By night, Meridian City’s last hope.',
  saveKey: 'novahigh_save_v1',
  saveVersion: 1,
  build: '1.0.0',
};

export const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------
export const ROAD_LINES = [-216, -144, -72, 0, 72, 144, 216];
export const STREET_NAMES_X = ['Ash Avenue', 'Bello Street', 'Cedar Row', 'Zik Boulevard', 'Emeka Way', 'Fola Close', 'Harbour Drive'];
export const STREET_NAMES_Z = ['1st Street', 'Okoro Lane', 'Market Street', 'Kola Walk', 'Uzo Crescent', 'Marina Road', 'Signal Street'];

export const WORLD = {
  half: 244,
  roadWidth: 14,
  roadLines: ROAD_LINES,
  block: 58,
  sidewalk: 3,
  blockHalf: 29,
};

export const DISTRICTS = {
  downtown: { name: 'Meridian Downtown', minH: 42, maxH: 112, colors: ['#3c4a63', '#45536e', '#2f3b52', '#54617a'], roof: '#2a3242', accent: '#7fe3ff' },
  commercial: { name: 'Kola Commercial', minH: 16, maxH: 34, colors: ['#5a4a45', '#6b5750', '#4d4340', '#7a6357'], roof: '#332c2a', accent: '#ffcf6b' },
  residential: { name: 'Ash Residential', minH: 10, maxH: 22, colors: ['#7a5c4c', '#8c6b55', '#6d5346', '#9c7a5d'], roof: '#3b2f28', accent: '#ff9d7a' },
  industrial: { name: 'Harbour Works', minH: 8, maxH: 18, colors: ['#4f5a52', '#5d6a5f', '#434c47', '#6b736a'], roof: '#2b312e', accent: '#b6ff8a' },
  park: { name: 'Northgate Park', minH: 0, maxH: 0, colors: [], roof: '#3f6b3a', accent: '#c8ff9e' },
};

// Block index (bx, bz) -> landmark. Anything unlisted is generated.
export const LANDMARKS = [
  { id: 'school', bx: 0, bz: 0, kind: 'school' },
  { id: 'home', bx: 2, bz: 0, kind: 'home' },
  { id: 'tower', bx: 3, bz: 3, kind: 'tower' },
  { id: 'mall', bx: 4, bz: 1, kind: 'mall' },
  { id: 'hospital', bx: 1, bz: 4, kind: 'hospital' },
  { id: 'police', bx: 4, bz: 4, kind: 'police' },
  { id: 'park', bx: 1, bz: 1, kind: 'park' },
  { id: 'park2', bx: 4, bz: 5, kind: 'park' },
  { id: 'industrial', bx: 5, bz: 0, kind: 'industrial' },
  { id: 'hideout', bx: 2, bz: 1, kind: 'hideout' },
];

export const PLACES = {
  school: { name: 'Northgate High', icon: '🏫' },
  home: { name: 'Apartment 4B', icon: '🏠' },
  tower: { name: 'Meridian Tower', icon: '🏙️' },
  mall: { name: 'Grand Meridian Mall', icon: '🛍️' },
  hospital: { name: 'Mercy General Hospital', icon: '🏥' },
  police: { name: 'MCPD Headquarters', icon: '🚓' },
  hideout: { name: 'The Nest (hideout)', icon: '🦅' },
};

// ---------------------------------------------------------------------------
// Player / movement tuning
// ---------------------------------------------------------------------------
export const PLAYER = {
  radius: 0.42,
  height: 1.8,
  walkSpeed: 5.1,
  runSpeed: 8.4,
  heroWalk: 7.2,
  heroRun: 12.2,
  accel: 34,
  airAccel: 12,
  jump: 8.4,
  superJump: 15.5,
  gravity: 27,
  maxFall: 44,
  glideSpeed: 7.5,
  glideFall: 5.5,
  dashSpeed: 26,
  dashTime: 0.22,
  dashCooldown: 1.1,
  slamSpeed: 34,
  stepDistance: 2.2,
  spawn: { x: -36, z: -186 },
};

export const MAX_HEALTH = 100;
export const MAX_STAMINA = 100;
export const MAX_ENERGY = 100;
export const SUSPICION_MAX = 100;

// ---------------------------------------------------------------------------
// Powers & skills
// ---------------------------------------------------------------------------
export const POWERS = [
  { id: 'superJump', name: 'Skybound Leap', icon: '⤒', level: 1, cost: 0, desc: 'Hold jump to launch metres into the air. Land on rooftops.' },
  { id: 'dash', name: 'Afterimage Dash', icon: '»', level: 2, cost: 0, desc: 'Sprint burst that leaves a trail of light. Great for gaps.' },
  { id: 'doubleJump', name: 'Air Step', icon: '⇈', level: 3, cost: 0, desc: 'A second jump in mid-air, cancel into a glide.' },
  { id: 'blast', name: 'Pulse Blast', icon: '✷', level: 4, cost: 0, desc: 'Fire a concussive energy bolt. Aim with the camera.' },
  { id: 'glide', name: 'Wind Rider', icon: '⌁', level: 5, cost: 0, desc: 'Hold jump while falling to glide across the city.' },
  { id: 'slam', name: 'Groundbreaker', icon: '⬇', level: 6, cost: 0, desc: 'Drop like a meteor and shockwave everyone nearby.' },
  { id: 'overdrive', name: 'Overdrive', icon: '⚡', level: 8, cost: 0, desc: 'Slow the world for six seconds. Your cooldowns keep running.' },
];

export const SKILLS = [
  { id: 'power', name: 'Kinetic Output', icon: '💥', max: 5, desc: '+12% punch and blast damage per rank.' },
  { id: 'vitality', name: 'Iron Skin', icon: '❤️', max: 5, desc: '+15 max health per rank.' },
  { id: 'stamina', name: 'Lung Capacity', icon: '🫁', max: 4, desc: '+15 max stamina, faster recovery.' },
  { id: 'energy', name: 'Core Charge', icon: '🔋', max: 4, desc: '+20% energy regeneration per rank.' },
  { id: 'agility', name: 'Light Frame', icon: '🏃', max: 4, desc: '+7% movement speed per rank.' },
  { id: 'stealth', name: 'Ghost Protocol', icon: '🕶️', max: 3, desc: '-18% Suspicion gained per rank.' },
  { id: 'disguise', name: 'Quick Change', icon: '🎒', max: 2, desc: 'Transforming in the open costs 40% less Suspicion per rank.' },
  { id: 'impact', name: 'Shockwave', icon: '🌀', max: 2, desc: '+35% Groundbreaker radius per rank.' },
];

export const REPUTATION_TIERS = [
  { at: 0, name: 'Unknown', icon: '❔' },
  { at: 150, name: 'Local Hero', icon: '🌠' },
  { at: 450, name: 'Neighbourhood Legend', icon: '🔥' },
  { at: 1000, name: 'City Guardian', icon: '🛡️' },
  { at: 2000, name: 'Meridian’s Hope', icon: '🌟' },
];

export const SUITS = [
  { id: 'nova', name: 'Nova Classic', level: 1, rep: 0, suit: '#1b2a6b', accent: '#38f2ff', cape: '#e9305f', emblem: '#ffe75e' },
  { id: 'ember', name: 'Ember Protocol', level: 3, rep: 120, suit: '#3a1020', accent: '#ff8a3d', cape: '#ff3d2e', emblem: '#ffd23d' },
  { id: 'verdant', name: 'Verdant Guard', level: 5, rep: 350, suit: '#0f3a2e', accent: '#68ffa6', cape: '#1e8f63', emblem: '#e8ff7a' },
  { id: 'violet', name: 'Violet Static', level: 6, rep: 500, suit: '#2a1145', accent: '#c084ff', cape: '#7a2bff', emblem: '#ffe0ff' },
  { id: 'ghost', name: 'Ghostline', level: 8, rep: 900, suit: '#e9eef7', accent: '#7fe3ff', cape: '#b9c8dd', emblem: '#ff3d8a' },
  { id: 'aurum', name: 'Aurum Prime', level: 10, rep: 1600, suit: '#2a2109', accent: '#ffd94a', cape: '#ffb800', emblem: '#fff6c2' },
];

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------
export const ENEMY_TYPES = {
  thug: { name: 'Thug', hp: 46, speed: 4.3, damage: 7, reach: 2.3, every: 1.35, radius: 0.45, xp: 18, color: '#3b2f3f', trim: '#c94f4f', score: 20 },
  gunner: { name: 'Gunner', hp: 38, speed: 3.6, damage: 9, reach: 24, every: 2.1, radius: 0.45, xp: 24, color: '#2c3340', trim: '#ffb23d', ranged: true, score: 25 },
  brute: { name: 'Brute', hp: 150, speed: 3.1, damage: 16, reach: 3.0, every: 1.9, radius: 0.85, scale: 1.35, xp: 45, color: '#2f3f34', trim: '#9cff5e', score: 60, knockback: 0.25 },
  drone: { name: 'Drone', hp: 30, speed: 6.0, damage: 7, reach: 18, every: 1.8, radius: 0.5, xp: 26, color: '#222833', trim: '#ff4fd8', ranged: true, flying: true, score: 30 },
  boss: { name: 'The Hollow', hp: 950, speed: 5.0, damage: 22, reach: 3.4, every: 1.5, radius: 1.1, scale: 1.7, xp: 400, color: '#160f24', trim: '#b56bff', score: 0, boss: true, ranged: true },
};

// ---------------------------------------------------------------------------
// Crimes / city alerts
// ---------------------------------------------------------------------------
export const CRIME_TYPES = {
  mugging: {
    name: 'Street Robbery', icon: '🥷', danger: 1, duration: 80,
    enemies: ['thug', 'thug'], hostages: 0, fires: 0,
    reward: { rep: 30, xp: 55, cash: 140 }, trust: -7,
    brief: 'Two thugs are shaking down a shopkeeper on the corner.',
  },
  bank: {
    name: 'Bank Heist', icon: '🏦', danger: 2, duration: 120,
    enemies: ['thug', 'thug', 'gunner'], hostages: 2, fires: 0,
    reward: { rep: 65, xp: 120, cash: 420 }, trust: -12,
    brief: 'An armed crew is clearing out the Meridian Trust vault with hostages inside.',
  },
  fire: {
    name: 'Building Fire', icon: '🔥', danger: 2, duration: 105,
    enemies: [], hostages: 2, fires: 3,
    reward: { rep: 60, xp: 110, cash: 260 }, trust: -10,
    brief: 'A tenement is burning. Two residents are trapped on the upper floors.',
  },
  chase: {
    name: 'Getaway Car', icon: '🚗', danger: 1, duration: 95,
    enemies: [], hostages: 0, fires: 0, getaway: true,
    reward: { rep: 45, xp: 85, cash: 240 }, trust: -8,
    brief: 'Armed robbers are fleeing in a stolen sedan. Stop the car.',
  },
  arms: {
    name: 'Arms Deal', icon: '📦', danger: 2, duration: 115,
    enemies: ['thug', 'gunner', 'gunner'], hostages: 0, fires: 0,
    reward: { rep: 55, xp: 115, cash: 380 }, trust: -11,
    brief: 'A weapons deal is going down in the docks. Shut it down.',
  },
  hostage: {
    name: 'Hostage Crisis', icon: '🎯', danger: 3, duration: 130,
    enemies: ['thug', 'gunner', 'gunner', 'thug'], hostages: 1, fires: 0,
    reward: { rep: 85, xp: 160, cash: 520 }, trust: -14,
    brief: 'A rooftop stand-off: one hostage, four armed suspects. Move fast.',
  },
  drone: {
    name: 'Drone Swarm', icon: '🛸', danger: 3, duration: 110,
    enemies: ['drone', 'drone', 'drone'], hostages: 0, fires: 0,
    reward: { rep: 80, xp: 150, cash: 460 }, trust: -13,
    brief: 'Rogue drones are sweeping the market. Bring them down.',
  },
  copycat: {
    name: 'Copycat', icon: '🎭', danger: 3, duration: 150,
    enemies: ['brute', 'thug', 'gunner'], hostages: 1, fires: 0, special: true,
    reward: { rep: 120, xp: 260, cash: 700 }, trust: -16,
    brief: 'Someone wearing your symbol is robbing the Grand Meridian Mall. Stop the impostor.',
  },
  schoolRaid: {
    name: 'Homecoming Raid', icon: '🎪', danger: 4, duration: 180,
    enemies: ['thug', 'thug', 'gunner', 'brute'], hostages: 2, fires: 0, special: true,
    reward: { rep: 160, xp: 320, cash: 900 }, trust: -20,
    brief: 'The Hollow’s crew is hitting the school dance. Defend Northgate — without blowing your cover.',
  },
  hollow: {
    name: 'The Hollow', icon: '💀', danger: 5, duration: 300,
    enemies: ['boss', 'thug', 'gunner'], hostages: 0, fires: 0, special: true, boss: true,
    reward: { rep: 400, xp: 900, cash: 2500 }, trust: 0,
    brief: 'The Hollow is on the Meridian Tower roof, draining the city grid. End this.',
  },
};

// ---------------------------------------------------------------------------
// Time & school
// ---------------------------------------------------------------------------
export const TIME = {
  minutesPerSecond: 1,
  startMinutes: 7 * 60 + 20,
  schoolStart: 8 * 60 + 15,
  endOfDay: 22 * 60,
  night: 20 * 60,
  dawn: 6 * 60,
};

export const SCHEDULE = [
  { id: 'advisory', name: 'Advisory', room: 'Room 101', subject: 'Homeroom', start: 8 * 60 + 30, end: 9 * 60 + 15 },
  { id: 'science', name: 'Science', room: 'Lab 2', subject: 'Science', start: 9 * 60 + 20, end: 10 * 60 + 35 },
  { id: 'literature', name: 'Literature', room: 'Room 108', subject: 'Literature', start: 10 * 60 + 40, end: 11 * 60 + 55 },
  { id: 'lunch', name: 'Lunch', room: 'Cafeteria', subject: 'Lunch', start: 11 * 60 + 55, end: 12 * 60 + 40, free: true },
  { id: 'maths', name: 'Mathematics', room: 'Room 101', subject: 'Mathematics', start: 12 * 60 + 40, end: 13 * 60 + 55 },
  { id: 'pe', name: 'Phys Ed', room: 'Sports Court', subject: 'PE', start: 14 * 60, end: 14 * 60 + 45 },
];

export const SUBJECTS = ['Science', 'Literature', 'Mathematics', 'PE'];
export const SUBJECT_ICONS = { Homeroom: '🗓️', Science: '🧪', Literature: '📚', Mathematics: '📐', PE: '🏀', Lunch: '🥪' };

export const QUIZ_BANK = {
  Science: [
    { q: 'What is the powerhouse of the cell?', a: ['Nucleus', 'Mitochondrion', 'Ribosome', 'Golgi body'], correct: 1 },
    { q: 'Water boils at what temperature at sea level?', a: ['90°C', '100°C', '110°C', '80°C'], correct: 1 },
    { q: 'Which gas do plants take in for photosynthesis?', a: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], correct: 2 },
    { q: 'What force keeps planets in orbit?', a: ['Magnetism', 'Gravity', 'Friction', 'Tension'], correct: 1 },
    { q: 'The chemical symbol Fe stands for…', a: ['Fluorine', 'Iron', 'Lead', 'Francium'], correct: 1 },
    { q: 'How many bones in the adult human body?', a: ['206', '180', '230', '198'], correct: 0 },
    { q: 'Sound travels fastest through…', a: ['Air', 'Water', 'Steel', 'Vacuum'], correct: 2 },
    { q: 'What is the pH of a neutral solution?', a: ['0', '7', '14', '1'], correct: 1 },
    { q: 'Which planet is the hottest in our solar system?', a: ['Mercury', 'Venus', 'Mars', 'Jupiter'], correct: 1 },
    { q: 'DNA is built from repeating units called…', a: ['Amino acids', 'Nucleotides', 'Lipids', 'Enzymes'], correct: 1 },
  ],
  Literature: [
    { q: 'Who wrote “Things Fall Apart”?', a: ['Wole Soyinka', 'Chinua Achebe', 'Ngũgĩ wa Thiong’o', 'Ben Okri'], correct: 1 },
    { q: 'A comparison using “like” or “as” is a…', a: ['Metaphor', 'Simile', 'Hyperbole', 'Pun'], correct: 1 },
    { q: 'In a story, the turning point is called the…', a: ['Exposition', 'Climax', 'Prologue', 'Denouement'], correct: 1 },
    { q: 'Who wrote “Romeo and Juliet”?', a: ['Charles Dickens', 'William Shakespeare', 'Jane Austen', 'Chaucer'], correct: 1 },
    { q: '“The wind whispered through the trees” is an example of…', a: ['Onomatopoeia', 'Personification', 'Alliteration', 'Irony'], correct: 1 },
    { q: 'A poem of fourteen lines is called a…', a: ['Haiku', 'Sonnet', 'Ode', 'Limerick'], correct: 1 },
    { q: 'The narrator who knows every character’s thoughts is…', a: ['First person', 'Second person', 'Omniscient', 'Unreliable'], correct: 2 },
    { q: 'Who wrote “The Lion and the Jewel”?', a: ['Chinua Achebe', 'Wole Soyinka', 'Femi Osofisan', 'Zulu Sofola'], correct: 1 },
    { q: 'A word that sounds like its meaning is…', a: ['Onomatopoeia', 'Metonymy', 'Synecdoche', 'Litotes'], correct: 0 },
    { q: 'The main character of a story is the…', a: ['Antagonist', 'Protagonist', 'Narrator', 'FoIl'], correct: 1 },
  ],
  PE: [
    { q: 'How many players on a football (soccer) pitch per team?', a: ['9', '10', '11', '12'], correct: 2 },
    { q: 'A marathon is how long?', a: ['21.1 km', '42.2 km', '30 km', '50 km'], correct: 1 },
    { q: 'Which activity best builds cardiovascular endurance?', a: ['Sprinting 20 m', 'Distance running', 'Deadlifting', 'Stretching'], correct: 1 },
    { q: 'How many players start on a basketball team?', a: ['4', '5', '6', '7'], correct: 1 },
    { q: 'Which food group is the body’s fastest energy source?', a: ['Protein', 'Carbohydrate', 'Fat', 'Fibre'], correct: 1 },
    { q: 'What does a warm-up primarily reduce?', a: ['Muscle temperature', 'Injury risk', 'Heart rate', 'Flexibility'], correct: 1 },
    { q: 'A hat-trick in football means scoring…', a: ['Two goals', 'Three goals', 'Four goals', 'One goal'], correct: 1 },
    { q: 'Which is an Olympic sprint event?', a: ['1500 m', '100 m', '5000 m', 'Marathon'], correct: 1 },
  ],
};

export const TEACHERS = {
  Homeroom: { name: 'Ms. Adaora Nwosu', subject: 'Homeroom', line: 'Morning, everyone. Phones away, dreams out.' },
  Science: { name: 'Mr. Femi Adeyemi', subject: 'Science', line: 'Hypothesis first. Explosion second. Always.' },
  Literature: { name: 'Mrs. Halima Bello', subject: 'Literature', line: 'Every hero is a person with a secret. Discuss.' },
  Mathematics: { name: 'Mr. Chidi Eze', subject: 'Mathematics', line: 'Show your working. The answer alone proves nothing.' },
  PE: { name: 'Coach Zara Ahmed', subject: 'PE', line: 'Legs moving, people. The city isn’t going to save itself.' },
};

// ---------------------------------------------------------------------------
// Cast & relationships
// ---------------------------------------------------------------------------
export const CAST = {
  ada: {
    id: 'ada', name: 'Ada Obi', role: 'School journalist', icon: '📰', color: '#ff7ab6',
    spot: 'school-gate', perk: 'tips', perkName: 'Press Pass', perkDesc: 'City alerts reach you 25 seconds earlier.',
    greet: 'Two things I love: a deadline and a mystery. You look like both.',
    lines: [
      { text: 'Heard anything I should know about?', reply: 'Only that half the city swears it saw a flying kid last night. Wild, right?', aff: 8 },
      { text: 'Keep your head down during the drills.', reply: 'You first, mystery boy. I see everything.', aff: 5 },
      { text: 'Can you keep a secret?', reply: 'I keep secrets for a living. Write them down, though.', aff: 10 },
    ],
  },
  tob: {
    id: 'tob', name: 'Tobenna Bello', role: 'Robotics prodigy', icon: '🛠️', color: '#5ee0ff',
    spot: 'school-lab', perk: 'gadget', perkName: 'Tob’s Toolkit', perkDesc: 'Pulse Blast cooldown cut by 25%.',
    greet: 'Careful, that bench is holding four projects and a smoothie.',
    lines: [
      { text: 'Got anything that makes a blast punch harder?', reply: 'I have a capacitor that will absolutely void the warranty. Yours, not mine.', aff: 9 },
      { text: 'You should sleep more.', reply: 'Sleep is a subscription I cancelled. Coffee is the DLC.', aff: 6 },
      { text: 'Need a hand with the servo?', reply: 'Finally, someone with thumbs and free time. Hold this.', aff: 7 },
    ],
  },
  zainab: {
    id: 'zainab', name: 'Zainab “Zee” Ahmed', role: 'Track captain', icon: '🏃', color: '#b9ff6b',
    spot: 'school-court', perk: 'lungs', perkName: 'Captain’s Cardio', perkDesc: '+15 max stamina, faster recovery.',
    greet: 'You’re late. That’s two laps and a very disappointed face.',
    lines: [
      { text: 'Any tips for not gasping after ten seconds?', reply: 'Breathe in on three steps, out on two. Stop holding your breath, tough guy.', aff: 8 },
      { text: 'How do you stay calm before a race?', reply: 'I picture the finish line. Then I picture everyone I’m about to pass.', aff: 6 },
      { text: 'Want to run the bridge loop?', reply: 'You’re on. Loser buys the suya.', aff: 9 },
    ],
  },
  principal: {
    id: 'principal', name: 'Principal Okoro', role: 'Principal', icon: '🛡️', color: '#ffd34a',
    spot: 'school-principal', perk: null,
    greet: 'Attendance, Mr. Cole. Ambition is wonderful. Attendance is mandatory.',
    lines: [
      { text: 'Good morning, sir.', reply: 'It is morning. The “good” part is up to you.', aff: 3 },
      { text: 'About my late arrivals…', reply: 'Arrive earlier. That is the entire disciplinary policy.', aff: 2 },
    ],
  },
};
export const CAST_LIST = ['ada', 'tob', 'zainab'];

// ---------------------------------------------------------------------------
// Story
// ---------------------------------------------------------------------------
export const STORY = [
  {
    id: 'ch1', title: 'First Bell', brief: 'Survive your first day at Northgate High — and still make the evening news.',
    steps: [
      { id: 'reach-school', text: 'Be at Northgate High by 08:15', event: 'arrive-school', count: 1 },
      { id: 'attend-class', text: 'Attend a class (sit at your desk during a period)', event: 'class-attended', count: 1 },
      { id: 'change', text: 'Change into your hero suit, unseen (R)', event: 'transform', count: 1 },
      { id: 'first-crime', text: 'Stop a city crime', event: 'crime-resolved', count: 1 },
    ],
    reward: { rep: 60, xp: 120, cash: 200 },
  },
  {
    id: 'ch2', title: 'Smoke Signals', brief: 'Something is burning on Ash Avenue, and the fire service is two districts behind.',
    steps: [
      { id: 'fire', text: 'Rescue everyone from a building fire', event: 'crime-resolved', match: { type: 'fire' }, count: 1 },
      { id: 'grades', text: 'Keep your average above 65', event: 'day-ended', check: 'grades', count: 1 },
    ],
    reward: { rep: 80, xp: 160, cash: 300 },
  },
  {
    id: 'ch3', title: 'The Vanishing', brief: 'A vault crew is holding hostages at Meridian Trust. The cops are waiting on a miracle.',
    steps: [
      { id: 'bank', text: 'Save the hostages at a bank heist', event: 'crime-resolved', match: { type: 'bank' }, count: 1 },
      { id: 'rep', text: 'Reach 250 reputation', event: 'rep-changed', check: 'rep', count: 1 },
    ],
    reward: { rep: 120, xp: 240, cash: 500 },
  },
  {
    id: 'ch4', title: 'Copycat', brief: 'Someone is wearing your symbol and robbing the Grand Meridian. That ends tonight.',
    steps: [
      { id: 'copycat', text: 'Take down the Copycat at the mall', event: 'crime-resolved', match: { type: 'copycat' }, count: 1 },
      { id: 'talk', text: 'Tell Ada what really happened', event: 'talked', match: { who: 'ada' }, count: 1 },
    ],
    reward: { rep: 150, xp: 300, cash: 650 },
  },
  {
    id: 'ch5', title: 'Homecoming', brief: 'The Hollow’s crew is hitting the school dance. Defend Northgate without giving yourself away.',
    steps: [
      { id: 'raid', text: 'Defend Northgate High at the dance', event: 'crime-resolved', match: { type: 'schoolRaid' }, count: 1 },
      { id: 'suspicion', text: 'Keep Suspicion under 70', event: 'day-ended', check: 'suspicion', count: 1 },
    ],
    reward: { rep: 200, xp: 420, cash: 900 },
  },
  {
    id: 'ch6', title: 'The Hollow', brief: 'He is on the Meridian Tower roof, draining the grid. No camera, no backup, no second takes.',
    steps: [
      { id: 'boss', text: 'Defeat The Hollow on Meridian Tower', event: 'crime-resolved', match: { type: 'hollow' }, count: 1 },
    ],
    reward: { rep: 400, xp: 900, cash: 2000 },
  },
];

// ---------------------------------------------------------------------------
// Help / tips
// ---------------------------------------------------------------------------
export const TIPS = [
  'Changing suits in a quiet alley is safer than changing on the street.',
  'Your cape catches the wind — hold jump while falling to glide.',
  'Rooftops are the fastest way across Meridian. Buildings have solid roofs.',
  'Missing class costs grades and raises Suspicion. The city can wait a bell.',
  'Zainab, Tobenna and Ada each unlock a permanent perk.',
  'Groundbreaker (air + Q) clears a crowd in one landing.',
  'Cars are faster on the ring road. Press F beside one to drive.',
  'A perfect class wipes Suspicion. Grades are armour too.',
  'The Hollow’s drones are fragile but fast. Blast them out of the air.',
  'You cannot attend class in costume. Change back first.',
];

export const CONTROLS = [
  ['WASD', 'Move'],
  ['Mouse', 'Look / aim'],
  ['Shift', 'Sprint · dash in air'],
  ['Space', 'Jump · double jump · hold to glide'],
  ['LMB', 'Punch combo'],
  ['RMB', 'Pulse Blast (once unlocked)'],
  ['Q', 'Groundbreaker in the air'],
  ['E', 'Interact / sit / talk / buy'],
  ['R', 'Transform: student ⇄ Nova'],
  ['F', 'Enter / exit a car'],
  ['Tab', 'Phone & menus'],
  ['M', 'Map'],
  ['Esc', 'Pause'],
  ['F5 / F9', 'Save / load'],
  ['H', 'Help'],
];
