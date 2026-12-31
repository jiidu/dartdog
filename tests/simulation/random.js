/** Repeatable random numbers, so that two versions of the recognition see the same darts. */
export function createRandom(seed) {
  let state = seed;
  const uniform = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  // The first values of nearby seeds resemble each other.
  for (let i = 0; i < 10; i += 1) {
    uniform();
  }
  return {
    uniform,
    between: (min, max) => min + uniform() * (max - min),
    pick: (values) => values[Math.floor(uniform() * values.length)],
    /** Normal distribution with the standard deviation `spread`. */
    normal: (spread) =>
      Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()) * spread,
  };
}
