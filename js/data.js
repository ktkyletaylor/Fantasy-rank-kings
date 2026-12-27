// Fantasy Rank Kings: sport configuration and demo player data.
// Every sport shares the same ranking, list and compare mechanics. A sport only
// supplies its groups (hitters/pitchers, offense/defense...), positions and stats.

export const SEASON_LABEL = '2026 stats via FanGraphs · ranks from early 2027 top 300';

export const SPORTS = {
  baseball: {
    id: 'baseball', name: 'Baseball', league: 'MLB', live: true,
    groups: {
      hitters: {
        label: 'Hitters', positions: ['C', '1B', '2B', 'SS', '3B', 'OF', 'DH'],
        stats: [
          ['AGE', 'age'], ['G', 'g'], ['PA', 'pa'], ['R', 'r'], ['H', 'h'], ['HR', 'hr'], ['RBI', 'rbi'], ['SB', 'sb'], ['NSB', 'nsb'],
          ['BB', 'bb'], ['K', 'so'], ['TB', 'tb'], ['XBH', 'xbh'], ['2B', 'b2'], ['3B', 'b3'],
          ['AVG', 'avg'], ['OBP', 'obp'], ['SLG', 'slg'], ['OPS', 'ops'], ['wRC+', 'wrc']
        ],
        defaultCols: ['age', 'avg'],
        compare: ['age', 'r', 'hr', 'rbi', 'sb', 'g', 'ab', 'avg', 'obp', 'slg', 'ops', 'wrc'],
        lowerBetter: ['so']
      },
      pitchers: {
        label: 'Pitchers', positions: ['SP', 'RP'],
        stats: [
          ['AGE', 'age'], ['G', 'g'], ['GS', 'gs'], ['IP', 'ip'], ['W', 'w'], ['L', 'l'], ['QS', 'qs'], ['K', 'k'], ['SV', 'sv'], ['HLD', 'hld'], ['SV+HLD', 'svh'],
          ['ERA', 'era'], ['WHIP', 'whip'], ['K/9', 'k9'], ['BB/9', 'bb9'], ['K/BB', 'kbb'], ['BB', 'bb'], ['HR', 'hra']
        ],
        defaultCols: ['ip', 'era'],
        compare: ['age', 'g', 'ip', 'w', 'k', 'era', 'whip', 'k9', 'bb9', 'kbb'],
        lowerBetter: ['era', 'whip', 'bb9', 'l', 'bb', 'hra']
      }
    },
    filters: { league: ['AL', 'NL'], bats: ['L', 'R', 'S'], throws: ['L', 'R'] }
  },
  football: { id: 'football', name: 'Football', league: 'NFL', live: false },
  basketball: { id: 'basketball', name: 'Basketball', league: 'NBA', live: false },
  hockey: { id: 'hockey', name: 'Hockey', league: 'NHL', live: false }
};

// Club colours, darkened where needed so white type reads on them.
export const TEAMS = {
  ARI: ['#A71930', 'NL'], ATL: ['#CE1141', 'NL'], BAL: ['#C24A0E', 'AL'], BOS: ['#BD3039', 'AL'],
  CHC: ['#0E3386', 'NL'], CWS: ['#27251F', 'AL'], CIN: ['#C6011F', 'NL'], CLE: ['#0C2340', 'AL'],
  COL: ['#33006F', 'NL'], DET: ['#0C2340', 'AL'], HOU: ['#C4501B', 'AL'], KC: ['#004687', 'AL'],
  LAA: ['#BA0021', 'AL'], LAD: ['#005A9C', 'NL'], MIA: ['#00809E', 'NL'], MIL: ['#12284B', 'NL'],
  MIN: ['#002B5C', 'AL'], NYM: ['#002D72', 'NL'], NYY: ['#132448', 'AL'], ATH: ['#003831', 'AL'],
  PHI: ['#BB1828', 'NL'], PIT: ['#27251F', 'NL'], SD: ['#2F241D', 'NL'], SF: ['#A74214', 'NL'],
  SEA: ['#005C5C', 'AL'], STL: ['#B51D36', 'NL'], TB: ['#1F3B66', 'AL'], TEX: ['#003278', 'AL'],
  TOR: ['#134A8E', 'AL'], WSH: ['#AB0003', 'NL']
};

