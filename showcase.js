// The showcase plays the same rules as the game, with fixed draws and decisions.
// Time here is elapsed seconds, not wall-clock or video-edit time.
const round1 = { shells: 'BLLB' };
const reload1 = { shells: 'BLBL' };
const round2 = { shells: 'LLLBBB', items: [
  ['cigs', 'glass', 'beer', 'inverter'], ['cigs', 'glass', 'cuffs', 'saw'],
] };
const reload2 = { shells: 'LLBLBB', items: [
  ['beer', 'glass', 'saw', 'inverter'], ['glass', 'cigs', 'cuffs', 'inverter'],
] };
const round3 = { shells: 'BLLBLLBB', items: [
  ['saw', 'glass', 'inverter', 'saw'], ['saw', 'beer', 'cigs', 'cuffs'],
] };

const actions = [];
const add = (t, command, data = {}) => actions.push({ t, command, ...data });
const round = (t, number, deal) => add(t, 'round', { number, deal });
const voice = (t, index) => add(t, 'voice', { index });
const cam = (t, focus) => add(t, 'cam', { focus });
const note = (t, text) => add(t, 'note', { text });
const use = (t, actor, item) => add(t, 'item', { actor, item });
function shot(t, fire, actor, target) {
  add(t, 'aim', { actor, target });
  add(fire, 'fire', { actor, target });
}

round(0, 1, round1);
voice(.65, 1);
cam(4.8, 'table');
note(7.5, 'A blank on yourself gives you another turn.');
shot(9.05, 11.1, 0, 'self');
voice(11.65, 4);
cam(14.6, 'dealer');
shot(16.45, 19.0, 0, 'other');
voice(19.6, 6);
cam(24, 'table');
note(24.4, 'One live. One blank. Dealer’s turn.');
shot(25.8, 30.2, 1, 'other');
cam(32.2, 'monitor');
shot(35.8, 39.0, 0, 'other');
cam(41.45, 'table');
add(43.25, 'load', { deal: reload1 });
voice(44, 2);
shot(48.8, 52.4, 1, 'other');
cam(54.2, 'dealer');
note(56.15, 'One charge each.');
shot(60.1, 66.5, 0, 'other');
cam(69.4, 'monitor');

round(75, 2, round2);
cam(79.1, 'table');
shot(81.9, 85.1, 0, 'other');
use(88.4, 1, 'cigs');
voice(89.05, 7);
use(94.3, 1, 'glass');
voice(94.95, 8);
use(100.3, 1, 'cuffs');
voice(100.85, 9);
shot(105.3, 108.0, 1, 'other');
use(111, 1, 'saw');
voice(111.55, 10);
shot(115.9, 118.4, 1, 'other');
cam(119.8, 'monitor');
use(122.2, 0, 'cigs');
shot(126.05, 128.25, 0, 'other');
shot(130.4, 132.1, 1, 'self');
shot(134.8, 136.35, 1, 'other');
add(138.6, 'load', { deal: reload2 });
voice(139.05, 2);
use(144.15, 0, 'beer');
use(148.5, 0, 'glass');
use(153.1, 0, 'saw');
shot(156.3, 158.4, 0, 'other');
shot(160.35, 163.7, 1, 'other');
shot(166.25, 170.1, 0, 'other');
shot(172.1, 175.35, 1, 'other');
cam(176.9, 'table');
use(179.2, 0, 'inverter');
shot(182.25, 187.1, 0, 'other');
cam(189.45, 'monitor');

round(195, 3, round3);
cam(200.5, 'table');
note(202.5, 'At two charges each, the defibrillator wires cut.');
shot(206.3, 211.25, 0, 'self');
voice(212, 4);
use(219.0, 0, 'saw');
shot(222.8, 227.25, 0, 'other');
cam(229.3, 'dealer');
use(233.25, 1, 'saw');
voice(234.1, 10);
shot(239.3, 244.3, 1, 'other');
cam(246.5, 'monitor');
use(249.4, 0, 'glass');
shot(253.6, 258.6, 0, 'other');
shot(262.15, 268.30, 1, 'other');
cam(270.4, 'dealer');
voice(274.25, 3);
cam(279.2, 'table');
shot(281.9, 286.1, 0, 'other');
voice(286.65, 11);
cam(288.6, 'monitor');
shot(294.8, 300.0, 1, 'other');
cam(304, 'table');
note(305.15, 'Last shell. The count says blank.');
use(309.55, 0, 'inverter');
use(316.4, 0, 'saw');
shot(321.45, 328.75, 0, 'other');
voice(329.30, 12);

export const SHOWCASE_SECONDS = 335;
export const SHOWCASE = actions.sort((a, b) => a.t - b.t);
