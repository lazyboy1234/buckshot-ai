import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { applyAction, bayesianBluffAI, beginRound, deal, naiveRandomAI, newState, observation, seeded } from './ai_engine.js';

const destination = process.argv[2] ||
  '/Volumes/IX-Offload/Offload/Videos/lazyboy-studio/lb02-buckshot-ai/captures/sim_1000_results.json';
const perCohort = 500;
const seed = 0x1b021208;

function cohort(label, challenger) {
  const result = { label, matches: perCohort, wins: 0, roundWins: [0, 0, 0], totalShots: 0, totalItems: 0 };
  for (let n = 0; n < perCohort; n++) {
    let roundsWon = 0;
    for (let round = 1; round <= 3; round++) {
      const roundSeed = (seed + n * 93821 + round * 813197) >>> 0;
      const state = newState(seeded(roundSeed));
      const random = [seeded(roundSeed ^ 0xac12), seeded(roundSeed ^ 0xba27)];
      beginRound(state, round, (n + round) % 2);
      for (let i = 0; state.result === null; i++) {
        if (i > 500) throw Error('Simulation did not finish: ' + n + '/' + round);
        if (!state.deck.length) deal(state);
        const actor = state.turn;
        const choose = actor === 1 ? challenger : naiveRandomAI;
        const action = choose(observation(state, actor), random[actor]);
        applyAction(state, actor, action);
        if (action.type === 'fire') result.totalShots++;
        else result.totalItems++;
      }
      if (state.result === 1) {
        result.roundWins[round - 1]++;
        roundsWon++;
      }
    }
    if (roundsWon >= 2) result.wins++;
  }
  result.winRate = result.wins / result.matches;
  return result;
}

const baseline = cohort('Random vs random', naiveRandomAI);
const bayesian = cohort('Bayesian vs random', bayesianBluffAI);
const payload = { matches: baseline.matches + bayesian.matches, playedRounds: 3 * (baseline.matches + bayesian.matches),
  seed, scoring: 'Best of three; all three rounds played, starting turn alternated on shared seeds.',
  baseline, bayesian, liftPercentagePoints: Math.round(1000 * (bayesian.winRate - baseline.winRate)) / 10 };
mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, JSON.stringify(payload, null, 2) + '\n');
console.log(JSON.stringify(payload, null, 2));
