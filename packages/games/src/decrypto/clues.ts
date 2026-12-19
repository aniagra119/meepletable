import { DECRYPTO_WORDS } from './data.js';

/**
 * Curated thematic, non-leaking clue bank covering every keyword in DECRYPTO_WORDS.
 * Zero clues contain their own keyword or "Cue-" prefixes.
 */
export const WORD_CLUES: Readonly<Record<string, readonly [string, string, string, string]>> = {
  ANCHOR: ['Harbor', 'Heavy', 'Iron', 'Sunk'],
  APPLE: ['Orchard', 'Pie', 'Crisp', 'Isaac'],
  ARCH: ['Curve', 'Span', 'Keystone', 'Portal'],
  ARMOR: ['Knight', 'Plate', 'Shield', 'Steel'],
  ARROW: ['Bow', 'Quiver', 'Point', 'Flight'],
  ASH: ['Ember', 'Volcano', 'Soot', 'Gray'],
  ATLAS: ['Maps', 'Titan', 'Globe', 'Pages'],
  ATTIC: ['Rafters', 'Dusty', 'Roof', 'Storage'],
  AURORA: ['Polar', 'Ribbon', 'Glow', 'North'],
  AXE: ['Chop', 'Timber', 'Handle', 'Lumber'],
  BADGE: ['Pin', 'Sheriff', 'Emblem', 'Honor'],
  BALLOON: ['Helium', 'Float', 'String', 'Pop'],
  BAMBOO: ['Panda', 'Stalk', 'Hollow', 'Shoot'],
  BANANA: ['Peel', 'Yellow', 'Bunch', 'Slip'],
  BANK: ['Vault', 'Loan', 'Teller', 'Deposit'],
  BARN: ['Red', 'Hay', 'Tractor', 'Livestock'],
  BARREL: ['Oak', 'Stave', 'Cask', 'Hoop'],
  BASKET: ['Wicker', 'Weave', 'Picnic', 'Handle'],
  BAT: ['Cave', 'Sonar', 'Swing', 'Dusk'],
  BATTERY: ['Charge', 'Volt', 'Cell', 'Power'],
  BEACH: ['Shore', 'Sand', 'Towel', 'Surf'],
  BEACON: ['Signal', 'Light', 'Coast', 'Warning'],
  BEAR: ['Grizzly', 'Hibernate', 'Paw', 'Honey'],
  BEARD: ['Chin', 'Shave', 'Whiskers', 'Barber'],
  BELL: ['Chime', 'Bronze', 'Tower', 'Ring'],
  BELT: ['Buckle', 'Waist', 'Leather', 'Loop'],
  BENCH: ['Park', 'Slats', 'Sit', 'Press'],
  BICYCLE: ['Pedal', 'Spoke', 'Chain', 'Handlebars'],
  BLADE: ['Sharp', 'Steel', 'Edge', 'Razor'],
  BLANKET: ['Wool', 'Warm', 'Cozy', 'Throw'],
  BLIZZARD: ['Snow', 'Gale', 'Whiteout', 'Freeze'],
  BLOCK: ['Cube', 'Street', 'Tackle', 'Solid'],
  BOARD: ['Plank', 'Chalk', 'Panel', 'Flat'],
  BOAT: ['Hull', 'Oar', 'Sail', 'Dock'],
  BOMB: ['Fuse', 'Blast', 'Defuse', 'Crater'],
  BONE: ['Marrow', 'Calcium', 'Skeleton', 'Hound'],
  BOOK: ['Spine', 'Chapter', 'Shelf', 'Read'],
  BOOT: ['Lace', 'Heel', 'Leather', 'Sole'],
  BOTTLE: ['Glass', 'Cork', 'Neck', 'Label'],
  BOULDER: ['Granite', 'Giant', 'Roll', 'Cliff'],
  BOWL: ['Soup', 'Ceramic', 'Scoop', 'Round'],
  BOX: ['Carton', 'Lid', 'Square', 'Pack'],
  BRAIN: ['Mind', 'Cortex', 'Think', 'Neuron'],
  BRANCH: ['Twig', 'Bough', 'Split', 'Perch'],
  BRASS: ['Trumpet', 'Alloy', 'Polish', 'Gold'],
  BREAD: ['Loaf', 'Crust', 'Bake', 'Yeast'],
  BRICK: ['Kiln', 'Mortar', 'Clay', 'Wall'],
  BRIDGE: ['Span', 'Cable', 'River', 'Cross'],
  BROOM: ['Sweep', 'Bristle', 'Witch', 'Handle'],
  BRUSH: ['Paint', 'Hair', 'Stroke', 'Bristle'],
  BUBBLE: ['Soap', 'Pop', 'Fizz', 'Sphere'],
  BUCKET: ['Pail', 'Well', 'Plastic', 'Carry'],
  BUG: ['Insect', 'Crawl', 'Glitch', 'Beetle'],
  BULB: ['Glow', 'Socket', 'Tulip', 'Glass'],
  BULLET: ['Lead', 'Shell', 'Speed', 'Chamber'],
  BUNK: ['Twin', 'Camp', 'Ladder', 'Bed'],
  BUS: ['Transit', 'Stop', 'Fare', 'Aisle'],
  BUTTER: ['Churn', 'Spread', 'Melt', 'Dairy'],
  BUTTON: ['Stitch', 'Shirt', 'Press', 'Round'],
  CABIN: ['Woods', 'Log', 'Hearth', 'Retreat'],
  CABLE: ['Wire', 'Coax', 'Steel', 'Signal'],
  CACTUS: ['Spine', 'Desert', 'Arid', 'Prickly'],
  CAGE: ['Bars', 'Trap', 'Bird', 'Lock'],
  CAKE: ['Frosting', 'Layer', 'Birthday', 'Slice'],
  CAMERA: ['Lens', 'Shutter', 'Flash', 'Focus'],
  CAMP: ['Tent', 'Fire', 'Smore', 'Summer'],
  CANAL: ['Barge', 'Lock', 'Venice', 'Ditch'],
  CANDLE: ['Wax', 'Wick', 'Flicker', 'Scent'],
  CANNON: ['Powder', 'Pirate', 'Boom', 'Iron'],
  CANOE: ['Paddle', 'Lake', 'Birch', 'Tip'],
  CANVAS: ['Easel', 'Paint', 'Tent', 'Linen'],
  CAPE: ['Hero', 'Cloak', 'Coast', 'Neck'],
  CAPTAIN: ['Helm', 'Crew', 'Rank', 'Skipper'],
  CAR: ['Sedan', 'Hood', 'Drive', 'Wheel'],
  CARD: ['Deck', 'Ace', 'Suit', 'Greeting'],
  CARPET: ['Rug', 'Pile', 'Loom', 'Floor'],
  CARROT: ['Orange', 'Root', 'Rabbit', 'Crunch'],
  CASTLE: ['Moat', 'Turret', 'King', 'Fortress'],
  CAT: ['Purr', 'Whisker', 'Feline', 'Claw'],
  CAVE: ['Grotto', 'Dark', 'Echo', 'Stalactite'],
  CHAIN: ['Link', 'Metal', 'Lock', 'Sequence'],
  CHAIR: ['Seat', 'Backrest', 'Stool', 'Sit'],
  CHALK: ['Dust', 'Board', 'White', 'Sidewalk'],
  CHAMPION: ['Winner', 'Title', 'Trophy', 'First'],
  CHARIOT: ['Roman', 'Wheel', 'Race', 'Steed'],
  CHECK: ['Verify', 'Plaid', 'Mate', 'Signature'],
  CHEESE: ['Cheddar', 'Aging', 'Dairy', 'Mouse'],
  CHERRY: ['Pit', 'Blossom', 'Tart', 'Sundae'],
  CHESS: ['Pawn', 'Rook', 'Knight', 'Check'],
  CHEST: ['Trunk', 'Ribs', 'Treasure', 'Torso'],
  CHIMNEY: ['Flue', 'Smoke', 'Brick', 'Santa'],
  CHIP: ['Crisp', 'Silicon', 'Poker', 'Shard'],
  CHOCOLATE: ['Cocoa', 'Sweet', 'Truffle', 'Dark'],
  CHURCH: ['Steeple', 'Pew', 'Choir', 'Nave'],
  CIRCLE: ['Round', 'Loop', 'Radius', 'Ring'],
  CIRCUS: ['Bigtop', 'Trapeze', 'Clown', 'Tent'],
  CITY: ['Metro', 'Skyline', 'Urban', 'Streets'],
  CLAW: ['Talon', 'Scratch', 'Lobster', 'Sharp'],
  CLAY: ['Pottery', 'Mud', 'Wheel', 'Sculpt'],
  CLIFF: ['Ledge', 'Drop', 'Steep', 'Edge'],
  CLOAK: ['Hood', 'Velvet', 'Shroud', 'Cape'],
  CLOCK: ['Tick', 'Dial', 'Hands', 'Hour'],
  CLOUD: ['Cumulus', 'Vapor', 'Drift', 'Rain'],
  CLOVER: ['Lucky', 'Four', 'Meadow', 'Green'],
  CLOWN: ['Rednose', 'Juggle', 'Jest', 'Honk'],
  CLUB: ['Golf', 'Bat', 'Lounge', 'Spade'],
  COACH: ['Mentor', 'Whistle', 'Team', 'Carriage'],
  COAL: ['Mine', 'Black', 'Fuel', 'Ember'],
  COAST: ['Shore', 'Bluff', 'Tide', 'Border'],
  COAT: ['Wool', 'Lapel', 'Winter', 'Over'],
  COBWEB: ['Spider', 'Attic', 'Silk', 'Dust'],
  CODE: ['Cipher', 'Syntax', 'Secret', 'Key'],
  COFFEE: ['Roast', 'Bean', 'Espresso', 'Mug'],
  COIN: ['Mint', 'Nickel', 'Flip', 'Heads'],
  COMET: ['Tail', 'Orbit', 'Ice', 'Streak'],
  COMPASS: ['North', 'Needle', 'Magnet', 'Bearing'],
  CONE: ['Scoop', 'Pine', 'Traffic', 'Taper'],
  COOKIE: ['Crumb', 'Chip', 'Jar', 'Bake'],
  COPPER: ['Penny', 'Wire', 'Green', 'Metal'],
  CORAL: ['Reef', 'Atoll', 'Pink', 'Ocean'],
  CORD: ['Rope', 'Power', 'Plug', 'Tie'],
  CORK: ['Stopper', 'Wine', 'Float', 'Oak'],
  CORN: ['Cob', 'Kernel', 'Husk', 'Maze'],
  COTTON: ['Soft', 'Bale', 'Fiber', 'Shirt'],
  COUCH: ['Sofa', 'Lounge', 'Cushion', 'Nap'],
  COURT: ['Judge', 'Tennis', 'Royal', 'Trial'],
  COW: ['Milk', 'Herd', 'Grazing', 'Moo'],
  CRAB: ['Pincer', 'Sideways', 'Shell', 'Tide'],
  CRADLE: ['Rock', 'Baby', 'Crib', 'Lullaby'],
  CRANE: ['Hoist', 'Origami', 'Heron', 'Boom'],
  CRATER: ['Impact', 'Moon', 'Rim', 'Pit'],
  CRAYON: ['Wax', 'Color', 'Child', 'Scribble'],
  CREAM: ['Whip', 'Dairy', 'Rich', 'Lotion'],
  CREEK: ['Brook', 'Stream', 'Babble', 'Shallow'],
  CREST: ['Wave', 'Peak', 'Herald', 'Ridge'],
  CRICKET: ['Chirp', 'Wicket', 'Pitch', 'Insect'],
  CROCODILE: ['Swamp', 'Snout', 'Reptile', 'Jaw'],
  CROSS: ['Plus', 'Intersect', 'Bridge', 'Angry'],
  CROW: ['Raven', 'Caw', 'Black', 'Scare'],
  CROWN: ['Royal', 'Jewels', 'Head', 'Monarch'],
  CRYSTAL: ['Quartz', 'Facet', 'Clear', 'Prism'],
  CUBE: ['Dice', 'Six', 'Square', 'Block'],
  CUP: ['Mug', 'Saucer', 'Sip', 'Trophy'],
  CURTAIN: ['Drape', 'Stage', 'Window', 'Draw'],
  CUSHION: ['Pillow', 'Soft', 'Seat', 'Pad'],
  DAGGER: ['Knife', 'Blade', 'Hilt', 'Stab'],
  DAISY: ['Petal', 'White', 'Chain', 'Meadow'],
  DAM: ['Beaver', 'Hydro', 'Wall', 'Flood'],
  DANCE: ['Waltz', 'Rhythm', 'Salsa', 'Step'],
  DART: ['Board', 'Bullseye', 'Throw', 'Fletch'],
  DAWN: ['Sunrise', 'Early', 'First', 'Horizon'],
  DECK: ['Patio', 'Cards', 'Ship', 'Plank'],
  DEER: ['Antler', 'Buck', 'Forest', 'Fawn'],
  DESERT: ['Dune', 'Sahara', 'Arid', 'Mirage'],
  DESK: ['Office', 'Drawer', 'Study', 'Top'],
  DIAMOND: ['Carat', 'Gem', 'Baseball', 'Hard'],
  DICE: ['Roll', 'Pip', 'Chance', 'Six'],
  DINOSAUR: ['Fossil', 'Extinct', 'Scale', 'Roar'],
  DISH: ['Plate', 'Meal', 'Soap', 'Antenna'],
  DOCK: ['Pier', 'Moor', 'Marina', 'Load'],
  DOCTOR: ['Clinic', 'Cure', 'Lab', 'Pulse'],
  DOG: ['Bark', 'Leash', 'Fetch', 'Puppy'],
  DOLL: ['Porcelain', 'Toy', 'Dress', 'House'],
  DOLPHIN: ['Pod', 'Click', 'Swim', 'Smart'],
  DOME: ['Vault', 'Capitol', 'Arc', 'Glass'],
  DOMINO: ['Tile', 'Pip', 'Fall', 'Chain'],
  DONKEY: ['Bray', 'Pack', 'Mule', 'Ears'],
  DOOR: ['Hinge', 'Knob', 'Entry', 'Knock'],
  DRAGON: ['Fire', 'Scale', 'Myth', 'Wing'],
  DRAIN: ['Sink', 'Pipe', 'Swirl', 'Clog'],
  DRAWER: ['Pull', 'Desk', 'Dresser', 'Slide'],
  DREAM: ['Sleep', 'REM', 'Night', 'Wish'],
  DRESS: ['Gown', 'Hem', 'Silk', 'Wear'],
  DRILL: ['Bit', 'Bore', 'Spin', 'Practice'],
  DRONE: ['Rotor', 'Hover', 'Buzz', 'Remote'],
  DROP: ['Fall', 'Liquid', 'Rain', 'Release'],
  DRUM: ['Beat', 'Snare', 'Skin', 'Percussion'],
  DUCK: ['Quack', 'Pond', 'Waddle', 'Feathers'],
  DUNE: ['Sand', 'Ridge', 'Wind', 'Desert'],
  DUST: ['Speck', 'Sweep', 'Dry', 'Lint'],
  EAGLE: ['Talon', 'Soar', 'Bald', 'Eyrie'],
  EAR: ['Lobe', 'Hear', 'Sound', 'Drum'],
  EARTH: ['Planet', 'Soil', 'Terra', 'Orbit'],
  ECHO: ['Repeat', 'Canyon', 'Bounce', 'Voice'],
  ECLIPSE: ['Shadow', 'Solar', 'Lunar', 'Block'],
  EGG: ['Shell', 'Yolk', 'Hatch', 'Nest'],
  ELBOW: ['Joint', 'Bend', 'Arm', 'Funny'],
  ELEPHANT: ['Trunk', 'Tusk', 'Savanna', 'Gray'],
  ELEVATOR: ['Lift', 'Shaft', 'Floor', 'Button'],
  ELM: ['Shade', 'Tree', 'Bark', 'Leaf'],
  EMERALD: ['Green', 'Gem', 'Jewel', 'Cut'],
  ENGINE: ['Motor', 'Piston', 'Steam', 'Rev'],
  ENVELOPE: ['Stamp', 'Seal', 'Mail', 'Fold'],
  ERASER: ['Rub', 'Pencil', 'Rubber', 'Mistake'],
  EYE: ['Iris', 'Pupil', 'Blink', 'See'],
  FABRIC: ['Cloth', 'Weave', 'Text', 'Sew'],
  FACTORY: ['Plant', 'Assembly', 'Shift', 'Smoke'],
  FAIR: ['Carnival', 'Just', 'Ride', 'Booth'],
  FALCON: ['Dive', 'Hawk', 'Hunt', 'Hood'],
  FAN: ['Blade', 'Breeze', 'Cheer', 'Fold'],
  FANG: ['Vampire', 'Snake', 'Tooth', 'Sharp'],
  FARM: ['Crop', 'Barn', 'Tractor', 'Harvest'],
  FEATHER: ['Plume', 'Quill', 'Light', 'Bird'],
  FENCE: ['Picket', 'Yard', 'Post', 'Border'],
  FERN: ['Frond', 'Shade', 'Forest', 'Spore'],
  FERRY: ['Cross', 'Harbor', 'Deck', 'Shuttle'],
  FEVER: ['Warm', 'Therm', 'Flu', 'Chills'],
  FIELD: ['Meadow', 'Crop', 'Pitch', 'Open'],
  FIG: ['Sweet', 'Seed', 'Fruit', 'Leaf'],
  FILE: ['Folder', 'Cabinet', 'Rasp', 'Save'],
  FILM: ['Reel', 'Cinema', 'Frame', 'Script'],
  FILTER: ['Strain', 'Clean', 'Screen', 'Lens'],
  FIN: ['Shark', 'Swim', 'Paddle', 'Dorsal'],
  FIRE: ['Flame', 'Spark', 'Heat', 'Smoke'],
  FISH: ['Gill', 'Scale', 'Swim', 'Hook'],
  FLAG: ['Banner', 'Pole', 'Wave', 'Emblem'],
  FLAME: ['Blaze', 'Flicker', 'Torch', 'Burn'],
  FLASH: ['Strobe', 'Quick', 'Bright', 'Bolt'],
  FLASK: ['Vial', 'Hip', 'Lab', 'Glass'],
  FLEET: ['Ships', 'Navy', 'Fast', 'Armada'],
  FLIGHT: ['Soar', 'Airline', 'Wing', 'Gate'],
  FLOOD: ['Surge', 'Overflow', 'Rain', 'Levee'],
  FLOOR: ['Plank', 'Tile', 'Story', 'Ground'],
  FLOUR: ['Mill', 'White', 'Dough', 'Bake'],
  FLOWER: ['Bloom', 'Petal', 'Scent', 'Stem'],
  FLUTE: ['Reed', 'Pipe', 'Blow', 'Melody'],
  FOAM: ['Froth', 'Surf', 'Suds', 'Sponge'],
  FOG: ['Mist', 'Haze', 'Cloud', 'Thick'],
  FOIL: ['Tin', 'Fencing', 'Wrap', 'Shiny'],
  FOLD: ['Crease', 'Origami', 'Bend', 'Poker'],
  FOREST: ['Woods', 'Pine', 'Canopy', 'Trees'],
  FORK: ['Prong', 'Utensil', 'Road', 'Dine'],
  FORT: ['Keep', 'Wall', 'Guard', 'Blanket'],
  FOSSIL: ['Amber', 'Ancient', 'Rock', 'Bone'],
  FOUNTAIN: ['Spray', 'Plaza', 'Coin', 'Jet'],
  FOX: ['Sly', 'Brush', 'Den', 'Russet'],
  FRAME: ['Border', 'Photo', 'Beam', 'Wall'],
  FROST: ['Rime', 'Cold', 'Ice', 'Morning'],
  FRUIT: ['Orchard', 'Sweet', 'Ripe', 'Juice'],
  FUEL: ['Gas', 'Burn', 'Tank', 'Energy'],
  FURNACE: ['Heat', 'Blast', 'Coal', 'Warm'],
  GALAXY: ['Spiral', 'Stars', 'Milky', 'Cosmos'],
  GALLERY: ['Museum', 'Exhibit', 'Art', 'Hall'],
  GAME: ['Play', 'Rule', 'Score', 'Board'],
  GARAGE: ['Car', 'Park', 'Door', 'Tool'],
  GARDEN: ['Bloom', 'Soil', 'Hose', 'Weed'],
  GARLIC: ['Clove', 'Bulb', 'Vampire', 'Savory'],
  GATE: ['Latch', 'Entry', 'Fence', 'Arch'],
  GAUGE: ['Meter', 'Dial', 'Measure', 'Scale'],
  GAZE: ['Stare', 'Look', 'Long', 'Eyes'],
  GEAR: ['Cog', 'Tooth', 'Shift', 'Machine'],
  GEM: ['Jewel', 'Facet', 'Ruby', 'Carat'],
  GHOST: ['Spirit', 'Sheet', 'Haunt', 'Boo'],
  GIANT: ['Huge', 'Titan', 'Tall', 'Beanstalk'],
  GIFT: ['Wrap', 'Ribbon', 'Bow', 'Present'],
  GIRAFFE: ['Neck', 'Spots', 'Tall', 'Leaf'],
  GLACIER: ['Ice', 'Slow', 'Polar', 'Melt'],
  GLASS: ['Pane', 'Clear', 'Sip', 'Break'],
  GLIDE: ['Soar', 'Skate', 'Smooth', 'Drift'],
  GLOBE: ['Sphere', 'World', 'Spin', 'Atlas'],
  GLOVE: ['Hand', 'Mitten', 'Catch', 'Winter'],
  GLUE: ['Stick', 'Paste', 'Bond', 'Craft'],
  GOAT: ['Horn', 'Climb', 'Bleat', 'Cheese'],
  GOLD: ['Bullion', 'Karats', 'Au', 'Trophy'],
  GOLF: ['Tee', 'Putt', 'Club', 'Green'],
  GONG: ['Strike', 'Bronze', 'Resonate', 'Bell'],
  GOOSE: ['Honk', 'Flock', 'Down', 'Waddle'],
  GRAPE: ['Vine', 'Wine', 'Cluster', 'Raisin'],
  GRAPH: ['Plot', 'Axis', 'Chart', 'Node'],
  GRASS: ['Lawn', 'Blade', 'Green', 'Mow'],
  GRAVEL: ['Pebble', 'Drive', 'Crush', 'Stone'],
  GRAVITY: ['Fall', 'Pull', 'Orbit', 'Mass'],
  GREENHOUSE: ['Glass', 'Plant', 'Warm', 'Grow'],
  GRILL: ['Char', 'BBQ', 'Grate', 'Sear'],
  GUARD: ['Sentry', 'Protect', 'Post', 'Watch'],
  GUITAR: ['Strings', 'Fret', 'Strum', 'Acoustic'],
  GULF: ['Bay', 'Water', 'Gap', 'Coast'],
  GUM: ['Chew', 'Mint', 'Bubble', 'Sticky'],
  HAMMER: ['Nail', 'Mallet', 'Pound', 'Claw'],
  HAMMOCK: ['Sway', 'Net', 'Nap', 'Trees'],
  HAND: ['Palm', 'Finger', 'Wrist', 'Grip'],
  HARBOR: ['Port', 'Dock', 'Bay', 'Ships'],
  HARP: ['Strings', 'Pluck', 'Angel', 'Lyre'],
  HAT: ['Brim', 'Cap', 'Crown', 'Wear'],
  HAWK: ['Raptor', 'Talon', 'Keen', 'Soar'],
  HAY: ['Bale', 'Straw', 'Barn', 'Dry'],
  HEART: ['Pulse', 'Beat', 'Love', 'Core'],
  HELMET: ['Visor', 'Protect', 'Head', 'Bike'],
  HERB: ['Basil', 'Spice', 'Leaf', 'Garden'],
  HERO: ['Brave', 'Save', 'Cape', 'Legend'],
  HIGHWAY: ['Lane', 'Speed', 'Toll', 'Interstate'],
  HILL: ['Slope', 'Knoll', 'Climb', 'Grass'],
  HINGE: ['Pivot', 'Door', 'Creak', 'Pin'],
  HIVE: ['Bees', 'Honey', 'Comb', 'Buzz'],
  HOCKEY: ['Puck', 'Rink', 'Stick', 'Ice'],
  HOLLOW: ['Empty', 'Cavity', 'Log', 'Echo'],
  HONEY: ['Nectar', 'Sweet', 'Gold', 'Bear'],
  HOOD: ['Bonnet', 'Cowl', 'Parka', 'Cover'],
  HOOK: ['Curve', 'Catch', 'Bait', 'Pirate'],
  HOOP: ['Ring', 'Rim', 'Dunk', 'Hula'],
  HORIZON: ['Skyline', 'Dawn', 'Far', 'Dusk'],
  HORN: ['Brass', 'Antler', 'Honk', 'Trumpet'],
  HORSE: ['Saddle', 'Mane', 'Gallop', 'Hoof'],
  HOSE: ['Nozzle', 'Water', 'Coil', 'Garden'],
  HOTEL: ['Lobby', 'Suite', 'Keycard', 'Stay'],
  HOURGLASS: ['Sand', 'Flip', 'Time', 'Glass'],
  HOUSE: ['Roof', 'Home', 'Porch', 'Walls'],
  HULL: ['Keel', 'Ship', 'Shell', 'Bow'],
  ICEBERG: ['Polar', 'Float', 'Tip', 'Frozen'],
  ICICLE: ['Eave', 'Drip', 'Frozen', 'Spike'],
  IGLOO: ['Arctic', 'Dome', 'Snow', 'Shelter'],
  INK: ['Quill', 'Pen', 'Squid', 'Stain'],
  INN: ['Tavern', 'Lodge', 'Host', 'Room'],
  INSECT: ['Six', 'Bug', 'Antenna', 'Crawl'],
  IRON: ['Press', 'Steel', 'Ore', 'Rust'],
  ISLAND: ['Atoll', 'Shore', 'Isolated', 'Palm'],
  IVORY: ['Tusk', 'Cream', 'Piano', 'Carve'],
  JACKET: ['Zipper', 'Collar', 'Sleeve', 'Coat'],
  JADE: ['Green', 'Carve', 'Stone', 'Dynasty'],
  JAIL: ['Cell', 'Bars', 'Bail', 'Lock'],
  JAR: ['Lid', 'Mason', 'Pickle', 'Glass'],
  JAW: ['Chin', 'Bite', 'Hinge', 'Bone'],
  JAZZ: ['Swing', 'Sax', 'Blues', 'Impro'],
  JELLY: ['Jam', 'Wobble', 'Fish', 'Spread'],
  JET: ['Stream', 'Turbine', 'Fast', 'Plane'],
  JEWEL: ['Gem', 'Crown', 'Sparkle', 'Stone'],
  JIGSAW: ['Puzzle', 'Piece', 'Fit', 'Cut'],
  JOCKEY: ['Silks', 'Derby', 'Ride', 'Small'],
  JOKER: ['Wild', 'Fool', 'Card', 'Jest'],
  JOURNAL: ['Diary', 'Log', 'Notes', 'Entry'],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Returns 4 thematic non-leaking clues for any word in DECRYPTO_WORDS.
 */
export function getCluesForWord(word: string): readonly [string, string, string, string] {
  const upper = word.toUpperCase();
  const known = WORD_CLUES[upper];
  if (known) return known;
  // Safe deterministic fallback if a custom word list is ever added
  return ['Object', 'Symbol', 'Memory', 'Concept'];
}

/**
 * Computes lexical/thematic affinity between a clue and a known keyword
 * (plus any previously revealed clues in that keyword's column).
 */
export function scoreClueForKeyword(
  clue: string,
  keyword: string,
  priorClues: readonly string[] = [],
): number {
  const cLower = clue.toLowerCase().trim();
  const cTokens = tokenize(cLower);
  const kwUpper = keyword.toUpperCase();
  const bank = getCluesForWord(kwUpper).map((x) => x.toLowerCase());
  const bankTokens = new Set(bank.flatMap((x) => tokenize(x)));

  let score = 0;

  // Exact match with thematic clue bank
  if (bank.includes(cLower)) score += 100;

  // Token overlap with bank clues
  for (const tok of cTokens) {
    if (bankTokens.has(tok)) score += 45;
    // Soft prefix stem match (e.g., "harbors" <-> "harbor")
    for (const bt of bankTokens) {
      if (tok.length >= 4 && bt.length >= 4 && (tok.startsWith(bt) || bt.startsWith(tok))) {
        score += 20;
      }
    }
  }

  // Overlap with previous clues observed in this column
  for (const prev of priorClues) {
    const pLower = prev.toLowerCase().trim();
    if (pLower === cLower) score += 25;
    const pTokens = tokenize(pLower);
    for (const tok of cTokens) {
      if (pTokens.includes(tok)) score += 15;
    }
  }

  return score;
}

/**
 * Zero-cheat opponent interception helper: given ONLY a column's previously
 * revealed clues (never reading opponent secret keywords!), estimates how well
 * a new clue fits that column by projecting onto candidate words in DECRYPTO_WORDS.
 */
export function scoreClueAgainstHistory(
  clue: string,
  columnHistory: readonly string[],
): number {
  if (columnHistory.length === 0) return 0;

  const cTokens = new Set(tokenize(clue));
  const hTokens = new Set(columnHistory.flatMap((h) => tokenize(h)));
  let direct = 0;
  for (const tok of cTokens) {
    if (hTokens.has(tok)) direct += 20;
  }

  // Find words in DECRYPTO_WORDS whose thematic clue bank best explains columnHistory
  let semanticScore = 0;
  let hits = 0;
  for (const word of DECRYPTO_WORDS) {
    const bank = getCluesForWord(word).map((x) => x.toLowerCase());
    let histMatches = 0;
    for (const prev of columnHistory) {
      const pLower = prev.toLowerCase().trim();
      if (bank.includes(pLower)) histMatches += 1;
    }
    if (histMatches === 0) continue;
    // Does the new clue also belong to that same candidate word's clue bank?
    const cLower = clue.toLowerCase().trim();
    if (bank.includes(cLower)) {
      semanticScore += histMatches * 25;
      hits += 1;
    } else {
      const bankToks = new Set(bank.flatMap((b) => tokenize(b)));
      for (const tok of cTokens) {
        if (bankToks.has(tok)) {
          semanticScore += histMatches * 10;
          hits += 1;
        }
      }
    }
  }

  return direct + (hits > 0 ? semanticScore / Math.sqrt(hits) : 0);
}
