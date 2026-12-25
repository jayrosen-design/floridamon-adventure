# Floridamon Adventures

Live a day as a wild animal in the real Florida. You are an alligator, a great blue heron, a pig frog, a butterfly, a river otter or a bottlenose dolphin. Eat, hide, find a mate and sleep, while weather, day and night and a whole food chain go on around you.

By **jayrosen-design**. It runs in the browser, on phones and computers.

![A heron at Paynes Prairie, in the game](game/data/pictures/place_paynes.webp)

## Play

```sh
npm start
```

Open the address it prints (Node 22 or newer). `npm install` is only needed for the tests and tools. The game itself is the `game` folder: plain files with no build step, so any web host can serve it.

| | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Move | Drag anywhere. A light push is slow and quiet | WASD or arrows, hold C to creep | Left stick |
| Look | Second finger | Q and E, or right mouse button | Right stick |
| Bite, strike, tongue, sip, click | Big button | Space | A |
| Dive or run, fly, climb, leap | Second button | Shift | B |
| Call, dance, sleep | Third button | F | X |

## The animals

| Animal | Where | How it lives |
| --- | --- | --- |
| American alligator | All three places | Warms up in the sun, drifts close and bites |
| Great blue heron | All three places | Wades and spears fish, flies, roosts in a tree |
| Pig frog | All three places | Snaps up insects, hides from almost everyone |
| Palamedes swallowtail | All three places | Drinks from fresh flowers and shakes off kingbirds with sharp turns |
| North American river otter | All three places | Chases fish under water and slides down the bank |
| Common bottlenose dolphin | Cape Canaveral | Finds fish by echo, comes up to breathe, leaps, and stays clear of sharks and boats |

## The places

| Place | Real site | Center of the square |
| --- | --- | --- |
| Everglades | Royal Palm and the Anhinga Trail, Everglades National Park | 25.383, -80.607 |
| Paynes Prairie | Alachua Sink and the La Chua Trail, Paynes Prairie Preserve State Park | 29.604, -82.302 |
| Cape Canaveral | Playalinda Beach, Canaveral National Seashore | 28.690, -80.658 |

## How real is it?

Each world is a square of 512 by 512 m at 1 m detail.

**Measured**

- The ground: USGS 3DEP elevation.
- The place and height of trees, and the shape of paths and boardwalks: USGS lidar of 2017 and 2018.
- Open water, floating plants and the color of the land: USDA NAIP aerial photographs with near-infrared.
- The sea floor at the Cape: NOAA.
- Sun and moon: their paths for each site on 21 May, with a full moon.

**Estimated**

- The depth of ponds and of the lagoon, and the water level.
- The kinds of trees. They are chosen by height and ground from what grows at each site.
- The numbers of animals. There are more of them close together than on a real walk.

**Changed for play**

- A day passes in minutes, and a frog sees prey from further off.
- Fresh flowers sparkle for the butterfly. Real butterflies see ultraviolet patterns there that we cannot.
- Fish that a dolphin finds by echo light up, and it needs air about once a minute.
- Beyond the mapped square the land repeats as a mirror image.
- At the Cape, alligators, frogs and pond fish use the lagoon shore. In truth that water is salty, and they live in the fresh marshes near it.

Who eats whom follows the records in Floridamon. Each entry in the field guide names its source.

## People

People appear in small ways: visitors on the boardwalks, litter, fishing line, an oil slick from the third day on, poachers' shots far off, and motor boats and rocket launches at the Cape. Every day ends with one way people threaten the animal and one way to help it.

## Code

| Where | What |
| --- | --- |
| `game/js/main.js` | Screens, and one frame of the game |
| `game/js/places`, `species.js` | One file per place, and how each kind of animal lives |
| `game/js/life.js` | The living world: fear, hunger, hunting, flocks, sleep |
| `game/js/heroes` | One file per animal you can play: body, camera, moves, words and goals. `heroes.js` explains the fields |
| `game/js/player.js`, `story.js` | How the animal you play moves, and how its day goes |
| `game/js/weather.js`, `sky.js`, `people.js` | Weather, sun and moon, and human traces |
| `game/js/land.js`, `ground.js`, `water.js`, `grass.js`, `flora.js`, `herd.js` | The surveyed land and everything drawn on it |
| `game/js/light.js`, `view.js`, `post.js` | Light, the order of drawing, and the finish |
| `tools/survey` | Turns public survey data into a place, with one file per site |
| `tools/animals.mjs`, `plants.mjs`, `extras.mjs` | Pack models, facts, voices and pictures from a copy of Floridamon next to this folder |
| `tests` | `npm test` checks the food web, the land and the goals. `npm run days` lives whole days as every animal in every place, without a screen |

