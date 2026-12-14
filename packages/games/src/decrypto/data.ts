import type { CodeTriple } from './types.js';

export const DECRYPTO_WORDS: readonly string[] = [
  'ANCHOR', 'APPLE', 'ARCH', 'ARMOR', 'ARROW', 'ASH', 'ATLAS', 'ATTIC', 'AURORA', 'AXE',
  'BADGE', 'BALLOON', 'BAMBOO', 'BANANA', 'BANK', 'BARN', 'BARREL', 'BASKET', 'BAT', 'BATTERY',
  'BEACH', 'BEACON', 'BEAR', 'BEARD', 'BELL', 'BELT', 'BENCH', 'BICYCLE', 'BLADE', 'BLANKET',
  'BLIZZARD', 'BLOCK', 'BOARD', 'BOAT', 'BOMB', 'BONE', 'BOOK', 'BOOT', 'BOTTLE', 'BOULDER',
  'BOWL', 'BOX', 'BRAIN', 'BRANCH', 'BRASS', 'BREAD', 'BRICK', 'BRIDGE', 'BROOM', 'BRUSH',
  'BUBBLE', 'BUCKET', 'BUG', 'BULB', 'BULLET', 'BUNK', 'BUS', 'BUTTER', 'BUTTON', 'CABIN',
  'CABLE', 'CACTUS', 'CAGE', 'CAKE', 'CAMERA', 'CAMP', 'CANAL', 'CANDLE', 'CANNON', 'CANOE',
  'CANVAS', 'CAPE', 'CAPTAIN', 'CAR', 'CARD', 'CARPET', 'CARROT', 'CASTLE', 'CAT', 'CAVE',
  'CHAIN', 'CHAIR', 'CHALK', 'CHAMPION', 'CHARIOT', 'CHECK', 'CHEESE', 'CHERRY', 'CHESS', 'CHEST',
  'CHIMNEY', 'CHIP', 'CHOCOLATE', 'CHURCH', 'CIRCLE', 'CIRCUS', 'CITY', 'CLAW', 'CLAY', 'CLIFF',
  'CLOAK', 'CLOCK', 'CLOUD', 'CLOVER', 'CLOWN', 'CLUB', 'COACH', 'COAL', 'COAST', 'COAT',
  'COBWEB', 'CODE', 'COFFEE', 'COIN', 'COMET', 'COMPASS', 'CONE', 'COOKIE', 'COPPER', 'CORAL',
  'CORD', 'CORK', 'CORN', 'COTTON', 'COUCH', 'COURT', 'COW', 'CRAB', 'CRADLE', 'CRANE',
  'CRATER', 'CRAYON', 'CREAM', 'CREEK', 'CREST', 'CRICKET', 'CROCODILE', 'CROSS', 'CROW', 'CROWN',
  'CRYSTAL', 'CUBE', 'CUP', 'CURTAIN', 'CUSHION', 'DAGGER', 'DAISY', 'DAM', 'DANCE', 'DART',
  'DAWN', 'DECK', 'DEER', 'DESERT', 'DESK', 'DIAMOND', 'DICE', 'DINOSAUR', 'DISH', 'DOCK',
  'DOCTOR', 'DOG', 'DOLL', 'DOLPHIN', 'DOME', 'DOMINO', 'DONKEY', 'DOOR', 'DRAGON', 'DRAIN',
  'DRAWER', 'DREAM', 'DRESS', 'DRILL', 'DRONE', 'DROP', 'DRUM', 'DUCK', 'DUNE', 'DUST',
  'EAGLE', 'EAR', 'EARTH', 'ECHO', 'ECLIPSE', 'EGG', 'ELBOW', 'ELEPHANT', 'ELEVATOR', 'ELM',
  'EMERALD', 'ENGINE', 'ENVELOPE', 'ERASER', 'EYE', 'FABRIC', 'FACTORY', 'FAIR', 'FALCON', 'FAN',
  'FANG', 'FARM', 'FEATHER', 'FENCE', 'FERN', 'FERRY', 'FEVER', 'FIELD', 'FIG', 'FILE',
  'FILM', 'FILTER', 'FIN', 'FIRE', 'FISH', 'FLAG', 'FLAME', 'FLASH', 'FLASK', 'FLEET',
  'FLIGHT', 'FLOOD', 'FLOOR', 'FLOUR', 'FLOWER', 'FLUTE', 'FOAM', 'FOG', 'FOIL', 'FOLD',
  'FOREST', 'FORK', 'FORT', 'FOSSIL', 'FOUNTAIN', 'FOX', 'FRAME', 'FROST', 'FRUIT', 'FUEL',
  'FURNACE', 'GALAXY', 'GALLERY', 'GAME', 'GARAGE', 'GARDEN', 'GARLIC', 'GATE', 'GAUGE', 'GAZE',
  'GEAR', 'GEM', 'GHOST', 'GIANT', 'GIFT', 'GIRAFFE', 'GLACIER', 'GLASS', 'GLIDE', 'GLOBE',
  'GLOVE', 'GLUE', 'GOAT', 'GOLD', 'GOLF', 'GONG', 'GOOSE', 'GRAPE', 'GRAPH', 'GRASS',
  'GRAVEL', 'GRAVITY', 'GREENHOUSE', 'GRILL', 'GUARD', 'GUITAR', 'GULF', 'GUM', 'HAMMER', 'HAMMOCK',
  'HAND', 'HARBOR', 'HARP', 'HAT', 'HAWK', 'HAY', 'HEART', 'HELMET', 'HERB', 'HERO',
  'HIGHWAY', 'HILL', 'HINGE', 'HIVE', 'HOCKEY', 'HOLLOW', 'HONEY', 'HOOD', 'HOOK', 'HOOP',
  'HORIZON', 'HORN', 'HORSE', 'HOSE', 'HOTEL', 'HOURGLASS', 'HOUSE', 'HULL', 'ICEBERG', 'ICICLE',
  'IGLOO', 'INK', 'INN', 'INSECT', 'IRON', 'ISLAND', 'IVORY', 'JACKET', 'JADE', 'JAIL',
  'JAR', 'JAW', 'JAZZ', 'JELLY', 'JET', 'JEWEL', 'JIGSAW', 'JOCKEY', 'JOKER', 'JOURNAL',
].map((w) => w.toUpperCase());

export function generateAll24Codes(): CodeTriple[] {
  const codes: CodeTriple[] = [];
  for (let a = 1; a <= 4; a++) {
    for (let b = 1; b <= 4; b++) {
      if (b === a) continue;
      for (let c = 1; c <= 4; c++) {
        if (c === a || c === b) continue;
        codes.push([a, b, c]);
      }
    }
  }
  return codes;
}
