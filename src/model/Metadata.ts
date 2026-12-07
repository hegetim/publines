/* SPDX-FileCopyrightText: 2024 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import _ from "lodash";
import { chain, matchString, TupleToUnion } from "./Util";
import { Codec, productCodec, stringCodec } from "./StringCoded";

export interface Author {
    name: string,
    id: string,
}

// Unresolved credits are display-only; selectable authors always have a PID.
export type AuthorCredit = Author | { id: null, name: string };

export interface AuthorSearchHit {
    author: Author,
    description: string,
}

export interface Publication {
    title: string,
    authors: AuthorCredit[],
    metadata: BibMeta,
    year: number,
    url: URL,
    informal: boolean,
}

type MayHasPages = { pages: { from: string, to: string } | string | undefined };
type MayHasLink = { link: URL | undefined };

export type BibMeta = ({
    kind: 'article',
    journal: string | undefined,
    volume: string | undefined,
    number: string | undefined,
} | {
    kind: 'inproceedings' | 'incollection',
    booktitle: string | undefined,
} | {
    kind: 'phdthesis' | 'masterthesis',
    school: string | undefined,
} | {
    kind: 'incomplete',
    desc: string,
}) & MayHasLink & MayHasPages & { publicationNumber?: string };

export const excludeInformalOpts = ['none', 'all', 'repeated'] as const;
export type ExcludeInformal = TupleToUnion<typeof excludeInformalOpts>;

export const filterInformal = (publ: Publication[], conf: ExcludeInformal): Publication[] => matchString(conf, {
    'none': () => publ,
    'all': () => publ.filter(p => !p.informal),
    'repeated': () => {
        const formalTitles = new Set(publ.filter(p => !p.informal).map(p => p.title.toLowerCase()));
        return publ.filter(p => !p.informal || !formalTitles.has(p.title.toLowerCase()));
    }
});

export type YearFilter = false | { fromIncl: number, toIncl: number };

export const filterByYear = (publ: Publication[], filter: YearFilter): Publication[] => {
    if (filter === false) { return publ; }
    else { return publ.filter(p => p.year >= filter.fromIncl && p.year <= filter.toIncl); }
}

export const mkFilter = (informal: ExcludeInformal, year: YearFilter): (ps: Publication[]) => Publication[] =>
    chain((ps: Publication[]) => filterInformal(ps, informal)).then(ps => filterByYear(ps, year)).run;

const authorCodec: Codec<Author> = productCodec({ id: stringCodec(), name: stringCodec() });

export const saveAuthor = (author: Author) => authorCodec.enc(author)
export const loadAuthor = (s: string) => authorCodec.dec(s)[0]