Add `?quality=low`, `mid` or `high` to the address to choose the detail by hand.

## Credits

- Animals, plants, facts and music: [Floridamon](https://github.com/jayrosen-design/floridamon) by jayrosen-design.
- Elevation, lidar, aerial photographs and sea floor: US Geological Survey, US Department of Agriculture and NOAA, public domain.
- Map of Florida: US Census Bureau through [us-atlas](https://github.com/topojson/us-atlas).
- [three.js](https://threejs.org), MIT licence.
- Fonts: National Park and Atkinson Hyperlegible Next, SIL Open Font License.
- Animal voices, from Floridamon:

  - American alligator: [National Park Service](https://www.nps.gov/subjects/sound/sounds-alligator.htm), Public domain (US government)
  - American bison: [National Park Service](https://www.nps.gov/yell/learn/photosmultimedia/sounds-bison.htm), Public domain (US government)
  - Anhinga: [National Park Service](https://www.nps.gov/subjects/sound/sounds-anhinga.htm), Public domain (US government)
  - Atlantic ghost crab: [Taylor, deVries and Elias](https://rs.figshare.com/articles/media/Ghost_crab_aggressive_behavior_from_Growling_from_the_gut_co-option_of_the_gastric_mill_for_acoustic_communication_in_ghost_crabs/9698735), CC BY 4.0
  - Bald eagle: [Hans Lütgens / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Haliaeetus_leucocephalus_Lue_59_3_1), CC BY-SA 4.0
  - Barred owl: [Aaron Stoll](https://www.inaturalist.org/observations/40866422), CC0 1.0
  - Common bottlenose dolphin: [NOAA Fisheries](https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals), Public domain (US government)
  - Eastern kingbird: [Jonathon Jongsma](https://xeno-canto.org/134875), CC BY-SA 3.0
  - Florida Cracker horse: [Jennifer Rycenga](https://www.inaturalist.org/observations/69121529), CC BY 4.0
  - Florida panther: [L Reid](https://www.inaturalist.org/observations/418165750), CC BY 4.0
  - Great blue heron: [Aimee Lusty](https://www.inaturalist.org/observations/92046509), CC BY 4.0
  - Great egret: [Theo Summer](https://www.inaturalist.org/observations/112705565), CC0 1.0
  - Laughing gull: [William Sutton](https://www.inaturalist.org/observations/253329775), CC BY 4.0
  - Limpkin: [Yoliany Maceiras](https://www.inaturalist.org/observations/147024729), CC BY 4.0
  - Loggerhead sea turtle: [Gabriel Jorgewich-Cohen and co-authors, with calls shared by Angela Field and Michael Salmon](https://doi.org/10.1002/ece3.70410), CC BY 4.0
  - North American river otter: [B Staffan Lindgren](https://www.inaturalist.org/observations/83957952), CC BY 4.0
  - Osprey: [Lyndsey](https://www.inaturalist.org/observations/98943942), CC BY 4.0
  - Pig frog: [National Park Service](https://www.nps.gov/subjects/sound/sounds-pigfrog.htm), Public domain (US government)
  - Purple gallinule: [Tom Field](https://www.inaturalist.org/observations/103346288), CC BY 4.0
  - Raccoon: [Chase Harris](https://www.inaturalist.org/observations/264748626), CC0 1.0
  - Red-winged blackbird: [murl10](https://www.inaturalist.org/observations/354696584), CC0 1.0
  - Roseate spoonbill: [Günter Tembrock / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Ajaia_ajaja_V_1662_40_1), CC BY-SA
  - Sanderling: [Dan MacNeal](https://www.inaturalist.org/observations/116402941), CC BY 4.0
  - Florida sandhill crane: [Anders Hastings](https://www.inaturalist.org/observations/342072607), CC BY 4.0
  - Southern cricket frog: [Matt Schultz](https://www.inaturalist.org/observations/266476930), CC0 1.0
  - Southern leopard frog: [zm77](https://www.inaturalist.org/observations/151120570), CC BY 4.0
  - Swallow-tailed kite: [steve b](https://www.inaturalist.org/observations/83959320), CC0 1.0
  - White ibis: [Hans Lütgens / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Eudocimus_albus_Lue_62_3_1), CC BY-SA 4.0
  - White-tailed deer: [Kristi Zoebelein](https://www.inaturalist.org/observations/250326530), CC0 1.0
  - Wood stork: [Lyndsey](https://www.inaturalist.org/observations/54671904), CC BY 4.0
  - Re-created from descriptions, not recorded: Eastern lubber grasshopper, Florida cottonmouth, Florida manatee, Gopher tortoise, Atlantic sand fiddler crab, Spotted seatrout, Striped mullet, Turkey vulture, Zebra longwing.
