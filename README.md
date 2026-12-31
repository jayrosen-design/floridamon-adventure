# Floridamon Adventures

Live a day as a wild animal in the real Florida: twenty-four animals, from a dragonfly to a bison, in twelve real places from the Panhandle to the Keys. Eat, hide, find a mate or feed your young, and sleep, while weather, day and night and a whole food chain go on around you.

By **jayrosen-design**. It runs in the browser, on phones and computers, in your own room and in VR.

![A heron at Paynes Prairie, in the game](game/data/pictures/place_paynes.webp)

## Play

```sh
npm start
```

Open the address it prints (Node 22 or newer). `npm install` is only needed for the tests and tools. The game itself is the `game` folder: plain files with no build step, so any web host can serve it.

A link can open a place, or an animal there: `#paynes`, `#paynes/pig_frog`.

| | Touch | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Move | Drag anywhere. A light push is slow and quiet | WASD or arrows, hold C to creep | Left stick |
| Look | Second finger | Q and E, or right mouse button | Right stick |
| Bite, graze, strike, sip, dig and more | Big button | Space | A |
| Dive, run, fly, leap, crouch and more | Second button | Shift | B |
| Call, dance, breathe, sleep | Third button | F | X |

**For classrooms.** "For teachers" on the title screen has three short tasks for every place, with notes on what to look for. The tasks fit the Florida standards SC.4.L.17.3 and SC.4.L.17.4. Every day ends with a report that can be copied, and the last 60 days stand in a table. Nobody signs in, and nothing that is played leaves the device. A link that ends in `#` and the id of a place, such as `#canaveral`, opens that place.

## Free roam

**Free roam** on the title screen, or **Let go and watch** on the pause card, turns you into a visitor whom no animal sees, hears or smells. Fly through the place, dive, and watch what happens without you.

