import type {FilterOption, FilterType} from '../types';

/** One filter value read back from the URL: the value, if any part of it was readable, and what was not. */
export interface DecodedFilter {
  readonly value?: unknown;
  readonly problems: readonly string[];
}

/** The separator between the two ends of a number or date range. */
const RANGE = '..';

function escapeToken(token: string): string {
  return token.replaceAll('\\', String.raw`\\`).replaceAll(',', String.raw`\,`);
}

/** Splits a select value on unescaped commas, undoing `\,` and `\\` as it goes. */
function splitTokens(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let escaped = false;
  for (const char of raw) {
    if (escaped) {
      current += char;
      escaped = false;
    } else if (char === '\\') {
      escaped = true;
    } else if (char === ',') {
      tokens.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  tokens.push(current);
  return tokens;
}

function isOptionValue(value: unknown): value is FilterOption['value'] {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function encodeSelect(value: unknown): string | undefined {
  const values = Array.isArray(value) ? value : [value];
  const tokens = values.filter(isOptionValue).map((token) => escapeToken(String(token)));
  return tokens.length > 0 && tokens.join(',') !== '' ? tokens.join(',') : undefined;
}

function isBound(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function encodeNumber(value: unknown): string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined;
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [min, max]: unknown[] = value;
  if (!isBound(min) || !isBound(max) || (min === null && max === null)) return undefined;
  return `${min ?? ''}${RANGE}${max ?? ''}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function encodeDate(value: unknown): string | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (!isRecord(value)) return undefined;
  const from = typeof value.from === 'string' ? value.from : '';
  const to = typeof value.to === 'string' ? value.to : '';
  return from === '' && to === '' ? undefined : `${from}${RANGE}${to}`;
}

function encodeCustom(value: unknown): string | undefined {
  try {
    // `JSON.stringify` returns undefined for a function or a symbol, despite its type.
    const json: string | undefined = JSON.stringify(value);
    return json;
  } catch {
    // A cycle or a BigInt.
    return undefined;
  }
}

/**
 * A column's filter value as the text of its URL param, by the column's filter type.
 * `undefined` means there is nothing to write: an empty value, or one of the wrong shape.
 */
export function encodeFilter(type: FilterType, value: unknown): string | undefined {
  switch (type) {
    case 'text':
      return typeof value === 'string' && value !== '' ? value : undefined;
    case 'select':
      return encodeSelect(value);
    case 'boolean':
      return typeof value === 'boolean' ? String(value) : undefined;
    case 'number':
      return encodeNumber(value);
    case 'date':
      return encodeDate(value);
    case 'custom':
      return encodeCustom(value);
  }
}

/**
 * Tokens mapped back through the column's options, so a numeric or boolean option comes
 * back as its own type. A column with no options yet (they load later) keeps the tokens as
 * text rather than dropping a filter it cannot check.
 */
function decodeSelect(raw: string, options: readonly FilterOption[] | undefined): DecodedFilter {
  const tokens = splitTokens(raw);
  if (!options || options.length === 0) {
    return {value: tokens.length === 1 ? tokens[0] : tokens, problems: []};
  }
  const values: FilterOption['value'][] = [];
  const problems: string[] = [];
  for (const token of tokens) {
    const option = options.find((candidate) => String(candidate.value) === token);
    if (option) values.push(option.value);
    else problems.push(`no option "${token}"`);
  }
  if (values.length === 0) return {problems};
  return {value: tokens.length === 1 ? values[0] : values, problems};
}

function decodeBound(raw: string): number | null | undefined {
  if (raw === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function decodeNumber(raw: string): DecodedFilter {
  const notANumber = {problems: ['not a number']};
  const at = raw.indexOf(RANGE);
  if (at === -1) {
    const single = Number(raw);
    return Number.isFinite(single) ? {value: single, problems: []} : notANumber;
  }
  const min = decodeBound(raw.slice(0, at));
  const max = decodeBound(raw.slice(at + RANGE.length));
  if (min === undefined || max === undefined || (min === null && max === null)) return notANumber;
  return {value: [min, max], problems: []};
}

function decodeDate(raw: string): DecodedFilter {
  const at = raw.indexOf(RANGE);
  if (at === -1) return {value: raw, problems: []};
  const from = raw.slice(0, at);
  const to = raw.slice(at + RANGE.length);
  if (from === '' && to === '') return {problems: ['an empty date range']};
  return {value: {...(from && {from}), ...(to && {to})}, problems: []};
}

function decodeCustom(raw: string): DecodedFilter {
  try {
    const value: unknown = JSON.parse(raw);
    return {value, problems: []};
  } catch {
    return {problems: ['not valid JSON']};
  }
}

/** The URL param's text back to a filter value. Never throws; what it cannot read is a problem. */
export function decodeFilter(
  type: FilterType,
  raw: string,
  options: readonly FilterOption[] | undefined,
): DecodedFilter {
  if (raw === '') return {problems: ['empty']};
  switch (type) {
    case 'text':
      return {value: raw, problems: []};
    case 'select':
      return decodeSelect(raw, options);
    case 'boolean':
      return raw === 'true' || raw === 'false'
        ? {value: raw === 'true', problems: []}
        : {problems: ['not true or false']};
    case 'number':
      return decodeNumber(raw);
    case 'date':
      return decodeDate(raw);
    case 'custom':
      return decodeCustom(raw);
  }
}