// Kyle (Dec 21): three colour options per club; option 0 is the colour the app used until now.
// Values are the clubs' published brand colours, plus a few deeper shades of my own so white text stays readable.
// [3] = the option Claude would pick ("My pick"); [4] = Kyle's chosen default (Dec 21), used until a device picks its own.
export const TEAM_COLORS = {
  ARI: [['Sedona Red', '#A71930'], ['Black', '#000000'], ['Deep Teal', '#00787C'], 0, 0],
  ATL: [['Red', '#CE1141'], ['Navy', '#13274F'], ['Deep Red', '#9E0D32'], 1, 1],
  BAL: [['Orange', '#C24A0E'], ['Bright Orange', '#DF4601'], ['Black', '#000000'], 0, 0],
  BOS: [['Red', '#BD3039'], ['Navy', '#0C2340'], ['Monster Green', '#0B5E3C'], 0, 0],
  CHC: [['Blue', '#0E3386'], ['Red', '#CC3433'], ['Navy', '#0C2340'], 0, 0],
  CWS: [['Black', '#27251F'], ['Graphite', '#5F656B'], ['Pure Black', '#000000'], 1, 2],
  CIN: [['Red', '#C6011F'], ['Black', '#000000'], ['Deep Red', '#8E0A1A'], 0, 0],
  CLE: [['Navy', '#0C2340'], ['Red', '#E50022'], ['Deep Red', '#A6192E'], 1, 0],
  COL: [['Purple', '#33006F'], ['Black', '#000000'], ['Graphite', '#5F656B'], 0, 0],
  DET: [['Navy', '#0C2340'], ['Orange', '#FA4616'], ['Midnight', '#0A1A2F'], 0, 0],
  HOU: [['Burnt Orange', '#C4501B'], ['Navy', '#002D62'], ['Orange', '#EB6E1F'], 1, 0],
  KC: [['Royal Blue', '#004687'], ['Powder Blue', '#4F86BE'], ['Gold', '#A98A50'], 0, 0],
  LAA: [['Red', '#BA0021'], ['Navy', '#003263'], ['Deep Red', '#862633'], 0, 0],
  LAD: [['Dodger Blue', '#005A9C'], ['Red', '#EF3E42'], ['Deep Blue', '#003E6B'], 0, 0],
  MIA: [['Teal', '#00809E'], ['Miami Blue', '#00A3E0'], ['Black', '#000000'], 0, 0],
  MIL: [['Navy', '#12284B'], ['Gold', '#B68A2E'], ['Royal', '#0A3A82'], 0, 0],
  MIN: [['Navy', '#002B5C'], ['Red', '#D31145'], ['Midnight', '#0B1A33'], 0, 2],
  NYM: [['Blue', '#002D72'], ['Orange', '#FF5910'], ['Black', '#000000'], 0, 0],
  NYY: [['Navy', '#132448'], ['Midnight', '#0C2340'], ['Slate', '#3C4A5C'], 0, 0],
  ATH: [['Green', '#003831'], ['Gold', '#EFB21E'], ['Kelly Green', '#006A4E'], 2, 0],
  PHI: [['Red', '#BB1828'], ['Blue', '#002D72'], ['Bright Red', '#E81828'], 0, 1],
  PIT: [['Black', '#27251F'], ['Gold', '#FDB827'], ['Pure Black', '#000000'], 0, 2],
  SD: [['Brown', '#2F241D'], ['Gold', '#FFC425'], ['Mid Brown', '#5C4334'], 0, 0],
  SF: [['Orange', '#A74214'], ['Bright Orange', '#FD5A1E'], ['Black', '#27251F'], 0, 0],
  SEA: [['Teal', '#005C5C'], ['Navy', '#0C2C56'], ['Silver', '#6E7A83'], 0, 0],
  STL: [['Red', '#B51D36'], ['Navy', '#0C2340'], ['Bright Red', '#C41E3A'], 0, 0],
  TB: [['Navy', '#1F3B66'], ['Light Blue', '#5B8DC9'], ['Deep Navy', '#092C5C'], 0, 1],
  TEX: [['Blue', '#003278'], ['Red', '#C0111F'], ['Deep Navy', '#001E4D'], 0, 0],
  TOR: [['Blue', '#134A8E'], ['Navy', '#1D2D5C'], ['Red', '#E8291C'], 0, 0],
  WSH: [['Red', '#AB0003'], ['Navy', '#14225A'], ['Bright Red', '#CF0A2C'], 0, 0]
};

// Full club names for the player card (Kyle, Dec 19).
export const TEAM_NAME = {
  ARI: 'Arizona Diamondbacks', ATL: 'Atlanta Braves', BAL: 'Baltimore Orioles', BOS: 'Boston Red Sox', CHC: 'Chicago Cubs',
  CWS: 'Chicago White Sox', CIN: 'Cincinnati Reds', CLE: 'Cleveland Guardians', COL: 'Colorado Rockies', DET: 'Detroit Tigers',
  HOU: 'Houston Astros', KC: 'Kansas City Royals', LAA: 'Los Angeles Angels', LAD: 'Los Angeles Dodgers', MIA: 'Miami Marlins',
  MIL: 'Milwaukee Brewers', MIN: 'Minnesota Twins', NYM: 'New York Mets', NYY: 'New York Yankees', ATH: 'Athletics',
  PHI: 'Philadelphia Phillies', PIT: 'Pittsburgh Pirates', SD: 'San Diego Padres', SF: 'San Francisco Giants', SEA: 'Seattle Mariners',
  STL: 'St. Louis Cardinals', TB: 'Tampa Bay Rays', TEX: 'Texas Rangers', TOR: 'Toronto Blue Jays', WSH: 'Washington Nationals',
  FA: 'Free agent'
};

// ---------- data provider ----------
// Player records come from a JSON snapshot (data/mlb-2027-preseason.json).
// Swap that file, or point loadSnapshot at a real API later; the app only
// sees the normalised PLAYERS shape below.
const TEAM_ABBR = {
  'Diamondbacks': 'ARI', 'Braves': 'ATL', 'Orioles': 'BAL', 'Red Sox': 'BOS', 'Cubs': 'CHC', 'White Sox': 'CWS',
  'Reds': 'CIN', 'Guardians': 'CLE', 'Rockies': 'COL', 'Tigers': 'DET', 'Astros': 'HOU', 'Royals': 'KC',
  'Angels': 'LAA', 'Dodgers': 'LAD', 'Marlins': 'MIA', 'Brewers': 'MIL', 'Twins': 'MIN', 'Mets': 'NYM',
  'Yankees': 'NYY', 'Athletics': 'ATH', 'Phillies': 'PHI', 'Pirates': 'PIT', 'Padres': 'SD', 'Giants': 'SF',
  'Mariners': 'SEA', 'Cardinals': 'STL', 'Rays': 'TB', 'Rangers': 'TEX', 'Blue Jays': 'TOR', 'Nationals': 'WSH'
};
// Kyle (Dec 24, "Yes rookie rule. That's how our league rules"): a prospect is anyone still a rookie by MLB's rule: no more
// than 130 career MLB at-bats and no more than 50 innings (days on the roster aren't in our data). Career = data/history.json,
// 2026 included; two-way players count both sides. Players with no MLB line count as zero. Made by
// /mnt/project-files/frk-history/rookies.py; run it again when the player pool or history changes.
// Teruaki Sato counts: he played in Japan, and MLB's rule makes him a rookie (Kyle was told).
export const PROSPECTS = new Set(['kade-anderson', 'teruaki-sato', 'joshua-baez', 'josue-de-paula', 'walker-jenkins', 'kaelen-culpepper',
  'river-ryan', 'charlie-condon', 'quinn-mathews', 'seth-hernandez', 'jesus-made', 'leo-de-vries', 'sebastian-walcott',
  'franklin-arias', 'mike-sirota', 'ricky-tiedemann', 'kevin-alcantara',
  // Kyle (Dec 24, "Can we get the top 20 added?"): MLB Pipeline's top 20 prospects the app lacked. None has played in MLB.
  'eli-willits', 'josuar-gonzalez', 'rainiel-rodriguez', 'ryan-sloan', 'grady-emerson', 'roch-cholowsky', 'eduardo-quintero',
  'theo-gillen', 'vahn-lackey', 'luis-pena', 'alfredo-duno',
  // Kyle (Dec 24, "I would love to have the top 100"): the rest of MLB Pipeline's Top 100, all minor leaguers or rookies.
  'ethan-salas', 'emil-morales', 'ethan-holliday', 'jojo-parker', 'luis-hernandez', 'zyhir-hope', 'caleb-bonemer', 'jackson-flora',
  'ralphy-velazquez', 'gage-wood', 'edward-florentino', 'christian-zazueta', 'arjun-nimmala', 'josiah-hartshorn', 'eric-booth-jr', 'drew-burress',
  'eric-hartman', 'cam-caminiti', 'liam-doyle', 'michael-arroyo', 'tyler-bremner', 'jhonny-level', 'bryce-rainer', 'anthony-eyanson',
  'caden-bodine', 'thomas-white', 'travis-sykora', 'robby-snelling', 'kendry-chourio', 'seaver-king', 'roldy-brito', 'lazaro-montes',
  'marek-houston', 'jamie-arnold', 'tate-southisene', 'aidan-miller', 'felnin-celesten', 'aiva-arquette', 'tyler-bell', 'nathan-flewelling',
  'jacob-lombard', 'jarlin-susana', 'braylon-doughty', 'jefferson-rojas', 'joseph-dzierwa', 'caden-scarborough', 'justin-gonzales', 'kevin-alvarez',
  'francisco-renteria', 'juneiker-caceres', 'cooper-flemming', 'angeibel-gomez', 'cam-cannarella', 'dax-kilby', 'charles-davalan', 'leo-bernal',
  'billy-carlson', 'josh-hammond', 'jonny-farmelo', 'demetrio-crisantes', 'josh-adamczewski', 'josue-briceno', 'derek-curiel', 'owen-ayers',
  'murf-gray', 'nolan-perry', 'gio-rojas', 'caden-hunter', 'brady-ebel', 'ramon-marquez', 'ike-irish', 'bryan-rincon',
  'taitn-gray', 'hayden-alvarez', 'enddy-azocar', 'xavier-neyens']);
