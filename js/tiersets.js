// Kyle (Dec 24, "a ton of tier names... we could still have collections"): collections of tier names, best to worst, 12 each. `for` = only offered on those boards.
const HIT = ['hitters', 'C', '1B', '2B', 'SS', '3B', 'OF', 'DH', 'UTIL'];
export const COLLECTIONS = [
  ['rotation', 'The Rotation', ['True Aces', 'Number Ones', 'Front-Line Starters', 'Big-Game Arms', 'Number Twos', 'Mid-Rotation Arms', 'Innings Eaters', 'Back-End Starters', 'Streamers', 'Spot Starters', 'Swingmen', 'Bullpen Days'], ['pitchers', 'SP']],
  ['bullpen', 'The Bullpen', ['Lights Out', 'Lockdown Closers', 'Door Slammers', 'Ninth-Inning Locks', 'Steady Closers', 'Shared Saves', 'Next in Line', 'Setup Arms', 'Holds Help', 'Middle Relief', 'Long Relief', 'Mop-Up Duty'], ['RP']],
  ['lineup', 'The Lineup', ['MVP Bats', 'Middle of the Order', 'Cleanup Hitters', 'Table Setters', 'Everyday Bats', 'Lineup Regulars', 'Bottom of the Order', 'Platoon Bats', 'Bench Bats', 'Pinch Hitters', 'Cage Work', 'Cold Bats'], HIT],
  ['draftday', 'Draft Day', ['Franchise Picks', 'First-Rounders', 'Core Picks', 'Priority Picks', 'Reach for Them', 'Middle-Rounders', 'Value Picks', 'Depth Picks', 'Late-Rounders', 'Last-Round Fliers', 'Queue Fillers', 'Undrafted']],
  ['clubhouse', 'Clubhouse', ['Hall of Famers', 'MVPs', 'All-Stars', 'Team Captains', 'Everyday Starters', 'Regulars', 'Role Players', 'Platoon Players', 'Bench', 'Call-Ups', 'Waiver Wire', 'Open Tryouts']],
  ['court', 'Royal Court', ['The Throne', 'Royalty', 'The Inner Court', 'Nobility', 'Knights', 'Castle Guard', 'Loyal Subjects', 'Squires', 'Townsfolk', 'Court Jesters', 'Outside the Gates', 'The Dungeon']],
  ['cards', 'Card Shop', ['The Grails', 'Gem Mint', 'Case Hits', 'Chase Cards', 'Short Prints', 'Refractors', 'Binder Keepers', 'Inserts', 'Base Cards', 'Dollar Box', 'Commons', 'Bulk Bin']],
  ['talk', 'Plain Talk', ['Build Around Them', 'Can’t Miss', 'Love Them', 'Happy to Have', 'Start Every Day', 'Solid, Not Flashy', 'Fill a Need', 'Worth a Look', 'Only If They Fall', 'Break Glass', 'Someone Else’s Problem', 'Hard Pass']],
  ['seats', 'Best Seats', ['Owner’s Suite', 'Front Row', 'Behind the Plate', 'Dugout Seats', 'Club Level', 'Field Level', 'Baseline Seats', 'Mezzanine', 'Upper Deck', 'Bleachers', 'Standing Room', 'Parking Lot']],
  ['movies', 'Box Office', ['Headliners', 'Main Attractions', 'Showstoppers', 'Leading Roles', 'Co-Stars', 'Supporting Cast', 'Character Actors', 'Cameos', 'Understudies', 'Extras', 'Straight to Video', 'Cut Scenes']],
  ['price', 'Price Tag', ['Break the Bank', 'Top Dollar', 'Worth Every Penny', 'Full Price', 'Fair Deals', 'Good Buys', 'Bargains', 'Discount Rack', 'Dollar Players', 'Clearance', 'Free Samples', 'Returns']],
  ['market', 'Stock Market', ['Blue Chips', 'Market Leaders', 'Safe Money', 'Strong Buys', 'Steady Dividends', 'Long Holds', 'Fair Value', 'Buy the Dip', 'Speculative Buys', 'Penny Stocks', 'Lottery Tickets', 'Sell Orders']],
  ['bases', 'Extra Bases', ['Grand Slams', 'Walk-Off Homers', 'Home Runs', 'Triples', 'Doubles', 'Singles', 'Walks', 'Sac Flies', 'Bunts', 'Foul Tips', 'Pop-Ups', 'Strikeouts']],
  ['climb', 'The Climb', ['The Summit', 'Rarefied Air', 'Above the Clouds', 'High Camp', 'The Ridge', 'Steady Climbers', 'Halfway Up', 'Base Camp', 'The Foothills', 'The Trailhead', 'Still Packing', 'Lost in the Woods']],
  ['grades', 'Report Card', ['Straight A’s', 'Top of the Class', 'Honor Roll', 'Dean’s List', 'Solid B’s', 'Good Effort', 'Passing Grades', 'Extra Credit', 'Needs Work', 'Summer School', 'Detention', 'Expelled']]
].map(([id, label, names, only]) => ({ id, label, names, only, theme: true, depth: Object.fromEntries(names.map((n, i) => [n, i * 9 / 11])) }));
