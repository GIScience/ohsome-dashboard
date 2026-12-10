import {GrowthRateCssClass} from '../../shared/shared-types';
import {components} from '../../ohsomeapi/ohsome-api-v2-types';

function getCSVHeader(apiVersion: string, attribution: components['schemas']['Attribution']) {
  return `# apiVersion: ${apiVersion}
# attribution.url: ${attribution.url}
# attribution.text: ${attribution.text}
`
}

function percentFormatter(percent: number | null): string {
  if (percent == null) {
    return '-- %';
  }

  percent *= 100;

  let decimals = 0;

  if (Math.abs(percent) < 10) {
    decimals = 2;
    if (Math.abs(percent) < 0.01 && Math.abs(percent) > 0) {
      const smallSign = (percent > 0) ? '< ' : '> -';
      return smallSign + '0.01';
    }
  } else if (Math.abs(percent) < 100) {
    decimals = 1;
  }

  return percent.toFixed(decimals) + ' %';
}

function computeGrowthRateCssClass(gRate: number | null): GrowthRateCssClass {

  if (gRate === null || gRate === undefined) {
    return '';
  } else if (gRate > 0) {
    return 'up';
  } else if (gRate < 0) {
    return 'down';
  } else {
    // (gRate === 0)
    return 'right';
  }
}

const UNITS = {
  '': {
    units: ['', 'k'],
    factor: 1000
  },
  'meter': {
    units: ['m', 'km'],
    factor: 1000
  },
  'm': {
    units: ['m', 'km'],
    factor: 1000
  },
  'm²': {
    units: ['㎡', '㎢'],
    factor: 1000000
  }
};

function kFormatter(meter: number, unit: string): string {
  let value = meter;
  let unitString = UNITS[unit].units[0]; // 'm';
  const unitFactor = UNITS[unit].factor;
  let decimals = 1;
  if (meter >= unitFactor) {
    value = meter / unitFactor;
    unitString = UNITS[unit].units[1]; // 'km';
  }
  if (meter >= 100 * unitFactor) {
    decimals = 0;
  }
  return value.toFixed(decimals) + ' ' + unitString;
}

export {
  getCSVHeader,
  percentFormatter,
  computeGrowthRateCssClass,
  UNITS,
  kFormatter
};