- **Follow an animal, or live its life.** Tap one to see what it is doing and how hungry it is. "Live as it" takes it over as it is, with its hunger, its family and its goal. Let go again, and it lives on by itself. The twenty-four animals of the game have their full day; most other kinds can be led ("Lead it").
- **Take care of the land.** The tray holds plants and trees, food, helps such as an osprey platform or a cage for a turtle nest, boats, and things that do not belong there, such as a traffic cone. Animals never come running because something was put down. Those that pass by may sniff, perch, hide, get tangled or stay away, as studies describe. An animal can also be protected for a while.
- **Change the sky.** Hour, weather, and hot, dry or windy days.
- **Photograph it.** Five lenses from 16 to 600 mm with their real field of view, depth of field and shutter times. A photo gets points for sharpness, light, size, behavior and composition, and each place has nine pictures to find. Food can bring an animal closer, and a pine cone or a shell makes it look up or move off. Neither ever hits an animal. Photos stay in the browser and can be saved as files.
- **Pull out your phone.** It runs the real web app [Floridamon](https://floridamon.vercel.app), which finds itself at the place in the game. Its camera sees the 3D world: it names the animals and plants it is pointed at, and the game says whether that was right. What it finds here is kept apart from real sightings and is never counted among them. The phone needs the internet.

You fly where you look. Space and Shift go straight up and down. With the camera out, Space takes the photo and Shift throws.

## Music

Nineteen songs by jayrosen-design, made for this game with [Suno](https://suno.com). Every place has its own, and there are others for the night, storms, being hunted, free roam, photographs and the end of a day. The song of a place falls silent for a while after two rounds, so that only the real voices are heard. "Music on" on the pause card turns the songs off and leaves all other sounds.

## In your room and in VR

On a device that can do it, the title, the choice of an animal and the pause card have a button **Play in your room** or **Play in VR**. In your room, a round piece of the land stands on your floor or table like a model, with the animal in its middle. In VR you stand in the place yourself, behind the animal. The page must come from a secure address (`https`, or `localhost`).

| Device | What it does |
| --- | --- |
| Android phone or tablet with Chrome and ARCore | Finds your floor. Tap to put the model down, then walk round it. Spread two fingers to make it bigger, twist them to turn it |
| iPhone, iPad and other phones without WebXR | Shows the picture of the camera behind the model. It feels how you turn the device, but cannot follow your steps. Two fingers bring you closer, take you round, and up or down. The picture is not recorded and not sent |
| Quest 3, Quest 2 and other headsets | The model in your room (in gray on Quest 2), or VR, sitting or standing |

| | Controllers | Bare hands |
| --- | --- | --- |
| Move | Left stick | Pinch with the left hand, then draw it away |
| Turn in steps | Right stick. Up and down makes the model bigger or smaller | Turn your head, or walk |
| Big button | Trigger | Pinch with the right hand |
| Second button | Grip | Thumb and middle finger of the right hand |
| Third button | A or X | Thumb and middle finger of the left hand |
| Pause and menu | B or Y | Hold your palm before your eyes |

The buttons on the panels can be pointed at or touched. For comfort, only your own head tilts the view in VR, and the edges of the picture go dark while you move. The pause card can switch that off.

## The animals

| Animal | Where | How it lives |
| --- | --- | --- |
| American alligator | Everglades, Paynes Prairie, Cape Canaveral, Silver Springs, Corkscrew Swamp, Lake Alice, St. Marks, Big Pine Key | Warms up in the sun, drifts close and bites |
| Great blue heron | Everglades, Paynes Prairie, Cape Canaveral, Silver Springs, Corkscrew Swamp, Longleaf Pines, Ten Thousand Islands, Lake Alice, St. Marks, Big Pine Key | Wades and spears fish, flies, roosts in a tree |
| Pig frog | Everglades, Paynes Prairie, Cape Canaveral, Silver Springs, Corkscrew Swamp, Florida Scrub, Longleaf Pines | Snaps up insects and hides from almost everyone |
| Palamedes swallowtail | Everglades, Paynes Prairie, Cape Canaveral, Silver Springs, Corkscrew Swamp, Florida Scrub, Longleaf Pines, Lake Alice | Drinks from flowers and shakes off kingbirds with sharp turns |
| North American river otter | Everglades, Paynes Prairie, Cape Canaveral, Silver Springs, Corkscrew Swamp, Ten Thousand Islands, Lake Alice, St. Marks | Chases fish under water and slides down the bank |
| Common bottlenose dolphin | Cape Canaveral, Coral Reef, Ten Thousand Islands | Finds fish by echo, comes up to breathe and leaps |
| Florida scrub-jay | Florida Scrub | Digs up acorns, feeds the young, keeps watch and defends the family land |
| Florida panther | Everglades, Corkscrew Swamp | Stalks deer at night, hides its food under leaves, raises spotted kittens |
| Loggerhead sea turtle | Cape Canaveral, Coral Reef | Crushes conchs and crabs, breathes air, digs its nest on a dark beach |
| Florida manatee | Cape Canaveral, Silver Springs, Ten Thousand Islands | Grazes for hours, rises like a cork for air and keeps its calf close |
| Common green darner | Everglades, Paynes Prairie, Silver Springs, Corkscrew Swamp, Florida Scrub, Longleaf Pines, Lake Alice, Big Pine Key | Hunts flies in the air, holds a shore, hangs on a stem at night |
| Caribbean reef octopus | Coral Reef | Creeps over the reef at night, throws its web over corals, and vanishes by changing its skin |
| Marsh rabbit | Everglades, Paynes Prairie, Corkscrew Swamp, Longleaf Pines, St. Marks, Big Pine Key | Nibbles at night, vanishes in the water, lines its nest with fur |
| Osprey | Cape Canaveral, Silver Springs, Ten Thousand Islands, Lake Alice, St. Marks, Big Pine Key | Soars, hovers, dives for fish and feeds its young |
| American bison | Paynes Prairie | Grazes with her herd, rolls in dust and mud, keeps her calf close |
| Key deer | Big Pine Key | Hides her fawn, browses leaves and berries, tastes every hole for sweet water, leads a dog away |
| Florida sandhill crane | Paynes Prairie, Florida Scrub | Walks with its family, digs up food for its colts, dances with its mate, stands up to hunters with open wings |
| Florida black bear | Corkscrew Swamp, Florida Scrub, Longleaf Pines | Follows its nose, climbs for honey, sends its cubs up trees |
| Great hammerhead | Coral Reef | Feels rays through the sand, holds them down with its head, never stops swimming |
| Gopher tortoise | Cape Canaveral, Florida Scrub, Longleaf Pines | Grazes in the cool morning, digs a burrow and shares it with everybody when it burns |
| Barred owl | Everglades, Silver Springs, Corkscrew Swamp | Hunts by ear at night, feeds its young and sings with its mate |
| Eastern indigo snake | Cape Canaveral, Florida Scrub, Longleaf Pines | Follows trails with its tongue, wrestles a rattlesnake, shares burrows with tortoises |
| Mexican free-tailed bat | Lake Alice | Flies out at dusk with thousands of others, hunts insects by echo, rides the high wind |
| Atlantic sand fiddler crab | St. Marks | Sifts sand for food, waves its giant claw in rhythm, and shuts its door before the tide |

## The places

| Place | Real site | Center of the square |
| --- | --- | --- |
| Everglades | Royal Palm and the Anhinga Trail, Everglades National Park | 25.383, -80.607 |
| Paynes Prairie | Alachua Sink and the La Chua Trail, Paynes Prairie Preserve State Park | 29.604, -82.302 |
| Cape Canaveral | Playalinda Beach, Canaveral National Seashore | 28.690, -80.658 |
| Coral Reef | Grecian Rocks, John Pennekamp Coral Reef State Park, Key Largo | 25.108, -80.306 |
| Silver Springs | Mammoth Spring and the Silver River, Silver Springs State Park | 29.216, -82.053 |
| Corkscrew Swamp | Audubon Corkscrew Swamp Sanctuary, near Naples | 26.375, -81.608 |
| Florida Scrub | Archbold Biological Station, Lake Wales Ridge | 27.170, -81.359 |
| Longleaf Pines | Wet savannas near Post Office Bay, Apalachicola National Forest | 30.115, -85.024 |
| Ten Thousand Islands | Chokoloskee Bay, Everglades National Park | 25.807, -81.389 |
| Lake Alice | Lake Alice and the bat houses, University of Florida, Gainesville | 29.643, -82.362 |
| St. Marks | Lighthouse marsh, St. Marks National Wildlife Refuge | 30.074, -84.177 |
| Big Pine Key | The Blue Hole, National Key Deer Refuge | 24.708, -81.383 |

## How real is it?

Each world is a square of 512 by 512 m at 1 m detail.

**Measured**

- The ground: USGS 3DEP elevation.
- The place and height of trees, and the shape of paths and boardwalks: USGS and NOAA lidar of 2017 to 2020.
- Open water, floating plants and the color of the land: USDA NAIP aerial photographs with near-infrared.
- The sea floor at the Cape, on the reef (2019), in the Ten Thousand Islands (2024) and at St. Marks (2020), and the floor of the Blue Hole (2019): NOAA. In the islands the laser reached 77 percent of the bottom.
- Where sand, seagrass and reef lie: read from NOAA's aerial photograph of 2019 and the roughness of the measured floor. A rule sorts them. Nobody has checked it by diving.
- Tide heights and sea level: NOAA.
- How warm and damp the air is on a usual day late in May: NOAA's normals for the nearest weather stations, for some places the middle of two. The warmth of the spring, the lagoon, the sea, the reef, the marsh, the swamp and the mangrove channel: gauges of USGS, NOAA and the Florida Springs Institute.
- The lighthouse of St. Marks: its height from the lidar, its light from the Coast Guard's Light List. It gives one white flash every 2.5 seconds.
- Roads, paths and fences at Lake Alice: OpenStreetMap.
- Sun and moon: their paths for each site on 21 May, with a full moon. Plants look as they do on that day: no pink muhly grass, no ripe berries, and the ghost orchid shows only its roots.

**Estimated**

- The depth of ponds, lagoons and lakes, and the water level. The depth of Silver Springs comes from a published map of 2004.
- The depth of Lake Alice, from a study of 1968: 0.9 m on average and 1.5 m at most. Also the depth of the pool at St. Marks and of the small pools on Big Pine Key.
- The middle of the deepest channels in the Ten Thousand Islands, from the NOAA chart, and the flow of the Silver River.
- The kinds of trees. They are chosen by height and ground from what grows at each site. In the scrub, southern magnolias stand in for bay trees. On Big Pine Key, white mangroves stand in for buttonwoods, gumbo limbos also for Jamaican dogwoods, and muhly grass for all grasses.
- Where each single coral, flower and blade of grass stands, and how many of the soft corals and sponges there are of each kind. The zones of the reef follow a study of Grecian Rocks from 1980.
- How many corals are dead: most of the elkhorn and over half of the staghorn, outside the planted plot.
- The numbers of animals. On the reef they follow dive surveys of the Florida Keys, which counted 186 fish on average in a circle of 7.5 m ([Bohnsack and others, 1999](https://repository.library.noaa.gov/view/noaa/30889)). The game shows about 260, because a school of 160 silversides is always near. On land there are few counts. There the kinds follow what people recorded in May at each site, and the size of a group is an estimate: cranes in pairs, one flock of waders now and then, a vulture or two in the sky. A test (`tests/hunt.test.mjs`) keeps every place between empty and crowded.
- The warmth of the ponds in prairie, scrub and pine forest, the oxygen in still water, and the small climates under trees, over hot sand and in a burrow. Also what a hot spell, a dry spell or a breezy day changes.
- From how many degrees on each animal suffers. What it does about it follows studies; the exact numbers are our choice.
- The steps of the food web. An animal stands one step above the average of what it eats.

**Changed for play**

- A day passes in minutes. Hunters come more often than in a real day, and what an animal eats lives closer by.
- Beyond the mapped square the land repeats as a mirror image.
- A body heats up, cools down or dries out within a minute, not in hours. First a sign appears, then the animal gets slower, and only after 20 seconds at the limit it loses a life. Cold air or water only slows reptiles, frogs, insects and the octopus.
- Hints that people cannot see: fresh flowers sparkle for the butterfly, fish light up when a dolphin finds them by echo, buried acorns sparkle for the jay, and fish look larger to the osprey than they would from that height.
- Dolphin, turtle and manatee need air about once a minute or two. In truth they can stay down longer.
- Young are born, plants grow back and lost arms return within a day or less.
- At the Cape, alligators, frogs and pond fish use the lagoon shore. In truth that water is salty, and they live in the fresh marshes near it.
- In the scrub, red-tailed hawks stand in for the smaller hawks that hunt jays. On the reef and at the Cape, bull sharks stand in for tiger sharks.
- The tide in the Ten Thousand Islands stays low. At St. Marks it rises and falls only for the fiddler crab, and stands halfway for all others. A claw the crab has lost grows back in seconds. The dark line on the roots and the banks shows high water.
- Fish and turtles can pass through corals.
- Raccoons and marsh rabbits are now rare in the Everglades. The game shows more of them.
- Most fish in Silver Springs, by weight, are now blue tilapia from abroad. The game shows only native fish.
- At Lake Alice the chapel, the roofs and the parking lots are left out, and the lit houses beyond the north rim are invented. The osprey pole stands at the lake; the real nests are on light poles at the ball fields. Bats far away are drawn larger than life. A playable bat calls lower and slower than in life, so that you can hear its calls and see their waves, and hunters come more often. Up to half a million of them have lived here, but a count in the fall of 2024 found fewer than 100,000, and nobody is sure why.
- On Big Pine Key the houses, the parking lot and the power line are left out. At St. Marks the pool behind the road lies a foot lower than in truth.
- The hammerhead feels a buried ray from 4.4 m away and sees it as rings. In nature this sense reaches less than half a meter. Smells show as threads for the hammerhead and the bear, and the owl sees sounds as rings of light. For the indigo snake they show as arrows; how well a real one can tell which way a trail leads is not proven.
- The fight of the indigo snake with a rattlesnake is longer and riskier than in nature, and the snake eats and lays far more often.
- Salty water holes on Big Pine Key have a white rim. A real Key deer has to taste. We found no record of an alligator taking a Key deer at the Blue Hole; they do catch other white-tailed deer.
- A young owl that falls climbs back in seconds. A real one may need an hour.
- The bison's wallow fills with water at once. The bulls of the Paynes herd were moved away in 2012, so there are probably no small calves there now.
- The tortoise walks faster than in truth, its tunnel is a little wider, and its guests arrive one after another.
- One kind of firefly, the big dipper firefly, stands for all of them. In Florida it lives mostly in the north.
- The octopus closes its den with stones. That is known from other octopuses, and we found no source for this one.

Who eats whom follows the foods named in Floridamon. Those names are often broad, such as "fish", so the single steps are our choice. Each entry in the field guide names its source.

## People

People press on wild Florida, and people help. Each place lists its events in `place.events`, and each event is one file in `game/js/events`. Planned fires keep prairie, scrub and pine forest open. Cars, motor boats and poachers are dangers that you can hear or see in time. Biologists, rangers, volunteers and careful boat captains are good news. There are also visitors on the boardwalks, litter, fishing line, an oil slick from the third day on, and rocket launches at the Cape. Every day ends with one way people threaten the animal and one way to help it.

## Code

| Where | What |
| --- | --- |
| `game/js/main.js` | Screens, and one frame of the game |
| `game/js/web.js`, `chart.js`, `book.js`, `school.js` | Food web, map of Florida, field guide, and the teachers' page with the reports |
| `game/js/places`, `species.js` | One file per place, and how each kind of animal lives |
| `game/js/life.js`, `ways` | The living world: fear, hunger, hunting, flocks, sleep. Kinds that need their own way of living have a file in `ways` |
| `game/js/crowd.js`, `hunt.js` | The many: schools, flocks and swarms that come and go. And how hunters stalk, rush and give up |
| `game/js/heroes` | One file per animal you can play: body, camera, moves, words and goals. `heroes.js` explains the fields |
| `game/js/player.js`, `story.js` | How the animal you play moves, and how its day goes |
| `game/js/weather.js`, `sky.js` | Weather, sun and moon |
| `game/js/climate.js`, `moods.js` | How warm and damp it is, what that does to your body, and what the wild animals do about it |
| `game/js/people.js`, `events` | Human traces, and one file for each thing people do |
| `game/js/roam.js`, `drive.js`, `roam_panel.js` | Free roam: the visitor nobody sees, taking an animal over and leading one, and the buttons for it |
| `game/js/photo.js`, `photo_panel.js`, `throws.js`, `album.js` | The photographer: lenses, light and points, the finder, throwing, and the photos kept on the device |
| `game/js/garden.js` | The caretaker's tray |
| `game/js/things.js`, `things` | What a caretaker can put into the world: plants, food, helps, things that do not belong there, and boats |
| `game/js/land.js`, `ground.js`, `water.js`, `grass.js`, `flora.js`, `herd.js` | The surveyed land and everything drawn on it |
| `game/js/xr.js`, `xr_look.js`, `xr_hands.js`, `xr_panel.js`, `xr_phone.js` | Your own room and VR: sessions and where the world stands, how it is cut and colored, controllers and hands, the panels, and phones |
| `game/js/light.js`, `view.js`, `post.js`, `sharp.js` | Light, shadows and relief, the order of drawing, the finish with air, blur and film colors, and the sharpness that adapts to the machine |
| `game/js/gpu.js`, `gpu_data.js`, `meadow.js` | Drawing with WebGPU where the browser offers it, and the dense grass that only WebGPU can do |
| `tools/shaders.mjs` | Translates the shaders for WebGPU into `game/data/shaders.json` |
| `tools/survey` | Turns public survey data into a place, with one file per site |
| `tools/animals.mjs`, `plants.mjs`, `extras.mjs` | Pack models, facts, voices and pictures from a copy of Floridamon next to this folder. `reef.mjs` grows brain and star corals, sea plumes, sea rods and sponges from rules |
| `tests` | `npm test` checks the food web, the land, the climate and the goals. `npm run days` lives whole days as every animal in every place, without a screen. `node tests/census.mjs` counts what is in view. `npm run gpu` draws the same moments with WebGL and WebGPU and compares the pictures. `xr.test.mjs` plays in a browser with a stand-in for a headset, and is skipped when Playwright is not installed |

Add `?quality=low`, `mid` or `high` to the address to choose the detail by hand. `?quality=ultra` adds several times as much grass and finer shadows, clouds and air, only with WebGPU and for strong graphics cards.

The game draws with WebGPU where it works, and otherwise with WebGL 2. `?gpu=webgl` or `?gpu=webgpu` chooses by hand. All shaders are written once, in GLSL. After changing one, run `npm run shaders`, or `npm test` will remind you. It needs `glslangValidator` and `spirv-opt` (Debian packages `glslang-tools` and `spirv-tools`), [naga](https://crates.io/crates/naga-cli) (`cargo install naga-cli`) and Playwright with Chromium.

Light and relief are worked out while you play. The sky with its clouds is painted into a panorama with the full range of brightness, and everything takes its soft light and its reflections from there, so they follow the sun and the weather. One noise picture, made at the start, gives bark, leaves, skin, sand and mud their relief and their roughness. Shadows are sharp where they touch and soft farther out, light shines through leaves, ears and wings, and water and wet ground mirror the scene. At the end come the shade in corners, beams of light through the air, the short blur of quick movement, and film colors for each hour. The table `QUALITY` in `view.js` says how much of this each level gets. The blur is off for people who ask their device for less motion.

Under water, light behaves as it does in Florida: red fades first, shafts and nets of light move with the waves, and from below the sky is a round window in a mirror. Each place sets how clear its water is with `water.clear`.

## Put it online

Any static host can serve the `game` folder. On Vercel, set the root directory to `game`, choose the preset "Other", and leave the build and install commands empty.

## Credits

- Animals, plants and facts: [Floridamon](https://github.com/jayrosen-design/floridamon) by jayrosen-design.
- Soundtrack: jayrosen-design, made with Suno.
- Elevation, lidar, aerial photographs and sea floor: US Geological Survey, US Department of Agriculture and NOAA, public domain.
- Zones of the reef: [Eugene A. Shinn, Geologic history of Grecian Rocks, 1980](https://pubs.usgs.gov/publication/70012372).
- Sound under water: snapping shrimp on a Florida reef, NOAA and the US Navy (SanctSound), CC0 1.0.
- Roads and paths at Lake Alice: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- Map of Florida: US Census Bureau through [us-atlas](https://github.com/topojson/us-atlas).
- [three.js](https://threejs.org), MIT license.
- Fonts: National Park and Atkinson Hyperlegible Next, SIL Open Font License.
- Animal voices, from Floridamon:

  - American alligator: [National Park Service](https://www.nps.gov/subjects/sound/sounds-alligator.htm), Public domain (US government)
  - American bird grasshopper: [Dakota Parish](https://www.inaturalist.org/observations/92275456), CC BY 4.0
  - American bison: [National Park Service](https://www.nps.gov/yell/learn/photosmultimedia/sounds-bison.htm), Public domain (US government)
  - American green treefrog: [National Park Service / Theresa Thom](https://www.nps.gov/subjects/sound/sounds-green-treefrog.htm), Public domain (US government)
  - Anhinga: [National Park Service](https://www.nps.gov/subjects/sound/sounds-anhinga.htm), Public domain (US government)
  - Atlantic ghost crab: [Taylor, deVries and Elias](https://rs.figshare.com/articles/media/Ghost_crab_aggressive_behavior_from_Growling_from_the_gut_co-option_of_the_gastric_mill_for_acoustic_communication_in_ghost_crabs/9698735), CC BY 4.0
  - Bachman's sparrow: [Tom Field](https://www.inaturalist.org/observations/103346290), CC BY 4.0
  - Bald eagle: [Hans Lütgens / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Haliaeetus_leucocephalus_Lue_59_3_1), CC BY-SA 4.0
  - Barred owl: [Aaron Stoll](https://www.inaturalist.org/observations/40866422), CC0 1.0; [steve b](https://www.inaturalist.org/observations/198025860), CC0 1.0; [Bailey Pleasant](https://www.inaturalist.org/observations/288898222), CC0 1.0
  - Boat-tailed grackle: [Mike Tilley](https://www.inaturalist.org/observations/71257956), CC BY 4.0
  - Bobcat: [Bob Nieman](https://www.inaturalist.org/observations/56997232), CC BY 4.0
  - Carolina wren: [CJ Campbell](https://www.inaturalist.org/observations/72817799), CC BY 4.0
  - Chuck-will's-widow: [jenniferf4](https://www.inaturalist.org/observations/151682056), CC0 1.0
  - Common bottlenose dolphin: [NOAA Fisheries](https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals), Public domain (US government)
  - Common nighthawk: [Mike Brady](https://www.inaturalist.org/observations/297419511), CC BY 4.0
  - Common sea fan: [NOAA and the U.S. Navy (SanctSound project)](https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data), CC0 1.0
  - Coyote: [Mike Brady](https://www.inaturalist.org/observations/109136761), CC BY 4.0
  - Double-crested cormorant: [Dan MacNeal](https://www.inaturalist.org/observations/120646806), CC BY 4.0
  - Eastern gray squirrel: [CJ Campbell](https://www.inaturalist.org/observations/104975967), CC BY 4.0
  - Eastern kingbird: [Jonathon Jongsma](https://xeno-canto.org/134875), CC BY-SA 3.0
  - Eastern towhee: [Laura Gaudette](https://www.inaturalist.org/observations/47384372), CC BY 4.0
  - Elkhorn coral: [NOAA and the U.S. Navy (SanctSound project)](https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data), CC0 1.0
  - Florida black bear: [Jared Shorma](https://www.inaturalist.org/observations/165140438), CC BY 4.0
  - Florida Cracker horse: [Jennifer Rycenga](https://www.inaturalist.org/observations/69121529), CC BY 4.0
  - Florida panther: [L Reid](https://www.inaturalist.org/observations/418165750), CC BY 4.0
  - Florida sandhill crane: [Anders Hastings](https://www.inaturalist.org/observations/342072607), CC BY 4.0
  - Florida scrub-jay: [Tyler Radtke](https://www.inaturalist.org/observations/232263048), CC0 1.0
  - Gray fox: [David Jacobo](https://www.inaturalist.org/observations/89141205), CC BY 4.0
  - Great blue heron: [Aimee Lusty](https://www.inaturalist.org/observations/92046509), CC BY 4.0
  - Great egret: [Theo Summer](https://www.inaturalist.org/observations/112705565), CC0 1.0
  - Great horned owl: [Jacob Malcom](https://www.inaturalist.org/observations/194621309), CC BY-SA 4.0
  - Green heron: [David Weisenbeck](https://www.inaturalist.org/observations/380696575), CC BY 4.0
  - Green sea turtle: [Gabriel Jorgewich-Cohen and co-authors](https://doi.org/10.1002/ece3.70410), CC BY 4.0
  - Key deer: [Kristi Zoebelein](https://www.inaturalist.org/observations/250326530), CC0 1.0
  - Laughing gull: [William Sutton](https://www.inaturalist.org/observations/253329775), CC BY 4.0
  - Limpkin: [Yoliany Maceiras](https://www.inaturalist.org/observations/147024729), CC BY 4.0
  - Loggerhead sea turtle: [Gabriel Jorgewich-Cohen and co-authors, with calls shared by Angela Field and Michael Salmon](https://doi.org/10.1002/ece3.70410), CC BY 4.0
  - Mexican free-tailed bat: [CJ Campbell](https://www.inaturalist.org/observations/62209364), CC BY 4.0
  - Mississippi kite: [Brad Banner](https://www.inaturalist.org/observations/66864228), CC BY 4.0
  - Nine-banded armadillo: [Alina Martin](https://www.inaturalist.org/observations/409956228), CC BY 4.0
  - North American river otter: [B Staffan Lindgren](https://www.inaturalist.org/observations/83957952), CC BY 4.0
  - Northern bobwhite: [Laura Mae](https://www.inaturalist.org/observations/124242207), CC BY 4.0
  - Northern cardinal: [Lauren Gillett](https://www.inaturalist.org/observations/51294797), CC BY 4.0
  - Northern mockingbird: [Marissa Balfour](https://www.inaturalist.org/observations/93771634), CC0 1.0
  - Osprey: [Lyndsey](https://www.inaturalist.org/observations/98943942), CC BY 4.0
  - Pig frog: [National Park Service](https://www.nps.gov/subjects/sound/sounds-pigfrog.htm), Public domain (US government)
  - Pileated woodpecker: [zm77](https://www.inaturalist.org/observations/336763225), CC BY 4.0
  - Pillar coral: [NOAA and the U.S. Navy (SanctSound project)](https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data), CC0 1.0
  - Pine warbler: [Noah Frade](https://www.inaturalist.org/observations/76309923), CC BY 4.0
  - Pine woods treefrog: [Eric Knight](https://www.inaturalist.org/observations/131280970), CC BY 4.0
  - Pond slider: [Lu Zhou, Long-Hui Zhao, Handong Li and colleagues](https://doi.org/10.3389/fevo.2022.1022052), CC BY 4.0
  - Purple gallinule: [Tom Field](https://www.inaturalist.org/observations/103346288), CC BY 4.0
  - Purple martin: [Jonathon Jongsma](https://xeno-canto.org/371463), CC BY-SA 4.0
  - Raccoon: [Chase Harris](https://www.inaturalist.org/observations/264748626), CC0 1.0
  - Red-bellied woodpecker: [CJ Campbell](https://www.inaturalist.org/observations/86634398), CC BY 4.0
  - Red-cockaded woodpecker: [Rajan Rao](https://www.inaturalist.org/observations/166856799), CC BY 4.0
  - Red-headed woodpecker: [Tyler Radtke](https://www.inaturalist.org/observations/224385841), CC0 1.0
  - Red-shouldered hawk: [Taylor DiTarando](https://www.inaturalist.org/observations/199359979), CC BY 4.0
  - Red-tailed hawk: [David Emmanuel](https://www.inaturalist.org/observations/246399578), CC0 1.0
  - Red-winged blackbird: [murl10](https://www.inaturalist.org/observations/354696584), CC0 1.0
  - Roseate spoonbill: [Günter Tembrock / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Ajaia_ajaja_V_1662_40_1), CC BY-SA
  - Royal tern: [Dan Horowitz](https://www.inaturalist.org/observations/330062826), CC0 1.0
  - Sanderling: [Dan MacNeal](https://www.inaturalist.org/observations/116402941), CC BY 4.0
  - Sherman's fox squirrel: [Kyle Eaton](https://www.inaturalist.org/observations/306412232), CC BY 4.0
  - Snowy egret: [murl10](https://www.inaturalist.org/observations/339298388), CC0 1.0
  - Southern cricket frog: [Matt Schultz](https://www.inaturalist.org/observations/266476930), CC0 1.0
  - Southern leopard frog: [zm77](https://www.inaturalist.org/observations/151120570), CC BY 4.0
  - Staghorn coral: [NOAA and the U.S. Navy (SanctSound project)](https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data), CC0 1.0
  - Swallow-tailed kite: [steve b](https://www.inaturalist.org/observations/83959320), CC0 1.0
  - Virginia opossum: [ncb1221](https://www.inaturalist.org/observations/112927147), CC BY 4.0
  - Western honey bee: [Marius Faiß](https://www.inaturalist.org/observations/177792506), CC BY 4.0
  - White ibis: [Hans Lütgens / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Eudocimus_albus_Lue_62_3_1), CC BY-SA 4.0
  - White-crowned pigeon: [Hans Lütgens / Tierstimmenarchiv, Museum für Naturkunde Berlin](https://suche.tierstimmenarchiv.de/?unique_id=TSA:Patagioenas_leucocephala_Lue_54_2_1), CC BY-SA 4.0
  - White-tailed deer: [Kristi Zoebelein](https://www.inaturalist.org/observations/250326530), CC0 1.0
  - Willet: [Conway Hawn](https://www.inaturalist.org/observations/220562124), CC0 1.0
  - Wood duck: [smokeybear33](https://www.inaturalist.org/observations/336616067), CC0 1.0
  - Wood stork: [Lyndsey](https://www.inaturalist.org/observations/54671904), CC BY 4.0
  - Re-created from descriptions, not recorded: American crocodile, Atlantic blue tang, Atlantic goliath grouper, Atlantic sand fiddler crab, Atlantic tarpon, Beach mouse, Burmese python, Caribbean spiny lobster, Eastern diamondback rattlesnake, Eastern indigo snake, Eastern lubber grasshopper, Florida cottonmouth, Florida manatee, Foureye butterflyfish, French angelfish, Gopher frog, Gopher tortoise, Green iguana, Hawksbill sea turtle, Long-spined sea urchin, Magnificent frigatebird, Nassau grouper, Queen angelfish, Red drum, Sheepshead, Southern carpenter bee, Southern yellowjacket, Spotted seatrout, Stoplight parrotfish, Striped mullet, Turkey vulture, Yellow rat snake, Zebra longwing.
