import { ITEMS, ROUNDS, counts } from './ai_engine.js';

const paper = '#f0eee6';
const green = '#d7eda9';
const red = '#f5917b';
const cyan = '#82cbd0';

export function paintReel(ctx, { phase, speech, note, state, debugText, debugFail, prototype, debugging }) {
  const width = ctx.canvas.width, height = ctx.canvas.height;
  const surface = '#171b18';
  const face = '"SF Pro", system-ui';
  function text(words, x, y, px, color = paper, weight = 700, align = 'left', font = face, max = width - 45) {
    ctx.font = weight + ' ' + px + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(words, x, y, max);
  }
  function rectangle(x, y, w, h, fill = surface, stroke = '#4b5248') {
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1); }
  }
  if (prototype || debugging) {
    const rows = debugText.split('\n');
    const color = prototype ? '#172018' : debugFail ? '#ffa18b' : '#b8f296';
    const font = 'ui-monospace, monospace';
    ctx.font = '700 22px ' + font;
    const w = Math.max(...rows.map((row) => ctx.measureText(row).width)) + 30;
    rectangle(34, 31, w, 21 + rows.length * 30, prototype ? '#e3e5dc' : '#141916', prototype ? null : color);
    rows.forEach((row, i) => text(row, 49, 58 + i * 30, 22, color, 700, 'left', font));
    return;
  }

  const { live, blank } = counts(state);
  const margin = 43;
  text('ROUND 0' + state.round + ' / 03', margin, 59, 17, green, 800);
  text(ROUNDS[state.round - 1]?.name || '', margin, 86, 22, paper, 800);

  for (const [i, chip] of [[live + ' LIVE', red], [blank + ' BLANK', cyan]].entries()) {
    const x = width / 2 + (i ? 6 : -104);
    rectangle(x, 38, 99, 35);
    rectangle(x + 10, 48, 6, 14, chip[1], null);
    text(chip[0], x + 23, 61, 16, paper, 820);
  }
  text('$70,000 IN PLAY', width / 2, 94, 13, '#aeb7aa', 730, 'center');
  const health = (name, hp, y, accent) => {
    text(name, width - margin - 107, y, 17, paper, 760, 'right');
    for (let n = 0; n < state.maxHp; n++) {
      const x = width - margin - 95 + n * 19;
      ctx.fillStyle = n < hp ? accent : '#66675f';
      ctx.beginPath(); ctx.moveTo(x + 5, y - 14); ctx.lineTo(x + 17, y - 14);
      ctx.lineTo(x + 12, y); ctx.lineTo(x, y); ctx.fill();
    }
  };
  health('DEALER', state.hp[1], 57, red);
  health('YOU', state.hp[0], 84, green);
  if (state.wires && phase !== 'end') {
    rectangle(width / 2 - 120, 107, 240, 33, '#261b15', '#7d463c');
    text('WIRES CUT · NO HEALING', width / 2, 129, 15, red, 820, 'center');
  }
  if (phase === 'match') {
    state.inventory[0].forEach((item, i) => {
      const x = margin + 117 * i;
      rectangle(x, height - 81, 110, 47);
      text('0' + (i + 1), x + 7, height - 62, 12, green, 800);
      text(ITEMS[item].name, x + 7, height - 44, 14, paper, 770, 'left', 98);
    });
    if (state.result === null) {
      text(state.turn === 0 ? 'YOUR TURN' : 'DEALER’S TURN', width / 2 + 57, height - 60, 15, green, 800, 'center');
    }
    text(note, width / 2 + 57, height - 33, 20, paper, 720, 'center', width - 740);
  }
  if (phase === 'end') {
    const x = 79, y = height * .34;
    rectangle(x, y, width * .46, height * .235, '#171b18eb', '#6c8157');
    text('DEALER FLATLINED', x + 31, y + 61, 24, green, 790);
    text('$70,000', x + 27, y + 147, 88, paper, 870);
    text('COLLECTED', x + 31, y + 203, 48, paper, 800);
  }
  if (speech) {
    ctx.font = '720 23px ' + face;
    const row = speech.text;
    const span = Math.min(width - 84, ctx.measureText(row).width + 117);
    const x = (width - span) / 2;
    const y = height - 165;
    rectangle(x, y, span, 50);
    text('DEALER', x + 13, y + 31, 14, green, 820);
    text(row, x + 82, y + 33, 23, paper, 720, 'left', span - 96);
  }
}
