// What people do at a place, for good or bad. place.events names what happens there; each file in events/ holds one thing with its bodies, its words and its rules.
// constructor(people): builds what is drawn. people.stand() puts a person somewhere, people.threat is what the player should see marked, people.on(id, { say, bad, good, long }) speaks to the player: good and plain news once, bad news every time.
// people.on('hear', { x, z, reach, ...burst }) is a sound from a spot, heard up to reach metres away. people.on('harm', why) costs a heart: main.js has the words for each why, and tests/stage.mjs counts it too.
// update(dt, time, hour, player, life): every frame.
// start(player, life, hour): only for what comes now and then. True when it begins; it takes turns with shots and launches.
import bats from './events/bats.js'; // place.houses, ways, pen, fence, seats, flats, lookout, street.lamps: see there
import divers from './events/divers.js'; // place.moor: the mooring buoy
import fire from './events/fire.js';
import glassboat from './events/glassboat.js'; // place.lane: the way of the boats
import helper from './events/helper.js'; // place.post: where they stand
import lighthouse from './events/lighthouse.js'; // at St. Marks only
import road from './events/road.js'; // place.road: its middle line. place.gate: the hour when it closes for the night. place.street: a street of a town, see there
import skiff from './events/skiff.js'; // place.lane, place.traps

export default { bats, divers, fire, glassboat, helper, lighthouse, road, skiff };