// The seven in the first Prospect Watch (Dec 24, before the rookie rule). store.js uses it to tell an untouched list.
export const PROSPECTS_V1 = ['charlie-condon', 'seth-hernandez', 'jesus-made', 'leo-de-vries', 'sebastian-walcott', 'franklin-arias', 'mike-sirota'];
// Kyle (Dec 24): NA tag. His league's rule for keepers at the start of a year: a player still a rookie (the rule above) can be
// kept as NA even if he got the call-up. So NA = PROSPECTS for now. In season NA means "in the minors", which needs roster data
// (not built). Other leagues may differ: see league setup.
// Kyle (Dec 24): "Sato would be a rookie, but not NA": a rookie who came from a top foreign league isn't a minor leaguer.
export const NOT_NA = new Set(['teruaki-sato']);
export const NA_IDS = new Set([...PROSPECTS].filter(id => !NOT_NA.has(id)));
// Kyle (Dec 24): MLB Pipeline prospect ranks, [rank in his team's system, Top 100 rank or null]. Private use only: we'd need
// MLB's permission before a public launch. Team ranks: the clubs' MLB Pipeline Top 30 pages, read Dec 2-15, 2026. Top 100: the
// Oct 2, 2026 update (mlb.com showed the same top 3 on Dec 23); the full list was read on Dec 24 (below). Leave a rank
// out rather than guess. Sirota: No. 17 (see below).
export const PIPELINE = { src: 'MLB Pipeline', asOf: 'Dec ’26', ranks: {
  'jesus-made': [1, 1], 'franklin-arias': [1, 2], 'leo-de-vries': [1, 3], 'sebastian-walcott': [1, 8], 'seth-hernandez': [1, 9],
  'charlie-condon': [3, 56], 'mike-sirota': [3, 17],
  // rookies added with the rookie rule (same sources; Alcantara and Sato are not on their clubs' lists)
  'kade-anderson': [1, 5], 'josue-de-paula': [1, 4], 'walker-jenkins': [1, 13], 'kaelen-culpepper': [3, 31], 'joshua-baez': [3, 57],
  'quinn-mathews': [8, null], 'ricky-tiedemann': [10, null], 'river-ryan': [3, 64],
  // Kyle (Dec 24): the rest of Pipeline's top 20. Top 100 Nos. 1-15 from the Oct 2 update on mlb.com; 16-20 (Gillen, Sirota,
  // Lackey, Pena, Duno) from a Dec 21 copy of the same list. Team ranks follow the Top 100 order within each club, and match
  // the club pages already used above (De Paula, Quintero, Sirota = Dodgers 1-2-3; Jenkins, Lackey, Culpepper = Twins 1-2-3).
  'eli-willits': [1, 6], 'josuar-gonzalez': [1, 7], 'rainiel-rodriguez': [1, 10], 'ryan-sloan': [2, 11], 'grady-emerson': [1, 12],
  'roch-cholowsky': [1, 14], 'eduardo-quintero': [2, 15], 'theo-gillen': [2, 16], 'vahn-lackey': [2, 18], 'luis-pena': [2, 19],
  'alfredo-duno': [1, 20],
  // Kyle (Dec 24, "I would love to have the top 100"): the whole Top 100, read from mlb.com/milb/prospects/2026/top100 (Show Full
  // List) on Dec 24, which also confirmed Nos. 1-20 above and gave Condon 56, Culpepper 31, Baez 57, River Ryan 64. Team ranks
  // for these follow the Top 100 order within each club (the same rule matched every club page checked: Condon 3rd behind
  // Holliday and Brito, Baez 3rd, Ryan 3rd), so a club prospect outside the Top 100 never sits above them.
  'ethan-salas': [1, 21], 'emil-morales': [4, 22], 'ethan-holliday': [1, 23], 'jojo-parker': [1, 24], 'luis-hernandez': [2, 25],
  'zyhir-hope': [1, 26], 'caleb-bonemer': [2, 27], 'jackson-flora': [3, 28], 'ralphy-velazquez': [1, 29], 'gage-wood': [1, 30],
  'edward-florentino': [2, 32], 'christian-zazueta': [5, 33], 'arjun-nimmala': [1, 34], 'josiah-hartshorn': [1, 35], 'eric-booth-jr': [1, 36],
  'drew-burress': [2, 37], 'eric-hartman': [1, 38], 'cam-caminiti': [2, 39], 'liam-doyle': [2, 40], 'michael-arroyo': [3, 41],
  'tyler-bremner': [2, 42], 'jhonny-level': [4, 43], 'bryce-rainer': [2, 44], 'anthony-eyanson': [2, 45], 'caden-bodine': [3, 46],
  'thomas-white': [1, 47], 'travis-sykora': [2, 48], 'robby-snelling': [2, 49], 'kendry-chourio': [1, 50], 'seaver-king': [3, 51],
  'roldy-brito': [2, 52], 'lazaro-montes': [4, 53], 'marek-houston': [4, 54], 'jamie-arnold': [3, 55], 'tate-southisene': [3, 58],
  'aidan-miller': [2, 59], 'felnin-celesten': [5, 60], 'aiva-arquette': [3, 61], 'tyler-bell': [4, 62], 'nathan-flewelling': [4, 63],
  'jacob-lombard': [4, 65], 'jarlin-susana': [4, 66], 'braylon-doughty': [2, 67], 'jefferson-rojas': [1, 68], 'joseph-dzierwa': [3, 69],
  'caden-scarborough': [2, 70], 'justin-gonzales': [2, 71], 'kevin-alvarez': [1, 72], 'francisco-renteria': [3, 73], 'juneiker-caceres': [3, 74],
  'cooper-flemming': [5, 75], 'angeibel-gomez': [2, 76], 'cam-cannarella': [5, 77], 'dax-kilby': [1, 78], 'charles-davalan': [6, 79],
  'leo-bernal': [4, 80], 'billy-carlson': [3, 81], 'josh-hammond': [3, 82], 'jonny-farmelo': [6, 83], 'demetrio-crisantes': [1, 84],
  'josh-adamczewski': [3, 85], 'josue-briceno': [4, 86], 'derek-curiel': [3, 87], 'owen-ayers': [2, 88], 'murf-gray': [4, 89],
  'nolan-perry': [2, 90], 'gio-rojas': [3, 91], 'caden-hunter': [4, 92], 'brady-ebel': [4, 93], 'ramon-marquez': [5, 94],
  'ike-irish': [5, 95], 'bryan-rincon': [4, 96], 'taitn-gray': [6, 97], 'hayden-alvarez': [3, 98], 'enddy-azocar': [6, 99],
  'xavier-neyens': [2, 100] } };
