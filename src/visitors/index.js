// Imports every visitor pack so they register themselves.
import './humans_core.js';
import './monsters_core.js';
// -- swarm packs --
import './monsters_body.js';
import './monsters_subtle.js';
import './monsters_nightmare.js';
import './monsters_feast.js';
import './humans_pack.js';
export { MONSTERS, HUMANS } from './registry.js';
