const MAX_ITERATIONS = 100;
const PRECISION = 1e-10;

/**
 * Finds the rate at which `npv` is 0.
 *
 * @returns {number} NaN if there is no such rate, or it was not found.
 */
export function findRate(npv, npvFirstDeriv, firstGuess) {
  const rate = newtonsMethod(npv, npvFirstDeriv, firstGuess);
  return Number.isNaN(rate) ? newtonsMethod(npv, npvFirstDeriv, 0) : rate;
}

function newtonsMethod(npv, npvFirstDeriv, firstGuess) {
  let rate = firstGuess;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const nextRate = rate - npv(rate) / npvFirstDeriv(rate);
    if (Number.isNaN(nextRate)) return NaN;

    if (nextRate <= -1) {
      // `npv` raises `1 + rate` to a fraction of a year, so it has no value below -100%.
      // Go halfway there instead of the full step.
      rate = (rate - 1) / 2;
    } else if (Math.abs(nextRate - rate) <= PRECISION) {
      return nextRate;
    } else {
      rate = nextRate;
    }
  }

  return NaN;
}
