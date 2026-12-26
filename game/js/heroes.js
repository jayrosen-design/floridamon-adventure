// The animals you can play. Each file in heroes/ holds all that is special about one: body, camera, moves, words, and the goals of its day.
// back, up, look: how far behind and above the animal the camera stands, and how high on it it looks (m). far, high: the same in the air. gap: how close the camera may come to the ground.
// front: from its middle to its mouth. thick: how easily it is touched. wide: how big its splashes are. push: how far it bends the grass. mouth: where a catch hangs (ahead, up, for how long).
// flits: a butterfly, always in the air or on a plant. sea: free in deep water. home: where its bed is.
//
// What the shared code in player.js, story.js and main.js does for all can be changed by functions in the same file. All are optional.
// born(p): at the start of a day. sense(p): finds p.target. press(p, input): what the buttons do; return true to leave out the bite. steer(p, dt, way, push, input): every movement.
// needs(p, dt): wants besides food and rest. buttons(p, story): { main, second, extra: [icon, word, { off, want, hidden }] }. icons: { name: SVG paths }.
// heard(what, data, p, game): sounds, splashes and words for what p.on() reports; return true when nothing more is to be said. show(dt, p, game): every frame.
// goals: { kind: { step(story, dt, sun), mark(story) } } for a goal that only this animal has. rests(story): can it sleep here? ends: { why: (by) => [title, line] }.
// below: lives on the bottom of the sea. keen: how much less light than a person it needs under water. floor(p, x, z): what it and the camera stand on, where that is not the ground.
// brings: animals that a place only holds when this one is played. coat: { uniforms, vertex, fragment } for a skin that changes. pose(p, herd, first): moves the bones without a clip.
// Plant eaters take sense, show and the mark for their food from heroes/graze.js.
import american_alligator from './heroes/american_alligator.js';
import bottlenose_dolphin from './heroes/bottlenose_dolphin.js';
import caribbean_reef_octopus from './heroes/caribbean_reef_octopus.js';
import great_blue_heron from './heroes/great_blue_heron.js';
import north_american_river_otter from './heroes/north_american_river_otter.js';
import palamedes_swallowtail from './heroes/palamedes_swallowtail.js';
import pig_frog from './heroes/pig_frog.js';

export const HEROES = {
  american_alligator,
  great_blue_heron,
  pig_frog,
  palamedes_swallowtail,
  north_american_river_otter,
  bottlenose_dolphin,
  caribbean_reef_octopus,
};
export default HEROES;
