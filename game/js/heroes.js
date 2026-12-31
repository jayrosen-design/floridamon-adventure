// The animals you can play. Each file in heroes/ holds all that is special about one: body, camera, moves, words, and the goals of its day.
// back, up, look: how far behind and above the animal the camera stands, and how high on it it looks (m). far, high: the same in the air. gap: how close the camera may come to the ground.
// front: from its middle to its mouth. thick: how easily it is touched. wide: how big its splashes are. push: how far it bends the grass. mouth: where a catch hangs (ahead, up, for how long).
// lives: its way of life in a few words, for the choice of an animal. fears, flight: what to watch out for, and what to do when it comes. changed: what is not as in nature, for the page "How real is it?" (optional).
// lives: one line for its card. begin: the hour its day starts, begins: { place: hour } where that differs. plan(n, place): the goals of its day, n grows from day to day.
// flits: a butterfly, always in the air or on a plant. sea: free in deep water. home: where its bed is.
// flits: an insect, always in the air or on a plant. hold: how closely the camera keeps up, 1 for most. also: another body its day needs. fed: the words above what it ate. mends: seconds until a lost heart comes back, 32 for most. sea: free in deep water. home: where its bed is.
//
// What the shared code in player.js, story.js and main.js does for all can be changed by functions in the same file. All are optional.
// born(p): at the start of a day. sense(p): finds p.target. press(p, input): what the buttons do; return true to leave out the bite. steer(p, dt, way, push, input): every movement.
// needs(p, dt): wants besides food and rest. buttons(p, story): { main, second, extra: [icon, word, { off, want, hidden }] }. icons: { name: SVG paths }.
// heard(what, data, p, game): sounds, splashes and words for what p.on() reports; return true when nothing more is to be said. show(dt, p, game): every frame.
// leaves: { place: [plants] }: which plants of a place a plant eater eats there, for the food web.
// lessons: { place: [title, text, picture] }: what a day there teaches this animal, in place of the lesson of the place.
// goals: { kind: { step(story, dt, sun), mark(story) } } for a goal that only this animal has. rests(story): can it sleep here? ends: { why: (by) => [title, line] }.
// below: lives on the bottom of the sea. keen: how much less light than a person it needs under water. floor(p, x, z): what it and the camera stand on, where that is not the ground.
// brings: animals that a place only holds when this one is played. coat: { uniforms, vertex, fragment } for a skin that changes. pose(p, herd, first): moves the bones without a clip.
// quit(p): a visitor lets it go, or its day is over: what it holds comes free. near: how far apart animals live round it, for all, for soaring birds, or by the id of one kind.
// comes(place): hunters that are there only while it is played, loaded when the day begins.
// bodies(place): bodies that are loaded only when it is played there, such as its young. meets: animals the guide must know for it, though they do not live in its places.
// gone(p, game): in free roam the visitor leaves its body.
// Plant eaters take sense, show and the mark for their food from heroes/graze.js.
import american_alligator from './heroes/american_alligator.js';
import american_bison from './heroes/american_bison.js';
import barred_owl from './heroes/barred_owl.js';
import bottlenose_dolphin from './heroes/bottlenose_dolphin.js';
import eastern_indigo_snake from './heroes/eastern_indigo_snake.js';
import florida_scrub_jay from './heroes/florida_scrub_jay.js';
import florida_panther from './heroes/florida_panther.js';
import florida_black_bear from './heroes/florida_black_bear.js';
import florida_manatee from './heroes/florida_manatee.js';
import common_green_darner from './heroes/common_green_darner.js';
import caribbean_reef_octopus from './heroes/caribbean_reef_octopus.js';
import gopher_tortoise from './heroes/gopher_tortoise.js';
import great_blue_heron from './heroes/great_blue_heron.js';
import great_hammerhead from './heroes/great_hammerhead.js';
import key_deer from './heroes/key_deer.js';
import loggerhead_sea_turtle from './heroes/loggerhead_sea_turtle.js';
import marsh_rabbit from './heroes/marsh_rabbit.js';
import mexican_free_tailed_bat from './heroes/mexican_free_tailed_bat.js';
import north_american_river_otter from './heroes/north_american_river_otter.js';
import osprey from './heroes/osprey.js';
import palamedes_swallowtail from './heroes/palamedes_swallowtail.js';
import pig_frog from './heroes/pig_frog.js';
import sand_fiddler_crab from './heroes/sand_fiddler_crab.js';
import sandhill_crane from './heroes/sandhill_crane.js';

export const HEROES = {
  american_alligator,
  great_blue_heron,
  pig_frog,
  palamedes_swallowtail,
  north_american_river_otter,
  bottlenose_dolphin,
  florida_scrub_jay,
  florida_panther,
  loggerhead_sea_turtle,
  florida_manatee,
  common_green_darner,
  caribbean_reef_octopus,
  marsh_rabbit,
  osprey,
  american_bison,
  key_deer,
  sandhill_crane,
  florida_black_bear,
  great_hammerhead,
  gopher_tortoise,
  barred_owl,
  eastern_indigo_snake,
  mexican_free_tailed_bat,
  sand_fiddler_crab,
};
export default HEROES;
