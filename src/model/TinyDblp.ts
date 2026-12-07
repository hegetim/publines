/* SPDX-FileCopyrightText: 2026 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Author, AuthorCredit, BibMeta, Publication } from './Metadata';

declare const PUBLICATION_API_BASE: string;

type JsonObject = Record<string, unknown>;
type CreatorKind = 'person' | 'group' | 'ambiguous' | 'unknown';
interface Profile extends Author {
    kind: CreatorKind,
    affiliations: { name: string, status: 'primary' | 'former' }[],
}

export interface LookupInfo {
    label: string,
    minQueryLength: number,
    maxQueryLength: number,
}
export interface SearchResult {
    suggestions: [string, Author][],
    notice: string,
}
export interface Bibliography {
    author: Author,
    publications: Publication[],
    notice: string,
}
export class LookupError extends Error {
    constructor(message: string, readonly retryAt = 0) { super(message); }
}

export const lookupError = (error: unknown): LookupError => error instanceof LookupError
    ? error : new LookupError('Could not read the publication service response.');

const invalidResponse = (): never => { throw new LookupError('Invalid response from the publication service.'); };
const object = (value: unknown): JsonObject => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { return invalidResponse(); }
    return value as JsonObject;
};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : invalidResponse();
const text = (value: unknown): string => typeof value === 'string' ? value : invalidResponse();
const integer = (value: unknown): number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : invalidResponse();
const boolean = (value: unknown): boolean => typeof value === 'boolean' ? value : invalidResponse();
const optionalText = (value: unknown): string | undefined => value === undefined ? undefined : text(value);
const url = (value: unknown): URL => {
    const parsed = new URL(text(value));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed : invalidResponse();
};
const author = (value: unknown): Author => {
    const row = object(value);
    return { id: text(row['id']), name: text(row['name']) };
};
const profile = (value: unknown): Profile => {
    const row = object(value);
    const kind = row['kind'];
    if (kind !== 'person' && kind !== 'group' && kind !== 'ambiguous' && kind !== 'unknown') { return invalidResponse(); }
    const affiliations = array(row['affiliations']).map<Profile['affiliations'][number]>(value => {
        const affiliation = object(value);
        const status = affiliation['status'];
        if (status !== 'primary' && status !== 'former') { return invalidResponse(); }
        return { name: text(affiliation['name']), status };
    });
    return { ...author(row), kind, affiliations };
};
const kindHint = (kind: CreatorKind): string => kind === 'ambiguous'
    ? 'ambiguous identity' : kind === 'group' ? 'group identity' : kind === 'unknown' ? 'unknown creator type' : '';

const retryAt = (header: string | null): number => {
    if (header === null) { return 0; }
    const seconds = Number(header);
    const until = Number.isFinite(seconds) ? Date.now() + Math.max(0, seconds) * 1000 : Date.parse(header);
    return Number.isFinite(until) ? until : 0;
};
let retryNotBefore = 0;
const request = async (endpoint: string, params: Record<string, string>, signal?: AbortSignal): Promise<unknown> => {
    if (Date.now() < retryNotBefore) {
        throw new LookupError('Please wait before retrying the publication service.', retryNotBefore);
    }
    const base = new URL(PUBLICATION_API_BASE, window.location.href);
    if (!base.pathname.endsWith('/')) { base.pathname += '/'; }
    const target = new URL(endpoint, base);
    target.search = new URLSearchParams(params).toString();
    let response: Response;
    try { response = await fetch(target, signal ? { signal } : {}); }
    catch (error) {
        if (signal?.aborted) { throw error; }
        throw new LookupError('Could not reach the publication service.');
    }
    if (!response.ok) {
        const message = response.status === 404
            ? endpoint === 'publications' ? 'Author not found in this DBLP snapshot.' : 'The publication service endpoint was not found.'
            : response.status === 429 ? 'The publication service is busy. Please retry shortly.'
            : response.status === 503 ? 'The publication service is unavailable.'
            : 'Could not load data from the publication service.';
        const until = retryAt(response.headers.get('Retry-After'));
        retryNotBefore = Math.max(retryNotBefore, until);
        throw new LookupError(message, until);
    }
    try { return await response.json(); }
    catch (error) {
        if (signal?.aborted) { throw error; }
        return invalidResponse();
    }
};

// Only successful information requests are cached; manual retry can recover.
let infoRequest: Promise<LookupInfo> | undefined;
export const info = (): Promise<LookupInfo> => infoRequest ??= request('info', {}).then(value => {
    const root = object(value);
    const dataset = object(root['dataset']);
    const search = object(root['search']);
    return {
        label: `DBLP snapshot ${text(dataset['snapshot'])}`,
        minQueryLength: integer(search['minQueryLength']),
        maxQueryLength: integer(search['maxQueryLength']),
    };
}).catch(error => { infoRequest = undefined; throw lookupError(error); });

export const findAuthors = async (query: string, signal?: AbortSignal): Promise<SearchResult> => {
    const result = object(await request('authors', { q: query }, signal));
    const suggestions: [string, Author][] = array(result['authors']).map(value => {
        const hit = object(value);
        const resolved = profile(hit);
        const alias = optionalText(hit['matchedName']);
        const hints = [
            ...resolved.affiliations.map(a => `${a.status === 'former' ? 'formerly ' : ''}${a.name}`),
            alias ? `also known as ${alias}` : '',
            kindHint(resolved.kind),
        ].filter(Boolean);
        return [`${resolved.name}${hints.length ? ` (${hints.join('; ')})` : ''}`, resolved];
    });
    const partial = result['partial'] === undefined ? false : boolean(result['partial']);
    const truncated = result['truncated'] === undefined ? false : boolean(result['truncated']);
    return {
        suggestions,
        notice: [partial ? 'Search stopped early; results may be incomplete.' : '',
            truncated ? 'Only the initial part of your query was used.' : ''].filter(Boolean).join(' '),
    };
};

const metadata = (row: JsonObject): BibMeta => {
    const common = { pages: optionalText(row['pages']), link: undefined,
        ...(row['publicationNumber'] === undefined ? {} : { publicationNumber: text(row['publicationNumber']) }) };
    switch (row['kind']) {
        case 'article': return { ...common, kind: 'article', journal: optionalText(row['journal']),
            volume: optionalText(row['volume']), number: optionalText(row['issue']) };
        case 'inproceedings': case 'incollection':
            return { ...common, kind: row['kind'], booktitle: optionalText(row['booktitle']) };
        case 'phdthesis': return { ...common, kind: 'phdthesis', school: optionalText(row['school']) };
        default: return invalidResponse();
    }
};
export const loadPublications = async (id: string, signal?: AbortSignal): Promise<Bibliography> => {
    const result = object(await request('publications', { author: id }, signal));
    const requested = profile(result['author']);
    if (requested.id !== id) { return invalidResponse(); }
    const dictionary = object(result['authorsById']);
    const authors = new Map<string, Author>();
    for (const [pid, value] of Object.entries(dictionary)) {
        const resolved = author(value);
        if (resolved.id !== pid) { return invalidResponse(); }
        authors.set(pid, resolved);
    }
    const publications = array(result['publications']).map(value => {
        const row = object(value);
        const credits: AuthorCredit[] = array(row['authors']).map(value => {
            const credit = object(value);
            if (credit['id'] === null) { return { id: null, name: text(credit['name']) }; }
            const resolved = authors.get(text(credit['id']));
            return resolved ?? invalidResponse();
        });
        return { title: text(row['title']), year: integer(row['year']), informal: boolean(row['informal']),
            url: url(row['url']), authors: credits, metadata: metadata(row) };
    });
    return { author: requested, publications,
        notice: requested.kind === 'ambiguous'
            ? 'DBLP marks this identity as ambiguous; its publications may belong to different creators.'
            : kindHint(requested.kind) };
};
