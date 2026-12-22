// Two normal components in log-seconds: ordinary transitions and breaks.
// Fixed-width bins bound the cost of EM even for multi-year histories.
interface Component {
  mean: number;
  variance: number;
  weight: number;
}

function score(x: number, c: Component) {
  return Math.log(c.weight) - (Math.log(c.variance) + (x - c.mean) ** 2 / c.variance) / 2;
}

// Weighted first and second moments avoid allocating a responsibility array.
function moments() {
  let mass = 0,
    sum = 0,
    squares = 0;
  return {
    add(x: number, weight: number) {
      mass += weight;
      sum += weight * x;
      squares += weight * x * x;
    },
    get mass() {
      return mass;
    },
    component(total: number): Component {
      const mean = sum / mass;
      // A variance floor prevents repeated identical gaps collapsing a component.
      return { mean, variance: Math.max(0.04, squares / mass - mean * mean), weight: mass / total };
    },
  };
}

export function learnGaps(times: readonly number[]) {
  if (times.length < 201) return;
  const bins = new Map<number, number>();
  let long = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i]! - times[i - 1]!;
    if (gap <= 0) continue;
    if (gap >= 180000) long++;
    const x = Math.round(20 * Math.log(gap / 1000)) / 20;
    bins.set(x, (bins.get(x) ?? 0) + 1);
  }
  if (long < 10) return;
  let feed = { mean: Math.log(6), variance: 2, weight: 0.95 };
  let pause = { mean: Math.log(900), variance: 3, weight: 0.05 };
  const probability = (x: number) => 1 / (1 + Math.exp(score(x, pause) - score(x, feed)));
  for (let step = 0; step < 40; step++) {
    const views = moments(),
      breaks = moments();
    for (const [x, count] of bins) {
      const w = count * probability(x);
      views.add(x, w);
      breaks.add(x, count - w);
    }
    if (views.mass < 100 || breaks.mass < 5) return;
    const total = views.mass + breaks.mass;
    feed = views.component(total);
    pause = breaks.component(total);
  }
  // Reject overlapping modes or an implausible crossover. Keep the fallback
  // rather than forcing ordinary fast and slow scrolling into separate sessions.
  if (pause.mean - feed.mean < Math.sqrt(feed.variance + pause.variance)) return;
  let cap = 0;
  for (let seconds = 1; seconds <= 600; seconds++) {
    const p = probability(Math.log(seconds));
    if (p >= 0.75) cap = seconds;
    if (p < 0.5 && Math.log(seconds) > feed.mean) {
      if (seconds <= 60 || cap < 30) return;
      const split = (seconds - 1) * 1000;
      // Leave room for the upper sensitivity scenario below the session break.
      return { split, cap: Math.min(cap * 1000, 180000, Math.floor(split / 1.5)) };
    }
  }
}
