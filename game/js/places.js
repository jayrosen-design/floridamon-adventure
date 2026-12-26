// All places. The land itself comes from surveys of the real sites (data/places, made by tools/survey). Each file in places/ holds the colours, the weather, which plant grows where, who lives there and what the place teaches.
// x runs east, z runs south, the water lies at height 0.
import canaveral from './places/canaveral.js';
import cypress from './places/cypress.js';
import everglades from './places/everglades.js';
import mangrove from './places/mangrove.js';
import paynes from './places/paynes.js';
import reef from './places/reef.js';
import spring from './places/spring.js';
import scrub from './places/scrub.js';
import pineland from './places/pineland.js';

export const PLACES = {
  everglades,
  paynes,
  canaveral,
  reef,
  spring,
  cypress,
  scrub,
  pineland,
  mangrove,
};
// what a loggerhead eats off the beach of the Cape
Object.assign(canaveral.fauna, { blue_crab: 5, moon_jelly: 4 });
canaveral.beach.push('blue_crab', 'moon_jelly');
export const FAUNA = Object.fromEntries(Object.values(PLACES).map((p) => [p.id, p.fauna]));
export default PLACES;
