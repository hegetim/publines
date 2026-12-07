/* SPDX-FileCopyrightText: 2026 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The legacy adapter stays independent and selectable; there is no automatic fallback.
import * as Dblp from './Dblp';
import * as TinyDblp from './TinyDblp';
import { Author } from './Metadata';

export type Source = 'dblp' | 'dblp-live';
export const info = (source: Source): Promise<TinyDblp.LookupInfo> => source === 'dblp'
    ? TinyDblp.info() : Promise.resolve({ label: 'Live dblp.org API (legacy)', minQueryLength: 1, maxQueryLength: Infinity });

export const findAuthors = async (source: Source, query: string, signal?: AbortSignal): Promise<TinyDblp.SearchResult> => {
    if (source === 'dblp') { return TinyDblp.findAuthors(query, signal); }
    const result = await Dblp.findAuthor(query);
    if (result === 'error' || result === 'not_ok') { throw new TinyDblp.LookupError('Could not search the live dblp.org API.'); }
    return { suggestions: Dblp.mkSuggestions(result), notice: '' };
};

export const loadPublications = async (source: Source, author: Author, signal?: AbortSignal): Promise<TinyDblp.Bibliography> => {
    if (source === 'dblp') { return TinyDblp.loadPublications(author.id, signal); }
    const result = await Dblp.loadPublications(author.id);
    if (result === 'error' || result === 'not_ok') { throw new TinyDblp.LookupError('Could not load publications from the live dblp.org API.'); }
    const publications = Dblp.parsePublications(result.raw);
    if (publications === 'error') { throw new TinyDblp.LookupError('Could not read the dblp.org XML response.'); }
    return { author, publications, notice: '' };
};
