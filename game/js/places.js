// All places. The land itself comes from surveys of the real sites (data/places, made by tools/survey). Each file in places/ holds the colours, the weather, which plant grows where, who lives there and what the place teaches.
// x runs east, z runs south, the water lies at height 0.
import campus from './places/campus.js';
import canaveral from './places/canaveral.js';
import cypress from './places/cypress.js';
import everglades from './places/everglades.js';
import keys from './places/keys.js';
import mangrove from './places/mangrove.js';
import marsh from './places/marsh.js';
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
  campus,
  marsh,
  keys,
};
export const FAUNA = Object.fromEntries(Object.values(PLACES).map((p) => [p.id, p.fauna]));
export default PLACES;
