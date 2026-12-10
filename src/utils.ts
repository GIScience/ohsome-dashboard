import moment from 'moment';
import {environment} from './environments/environment';

export default class Utils {
  static sanitizeLabel(label) {
    if (label == undefined) {
      return ''
    }
    if (label.includes('-_-')) {
      label = label.split('-_-')[1];
    }
    return label.replace(/__/g, ' ');
  }

  static loadEnv<T>(name: string, defaultValue: T): T {
    const value = this.getObjectProperty<T>(environment, name);

    return value !== undefined && value !== ''
      ? value
      : defaultValue;
  }

  static getObjectProperty<T = unknown>(obj: unknown, path: string): T | undefined {
    return path
      .split('.')
      .reduce<any>((o, key) => o?.[key], obj);
  }

  static setObjectProperty(obj = {}, path, val) {
    const keys = path.split('.')
    const last = keys.pop()
    keys.reduce((o, k) => o[k] ??= {}, obj)[last] = val
  }

  static getFromParamsOrDefault<T>(params: URLSearchParams, key: string, def: T): T {
    if (!params.has(key)) {
      return def;
    }
    if (Array.isArray(def)) {
      return (params.get(key)?.split(",") || []) as T;
    }
    // if (typeof def === 'string')
    return (params.get(key) || '') as T;
  }

  // helper function which calculates a matching start date for a given end date and peri od
  // such that: start + n*period ~= end
  static calculateStartDateFromEndAndPeriod(endDate: string, period: string, minDate: string | undefined | null): string {
    if (!minDate) return '';
    const min = moment(minDate);
    const time = moment(endDate);
    const p = moment.duration(period);
    const multiplePeriod = moment.duration();
    do {
      multiplePeriod.add(p);
    } while (moment(time).subtract(multiplePeriod) > min);
    multiplePeriod.subtract(p);
    return moment(time).subtract(multiplePeriod).toISOString();
  }

  static async wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Equality check for 2 sting arrays.
   * - Duplicates are ignored
   * - Order does not matter
   */
  static arraysEqualUnordered(a: string[], b: string[]): boolean {
    const setA = new Set(a);
    const setB = new Set(b);
    if (setA.size !== setB.size) return false;
    for (const item of setA) {
      if (!setB.has(item)) return false;
    }
    return true;
  }

  static getUnitByMeasure(measure: string): string {

    const units: Record<string, string> = {
      'count': '',
      'length': 'm',
      'area': 'm²',
      'perimeter': 'm'
    }

    const unit = units[measure];
    if (unit == undefined) throw new TypeError(`${measure} has no known unit.`)

    return unit;
  }

  static capitalizeFirstLetter(str: string): string {
    if (str.trim() === "") return str.trim();
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

}

