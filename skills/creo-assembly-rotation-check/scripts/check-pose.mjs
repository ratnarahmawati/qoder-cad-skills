import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function wrapDegrees(value) {
  const remainder = value % 360;
  if (remainder >= 180) return remainder - 360;
  if (remainder < -180) return remainder + 360;
  return remainder || 0;
}

export function comparePose(targetDeg, measuredDeg, toleranceDeg) {
  if (![targetDeg, measuredDeg, toleranceDeg].every(Number.isFinite) || toleranceDeg < 0 || toleranceDeg >= 180) {
    throw new RangeError('Angles must be finite; tolerance must be at least 0 and less than 180 degrees.');
  }
  const delta = wrapDegrees(wrapDegrees(measuredDeg) - wrapDegrees(targetDeg));
  const absoluteErrorDeg = Math.abs(delta);
  const atBoundary = toleranceDeg > 0 && Math.abs(absoluteErrorDeg - toleranceDeg) <= Number.EPSILON * 360;
  return {
    targetDeg, measuredDeg, toleranceDeg,
    signedErrorDeg: absoluteErrorDeg === 180 ? null : delta,
    absoluteErrorDeg,
    withinTolerance: absoluteErrorDeg <= toleranceDeg || atBoundary,
  };
}

function run(args) {
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (args.length !== 3 || !args.every(arg => decimal.test(arg))) {
    console.error('Usage: node check-pose.mjs <target-deg> <measured-deg> <tolerance-deg>');
    return 1;
  }
  try {
    const result = comparePose(...args.map(Number));
    console.log(JSON.stringify(result));
    return result.withinTolerance ? 0 : 2;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = run(process.argv.slice(2));
}