// Cutouts carried over from the earlier prototype (rights not yet cleared; private use only).
const CUTOUTS = new Set(['blake-snell', 'brent-rooker', 'bryan-reynolds', 'bryan-woo', 'cade-cavalli', 'cody-bellinger',
  'drew-rasmussen', 'eury-perez', 'george-kirby', 'joe-ryan', 'ketel-marte', 'kyle-tucker', 'logan-henderson',
  'oneil-cruz', 'reid-detmers', 'riley-greene', 'trea-turner', 'wyatt-langford']);
// ESPN headshots (personal use only: replace or license before any public release).
// Cropped to the same 297x420 shape as the cutouts above; players not listed get a silhouette.
const ESPN_HEADSHOTS = [
  'a-j-ewing', 'aaron-judge', 'alec-burleson', 'alex-bregman', 'andres-munoz', 'andy-pages', 'aroldis-chapman',
  'ben-rice', 'bo-bichette', 'bobby-witt-jr', 'brandon-lowe', 'braxton-ashcraft', 'brice-turang', 'bryce-harper',
  'byron-buxton', 'cade-smith', 'cal-raleigh', 'cam-schlittler', 'carson-benge', 'chandler-simpson', 'chase-burns',
  'chris-sale', 'cj-abrams', 'connor-prielipp', 'corbin-carroll', 'corey-seager', 'cristopher-sanchez',
  'david-bednar', 'daylen-lile', 'drake-baldwin', 'dylan-cease', 'dylan-crews', 'edwin-diaz', 'elly-de-la-cruz',
  'fernando-tatis-jr', 'francisco-lindor', 'freddie-freeman', 'garrett-crochet', 'gavin-williams', 'geraldo-perdomo',
  'gerrit-cole', 'griffin-jax', 'gunnar-henderson', 'henry-bolte', 'hunter-brown', 'hunter-goodman', 'ivan-herrera',
  'jac-caglianone', 'jackson-chourio', 'jackson-merrill', 'jacob-degrom', 'jacob-latz', 'jacob-misiorowski',
  'jake-bauers', 'james-wood', 'jared-jones', 'jarren-duran', 'jazz-chisholm-jr', 'jeremy-pena', 'jesus-luzardo',
  'jesus-made', 'jhoan-duran', 'jj-wetherholt', 'jonathan-aranda', 'jordan-walker', 'jose-ramirez', 'josh-hader',
  'josh-naylor', 'josue-de-paula', 'juan-soto', 'julio-rodriguez', 'junior-caminero', 'justin-wrobleski',
  'kade-anderson', 'kaelen-culpepper', 'kevin-alcantara', 'kevin-mcgonigle', 'konnor-griffin', 'kyle-schwarber',
  'logan-gilbert', 'logan-webb', 'louis-varland', 'luis-garcia-jr', 'luke-keaschall', 'manny-machado', 'mason-miller',
  'mason-montgomery', 'matt-olson', 'max-clark', 'max-fried', 'michael-harris-ii', 'miguel-vargas', 'mike-trout',
  'mookie-betts', 'munetaka-murakami', 'nick-kurtz', 'nolan-mclean', 'otto-lopez', 'parker-messick', 'paul-skenes',
  'payton-tolle', 'pete-alonso', 'pete-crow-armstrong', 'quinn-mathews', 'rafael-devers', 'randy-arozarena',
  'ricky-tiedemann', 'riley-o-brien', 'roman-anthony', 'ronald-acuna-jr', 'sal-stewart', 'sam-antonacci',
  'sebastian-walcott', 'seiya-suzuki', 'shea-langeliers', 'shohei-ohtani', 'shohei-ohtani-p', 'sonny-gray',
  'tarik-skubal', 'trevor-megill', 'trevor-rogers', 'tyler-soderstrom', 'vladimir-guerrero-jr', 'walker-jenkins',
  'william-contreras', 'willson-contreras', 'yandy-diaz', 'yordan-alvarez', 'yoshinobu-yamamoto', 'zach-neto',
  'zack-gelof', 'zack-wheeler', 'zebby-matthews'
];
ESPN_HEADSHOTS.forEach(id => CUTOUTS.add(id));

// Dec 21: the rest of Pouliot's top 300 (same ESPN crop).
const ESPN_HEADSHOTS_300 = [
  'aaron-ashby', 'abner-uribe', 'addison-barger', 'adley-rutschman', 'adrian-morejon', 'alec-bohm', 'andrew-vaughn',
  'austin-riley', 'braden-montgomery', 'brandon-marsh', 'brandon-nimmo', 'brendan-donovan', 'brett-bateman',
  'brett-baty', 'bryan-baker', 'bryce-eldridge', 'bryson-stott', 'caleb-durbin', 'cam-smith', 'carlos-rodon',
  'carter-jensen', 'casey-schmitt', 'ceddanne-rafaela', 'charlie-condon', 'chase-delauter', 'christian-scott',
  'christian-walker', 'christian-yelich', 'cody-ponce', 'cole-carrigg', 'colson-montgomery', 'colt-keith',
  'cooper-pratt', 'corbin-burnes', 'curtis-mead', 'daniel-palencia', 'dansby-swanson', 'daulton-varsho',
  'devin-williams', 'didier-fuentes', 'dillon-dingler', 'dominic-canzone', 'emerson-hancock', 'emilio-pagan',
  'esmerlyn-valdez', 'eugenio-suarez', 'evan-phillips', 'ezequiel-tovar', 'felix-bautista', 'foster-griffin',
  'framber-valdez', 'freddy-peralta', 'gabriel-moreno', 'garrett-mitchell', 'george-lombard-jr', 'george-springer',
  'gleyber-torres', 'grant-taylor', 'hayden-wesneski', 'heriberto-hernandez', 'ian-happ', 'ian-seymour',
  'isaac-paredes', 'jackson-holliday', 'jacob-wilson', 'jake-burger', 'jake-mccarthy', 'jeff-hoffman', 'jj-bleday',
  'jo-adell', 'joe-musgrove', 'jordan-lawlar', 'jordan-westburg', 'jose-altuve', 'jose-soriano', 'josh-bell',
  'josh-jung', 'joshua-baez', 'jung-hoo-lee', 'justin-martinez', 'justin-steele', 'kazuma-okamoto', 'kenley-jansen',
  'kevin-gausman', 'kody-clemens', 'kris-bubic', 'kyle-harrison', 'kyle-karros', 'kyle-leahy', 'kyle-stowers',
  'lars-nootbaar', 'lawrence-butler', 'luis-arraez', 'luis-robert-jr', 'luke-raley', 'mackenzie-gore',
  'maikel-garcia', 'masyn-winn', 'matt-chapman', 'matt-mclain', 'matthew-boyd', 'max-meyer', 'max-muncy',
  'michael-busch', 'michael-king', 'michael-soroka', 'michael-wacha', 'nathan-eovaldi', 'nathaniel-lowe',
  'nick-martinez', 'nico-hoerner', 'noah-cameron', 'noelvi-marte', 'nolan-arenado', 'nolan-schanuel', 'ozzie-albies',
  'raisel-iglesias', 'ranger-suarez', 'river-ryan', 'robert-gasser', 'robert-suarez', 'roki-sasaki', 'royce-lewis',
  'ryan-helsley', 'ryan-o-hearn', 'ryan-weathers', 'samuel-basallo', 'sandy-alcantara', 'shane-mcclanahan',
  'shota-imanaga', 'spencer-jones', 'spencer-steer', 'spencer-torkelson', 'steven-kwan', 'taj-bradley',
  'tanner-bibee', 'taylor-ward', 'teoscar-hernandez', 'tj-rumfield', 'tommy-edman', 'travis-bazzana',
  'trent-grisham', 'trevor-story', 'trey-yesavage', 'troy-melton', 'ty-france', 'tyler-glasnow', 'victor-mesa-jr',
  'vinnie-pasquantino', 'will-smith', 'willy-adames', 'wilyer-abreu', 'xander-bogaerts', 'xavier-edwards'
];
ESPN_HEADSHOTS_300.forEach(id => CUTOUTS.add(id));
// Photos Kyle supplied himself (same crop as the ESPN set).
['seth-hernandez', 'leo-de-vries', 'mike-sirota', 'rainiel-rodriguez', 'eli-willits'].forEach(id => CUTOUTS.add(id));

const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const f3 = n => n.toFixed(3).replace(/^0/, '');
const innings = ip => Math.floor(ip) + Math.round((ip % 1) * 10) / 3;
const splitName = n => { const i = n.indexOf(' '); return [n.slice(0, i), n.slice(i + 1)]; };

function normalise(snap) {
  const seen = new Set();
  const X = snap.extra || { bat: {}, pit: {} };
  const TH = snap.hitterThrows || {};
  return snap.players.map(([rank, name, teamName, rankPos, d]) => {
    const isP = rankPos === 'SP' || rankPos === 'RP';
    let id = (snap.ids && snap.ids[name]) || slug(name); if (seen.has(id)) id += '-p'; seen.add(id);
    const [first, last] = splitName(name);
    const team = TEAM_ABBR[teamName] || 'FA';
    const noLine = d[3] == null || d[4] == null;   // no 2026 MLB line (prospect or missed the season): stats show dashes
    const base = { id, first, last, team, rank, expert: rank <= 300, prospect: noLine, sport: 'baseball', img: CUTOUTS.has(id) };
    if (noLine) {
      const [age, hand, mlbam] = d, D = '–';
      return isP
        ? { ...base, mlbam, pos: [rankPos], age, bats: '', throws: hand, group: 'pitchers', s: { age, ...Object.fromEntries(['g', 'gs', 'ip', 'w', 'l', 'qs', 'k', 'sv', 'hld', 'svh', 'era', 'whip', 'k9', 'bb9', 'kbb', 'bb', 'hra'].map(k => [k, D])) } }
        : { ...base, mlbam, pos: [rankPos], age, bats: hand === 'B' ? 'S' : hand, throws: TH[mlbam] || '', group: 'hitters', s: { age, ...Object.fromEntries(['g', 'pa', 'ab', 'r', 'h', 'hr', 'rbi', 'sb', 'nsb', 'bb', 'so', 'tb', 'xbh', 'b2', 'b3', 'avg', 'obp', 'slg', 'ops', 'wrc'].map(k => [k, D])) } };
    }
    if (isP) {
      const [age, throws, mlbam, g, gs, ip, w, k, bb, sv, era, whip] = d;
      const inn = innings(ip);
      return {
        id, first, last, team, rank, mlbam, pos: [rankPos], age, bats: '', throws, group: 'pitchers', sport: 'baseball', img: CUTOUTS.has(id), expert: rank <= 300,
        s: { age, g, ip: ip.toFixed(1), w, k, sv, era: era.toFixed(2), whip: whip.toFixed(2), k9: (k * 9 / inn).toFixed(1), bb9: (bb * 9 / inn).toFixed(1), kbb: (k / Math.max(bb, 1)).toFixed(2),
          ...pitExtra(X.pit[mlbam], gs, sv, bb) }
      };
    }
    const [age, bats, mlbam, fgPos, g, r, hr, rbi, sb, avg, obp, slg, wrc] = d;
    const pos = [...new Set([rankPos, ...fgPos.split('/')])].filter(x => x !== 'DH' || rankPos === 'DH' || fgPos === 'DH');
    return {
      id, first, last, team, rank, mlbam, pos, age, bats: bats === 'B' ? 'S' : bats, throws: TH[mlbam] || '', group: 'hitters', sport: 'baseball', img: CUTOUTS.has(id), expert: rank <= 300,
      s: { age, g, r, hr, rbi, sb, avg: f3(avg), obp: f3(obp), slg: f3(slg), ops: f3(obp + slg), wrc, ...batExtra(X.bat[mlbam], hr, sb) }
    };
  });
}

// Extra counting stats (second FanGraphs pull). A player missing from it shows dashes for these only.
function batExtra(x, hr, sb) {
  if (!x) return Object.fromEntries(['pa', 'ab', 'h', 'nsb', 'bb', 'so', 'tb', 'xbh', 'b2', 'b3'].map(k => [k, '–']));
  const [pa, ab, h, b2, b3, , bb, so, , cs] = x;
  return { pa, ab, h, nsb: sb - cs, bb, so, tb: h + b2 + 2 * b3 + 3 * hr, xbh: b2 + b3 + hr, b2, b3 };
}
function pitExtra(x, gs, sv, bb) {
  if (!x) return { gs, l: '–', qs: '–', hld: '–', svh: '–', bb, hra: '–' };
  const [l, qs, hld, , , hra] = x;
  return { gs, l, qs, hld, svh: sv + hld, bb, hra };
}

async function loadSnapshot() {
  const res = await fetch(new URL('../data/mlb-2027-preseason.json', import.meta.url));
  return res.json();
}
const SNAP = await loadSnapshot();
export const SOURCES = SNAP.sources;
// "No. 1 prospect" (in his team, which the row already shows) for list rows, "No. 1 Brewers prospect" (+ Top 100) for the card. null when he has no Pipeline rank.
// Kyle (Dec 25, "I know they offer up ETA"): MLB Pipeline's ETA year (when the player is expected in the majors), for all of
// the Top 100, read from mlb.com/milb/prospects/2026/top100 ("Show Full List") on Dec 25, 2026 (raw list:
// frk-history/top100/eta.txt). Prospects outside the Top 100 have none: leave them out rather than guess. Private use only.
PIPELINE.eta = {
  'jesus-made': 2027, 'franklin-arias': 2027, 'leo-de-vries': 2027, 'sebastian-walcott': 2027, 'seth-hernandez': 2028, 'charlie-condon': 2027,
  'mike-sirota': 2027, 'kade-anderson': 2026, 'josue-de-paula': 2026, 'walker-jenkins': 2026, 'kaelen-culpepper': 2026, 'joshua-baez': 2026,
  'river-ryan': 2026, 'eli-willits': 2028, 'josuar-gonzalez': 2029, 'rainiel-rodriguez': 2027, 'ryan-sloan': 2027, 'grady-emerson': 2029,
  'roch-cholowsky': 2027, 'eduardo-quintero': 2028, 'theo-gillen': 2027, 'vahn-lackey': 2028, 'luis-pena': 2028, 'alfredo-duno': 2028,
  'ethan-salas': 2026, 'emil-morales': 2028, 'ethan-holliday': 2029, 'jojo-parker': 2029, 'luis-hernandez': 2029, 'zyhir-hope': 2027,
  'caleb-bonemer': 2027, 'jackson-flora': 2028, 'ralphy-velazquez': 2027, 'gage-wood': 2027, 'edward-florentino': 2028, 'christian-zazueta': 2028,
  'arjun-nimmala': 2028, 'josiah-hartshorn': 2028, 'eric-booth-jr': 2030, 'drew-burress': 2028, 'eric-hartman': 2028, 'cam-caminiti': 2027,
  'liam-doyle': 2027, 'michael-arroyo': 2026, 'tyler-bremner': 2027, 'jhonny-level': 2028, 'bryce-rainer': 2028, 'anthony-eyanson': 2027,
  'caden-bodine': 2027, 'thomas-white': 2027, 'travis-sykora': 2028, 'robby-snelling': 2026, 'kendry-chourio': 2029, 'seaver-king': 2027,
  'roldy-brito': 2028, 'lazaro-montes': 2026, 'marek-houston': 2027, 'jamie-arnold': 2027, 'tate-southisene': 2028, 'aidan-miller': 2027,
  'felnin-celesten': 2028, 'aiva-arquette': 2028, 'tyler-bell': 2029, 'nathan-flewelling': 2028, 'jacob-lombard': 2030, 'jarlin-susana': 2027,
  'braylon-doughty': 2028, 'jefferson-rojas': 2027, 'joseph-dzierwa': 2027, 'caden-scarborough': 2028, 'justin-gonzales': 2028, 'kevin-alvarez': 2029,
  'francisco-renteria': 2030, 'juneiker-caceres': 2029, 'cooper-flemming': 2029, 'angeibel-gomez': 2030, 'cam-cannarella': 2027, 'dax-kilby': 2029,
  'charles-davalan': 2028, 'leo-bernal': 2026, 'billy-carlson': 2029, 'josh-hammond': 2029, 'jonny-farmelo': 2028, 'demetrio-crisantes': 2027,
  'josh-adamczewski': 2027, 'josue-briceno': 2027, 'derek-curiel': 2028, 'owen-ayers': 2027, 'murf-gray': 2027, 'nolan-perry': 2027,
  'gio-rojas': 2029, 'caden-hunter': 2027, 'brady-ebel': 2029, 'ramon-marquez': 2028, 'ike-irish': 2028, 'bryan-rincon': 2028,
  'taitn-gray': 2029, 'hayden-alvarez': 2029, 'enddy-azocar': 2028, 'xavier-neyens': 2029,
};
/** ETA headings for the Prospects board's ETA tiers: one per year, then players with no ETA yet. */
export const etaGroup = id => { const y = PIPELINE.eta[id]; return y ? `ETA ${y}` : 'No ETA yet'; };
export const prospectTag = id => { const r = PIPELINE.ranks[id]; return r ? `No. ${r[0]} prospect` : null; };
export const teamNick = abbr => Object.keys(TEAM_ABBR).find(k => TEAM_ABBR[k] === abbr) || abbr;   // 'BOS' -> 'Red Sox'
export const PLAYERS = normalise(SNAP);
export const BY_ID = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
// Dec 26 (the list said Kade Anderson 21, his card 22): every age comes from the birthday in data/bio.json (the same file and
// sum the card uses), worked out for today, so rows, the Age filter, 25 and Under and Compare all match the card.
// A player with no birthday on file keeps the snapshot's age.
const BIO = await fetch(new URL('../data/bio.json', import.meta.url)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
export const ageFromBirth = ymd => { const [y, m, d] = ymd.split('-').map(Number), now = new Date();
  return now.getFullYear() - y - ((now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) ? 1 : 0); };
PLAYERS.forEach(p => { const b = (p.mlbam && BIO[p.mlbam]) || BIO['@' + p.id]; if (!b || !b[0]) return;
  const a = ageFromBirth(b[0]); p.age = a; if (p.s) p.s.age = a; });
// MLB Pipeline's Top 100 order for the prospects in an order (unranked ones after, in their old order), dealt into the
// prospects' own spots; nobody else moves. Used for the Prospects board's starting order and to undo a Dec 24 swap.
export const pipelineOrder = order => {
  const top = id => (PIPELINE.ranks[id] && PIPELINE.ranks[id][1]) || 999, ps = order.filter(id => PROSPECTS.has(id));
  const want = ps.map((id, i) => [id, i]).sort((a, b) => top(a[0]) - top(b[0]) || a[1] - b[1]).map(x => x[0]);
  let k = 0; return order.map(id => PROSPECTS.has(id) ? want[k++] : id);
};
// Players by Pouliot's rank (p.rank stays his number). Overall keeps it (Kyle, Dec 24: "the prospects could have their own order").
export const RANK_ORDER = PLAYERS.slice().sort((a, b) => a.rank - b.rank).map(p => p.id);
export const SEED_ORDER = RANK_ORDER;
// The Prospects board's starting order (Kyle, Dec 24: "The MiLB top 100 order"): MLB Pipeline's Top 100, then the unranked.
export const PROS_SEED = pipelineOrder(RANK_ORDER).filter(id => PROSPECTS.has(id));
// Kyle (Dec 23): Classic is the default again ("not a fan of Rising Stars considering veterans"). Breaks follow
// STARTS in tiernames.js (how deep each level starts).
export const SEED_TIERS = { overall: [[0, 'The Unmatched'], [3, 'The Elite'], [8, 'The Near Elite'], [16, 'Every Day Starters'], [30, 'Solid Contributors'], [50, 'Upside Plays'], [75, 'Late-Round Values'], [100, 'Bench Depth']] };
// Kyle (Dec 19): tier systems to start from. Per sport, so football etc. can swap their own labels in.
// Classic names follow how deep the tier starts (see STARTS in tiernames.js); the others go by tier order.
export const TIER_SYSTEMS = {
  baseball: [
    // Kyle (Dec 23): Classic is the default (first in this list). Scouting Report stays as a choice.
    { id: 'classic', label: 'Classic', names: ['The Unmatched', 'The Elite', 'The Near Elite', 'Every Day Starters', 'Solid Contributors', 'Upside Plays', 'Late-Round Values', 'Bench Depth'] },
    // Kyle (Dec 20): Scouting Report was the default until Dec 23. With three tiers or fewer it uses the short set; the other names slot in between.
    // Kyle (Dec 20, later): "Replace game changers. And add the stars levels. Keep them all by default": six levels.
    { id: 'scouting', label: 'Scouting Report', names: ['Super Stars', 'Stars', 'Rising Stars', 'Reliable Starters', 'Useful Pieces', 'Long Shots'], three: ['Super Stars', 'Reliable Starters', 'Long Shots'],
      fewer: { 4: ['Super Stars', 'Stars', 'Reliable Starters', 'Long Shots'], 5: ['Super Stars', 'Stars', 'Reliable Starters', 'Useful Pieces', 'Long Shots'] },
      old: ['Game Changers'],
      // Suggested name for a tier added just below each level (top = above Super Stars). Kyle may adjust; always editable.
      top: 'The Unmatched', under: { 'Reliable Starters': 'Solid Contributors', 'Useful Pieces': 'Sleepers', 'Long Shots': 'Deep Cuts' } },
    { id: 'numbered', label: 'Numbered', num: true }
    // Clubhouse and the other collections: js/tiersets.js
  ]
};
// Kyle (Dec 20): how a list's round dividers are named. Draft Board suits draft lists; past five it falls back to Round N.
export const ROUND_STYLES = [
  { id: 'rounds', label: 'Rounds', names: [] },
  { id: 'draft', label: 'Draft Board', names: ['Franchise Picks', 'Priority Picks', 'Core Picks', 'Depth Picks', 'Final Fliers'] }
];
export const TRENDING = ['konnor-griffin', 'kevin-mcgonigle', 'cam-schlittler', 'nick-kurtz', 'payton-tolle', 'sal-stewart', 'zack-gelof'];

export const LIST_ICONS = ['crown', 'flame', 'zzz', 'swap', 'trophy', 'star', 'bolt', 'gem', 'rocket', 'shield', 'heart', 'flag'];
export const LIST_COLORS = ['#2172D1', '#E2532C', '#7A4FD6', '#16A06B', '#D9A400', '#D6336C', '#0B1A33', '#00809E'];
export const LIST_TEMPLATES = [
  ['Breakouts', 'flame', '#E2532C'], ['Sleepers', 'zzz', '#7A4FD6'], ['Players to Trade For', 'swap', '#00809E'],
  // Kyle (Dec 24): three more suggestions. Opinions, so they start empty like the others.
  ['Bounce Backs', 'rocket', '#2172D1'], ['Late Round Steals', 'gem', '#D9A400'], ['Injury Stash', 'bandage', '#D6336C'],
  // Kyle (Dec 24, "pre baked as a suggested one"): 25 and Under is a suggestion that starts filled (5th entry = how to fill it).
  ['25 and Under', 'u25', '#00809E', null, 'under25']
];   // Kyle (Dec 22): MVP picks moved to the Prediction side of the create sheet
// Old plain lists made from the retired MVP suggestions; store.js turns them into real predictions.
export const OLD_PRED_LISTS = { 'AL MVP Predictions': 'al-mvp', 'NL MVP Predictions': 'nl-mvp' };
// Kyle (Dec 22): a template with a 4th entry (an award id from PREDICTIONS) is created as a real prediction list.
export const templateOpts = ([name, icon, color, predict, fill]) => predict
  ? { name, icon, color, kind: 'prediction', predict, predictTitle: name } : { name, icon, color, ...(fill && { fill }) };

// Kyle (Dec 24): 25 and Under, filled from the ages in the app in ranking order, capped at the top 50 (97 players are 25 or
// under). A suggestion in the create sheet (LIST_TEMPLATES): picking it makes an ordinary list already filled this way.
export const UNDER_25 = { id: 'under25', name: '25 and Under', icon: 'u25', color: '#00809E', max: 50 };
export const under25Players = order => order.filter(id => BY_ID[id] && BY_ID[id].age <= 25).slice(0, UNDER_25.max);
export const SYSTEM_LISTS = [
  { id: 'keepers', name: 'Keepers', icon: 'lock', color: '#6B767A', system: true, players: [] },
  { id: 'target', name: 'Target', icon: 'target', color: '#31A906', system: true, players: [] },
  { id: 'watchlist', name: 'Watchlist', icon: 'bolt', color: '#FABD1B', system: true, players: [] },
  // Kyle (Dec 26, "Empty"): starts empty and holds only the prospects he adds; the Prospects board has everyone. Rename it here:
  // store.js load() copies this name and icon onto saved phones.
  { id: 'prospects', name: 'Prospect Watch', icon: 'binoculars', color: '#16A06B', system: true, players: [] },
  { id: 'avoid', name: 'Avoid', icon: 'avoid', color: '#D80101', system: true, players: [] },
  { id: 'compare', name: 'Compare', icon: 'clist', color: '#111B30', system: true, players: [] }
];
// The sample picks these lists had until Dec 23. Only a phone that opened the app before then gets them (store.js load()).
export const OLD_PICKS = {
  watchlist: ['kade-anderson', 'roman-anthony', 'henry-bolte'],
  avoid: ['jarren-duran', 'edwin-diaz', 'garrett-crochet'],
  compare: ['kyle-tucker', 'riley-greene', 'oneil-cruz', 'bryan-reynolds', 'wyatt-langford', 'trea-turner', 'brent-rooker', 'cody-bellinger', 'ketel-marte',
      'cade-cavalli', 'joe-ryan', 'eury-perez', 'logan-henderson', 'drew-rasmussen', 'bryan-woo', 'george-kirby', 'blake-snell', 'reid-detmers']
};

// Blue Ribbon All Stars (Yahoo, 5x5 roto): projected 2027 keepers from Kyle's Sept 28, 2026 draft simulation,
// not submitted declarations. [fantasy team, six regular, NA]. Kyle's team is Brody Jays.
export const LEAGUE = {
  name: 'Blue Ribbon All Stars', mine: 'Brody Jays', asOf: 'Sept 28, 2026 projection',
  teams: [["Brody Jays", ["yordan-alvarez", "nick-kurtz", "pete-alonso", "hunter-goodman", "konnor-griffin", "gavin-williams"], ["kade-anderson", "seth-hernandez"]], ["Q’s Torches", ["aaron-judge", "bobby-witt-jr", "junior-caminero", "ben-rice", "chase-burns", "bryce-harper"], ["kaelen-culpepper"]], ["Help Me De La Cruz", ["elly-de-la-cruz", "jordan-walker", "roman-anthony", "jj-wetherholt", "mason-miller", "parker-messick"], ["jesus-made", "leo-de-vries"]], ["Holly Hills Redbirds", ["vladimir-guerrero-jr", "james-wood", "kevin-mcgonigle", "cristopher-sanchez", "brandon-lowe", "sonny-gray"], ["sebastian-walcott", "walker-jenkins"]], ["MB Indians", ["juan-soto", "ronald-acuna-jr", "cal-raleigh", "sal-stewart", "garrett-crochet", "otto-lopez"], ["franklin-arias", "mike-sirota"]], ["DIRTMAN’s Irish Red", ["fernando-tatis-jr", "jacob-misiorowski", "shea-langeliers", "dylan-cease", "alec-burleson", "freddie-freeman"], ["quinn-mathews"]], ["Murderers Row", ["cj-abrams", "francisco-lindor", "cam-schlittler", "jesus-luzardo", "miguel-vargas", "nolan-mclean"], []], ["SPYDER’S ALLSTARS", ["julio-rodriguez", "chris-sale", "brice-turang", "rafael-devers", "drake-baldwin", "josh-hader"], ["ricky-tiedemann"]], ["Rabbits", ["jose-ramirez", "corbin-carroll", "jackson-chourio", "paul-skenes", "jazz-chisholm-jr", "max-clark"], ["josue-de-paula"]], ["Everybody Hits", ["shohei-ohtani", "tarik-skubal", "gunnar-henderson", "jackson-merrill", "matt-olson", "payton-tolle"], []], ["Yo Mama Mofos", ["yoshinobu-yamamoto", "zack-wheeler", "hunter-brown", "randy-arozarena", "logan-webb", "jhoan-duran"], []], ["Cubs Do It Again", ["pete-crow-armstrong", "kyle-schwarber", "william-contreras", "carson-benge", "geraldo-perdomo", "shohei-ohtani-p"], ["kevin-alcantara"]]],
  // Players Kyle said he liked or wants back (Brody Jays targets doc, Dec 18, 2026).
  targets: ["zebby-matthews", "luke-keaschall", "chandler-simpson", "justin-wrobleski", "connor-prielipp", "riley-o-brien", "jared-jones", "cade-cavalli", "a-j-ewing"]
};
