/* SPDX-FileCopyrightText: 2024-2026 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./MainAuthor.css"
import _ from "lodash";
import { Author } from "../model/Metadata";
import * as Lookup from "../model/AuthorLookup";
import { LookupError, LookupInfo, SearchResult, lookupError } from "../model/TinyDblp";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPencil, faXmark } from "@fortawesome/free-solid-svg-icons";
import { cls } from "../model/Util";
import { Loading } from "./Loading";
import { LookupFailure } from "./LookupFailure";

type FetchedAuthors = SearchResult | LookupError | 'init' | 'loading';

export const MainAuthor = (props: {
    author: Author | undefined,
    setAuthor: (author: Author) => Promise<void> | void,
    source: Lookup.Source,
}) => {
    const [isEditing, setEditing] = useState(false);
    const [searchString, setSearchString] = useState("");
    const [resultsList, setResultsList] = useState<FetchedAuthors>('init');
    const [info, setInfo] = useState<LookupInfo | LookupError | 'loading'>('loading');
    const [infoRetry, setInfoRetry] = useState(0);
    const generation = useRef(0);
    const controller = useRef<AbortController>();

    useEffect(() => {
        let active = true;
        setInfo('loading');
        Lookup.info(props.source).then(value => { if (active) { setInfo(value); } })
            .catch(error => { if (active) { setInfo(lookupError(error)); } });
        return () => { active = false; };
    }, [props.source, infoRetry]);

    const fetchAuthors = useCallback((query: string) => {
        controller.current?.abort();
        const request = ++generation.current;
        const next = new AbortController();
        controller.current = next;
        setResultsList('loading');
        Lookup.findAuthors(props.source, query, next.signal)
            .then(result => { if (request === generation.current) { setResultsList(result); } })
            .catch(error => { if (request === generation.current && !next.signal.aborted) { setResultsList(lookupError(error)); } });
    }, [props.source]);
    const debouncedFetch = useMemo(() => _.debounce(fetchAuthors, 250), [fetchAuthors]);
    useEffect(() => () => {
        debouncedFetch.cancel();
        generation.current++;
        controller.current?.abort();
    }, [debouncedFetch]);

    const handleTyping = (e: React.ChangeEvent<HTMLInputElement>) => {
        const query = e.target.value;
        setSearchString(query);
        debouncedFetch.cancel();
        generation.current++;
        controller.current?.abort();
        if (info === 'loading' || info instanceof LookupError) { return; }
        const capped = Array.from(query.trim()).slice(0, info.maxQueryLength).join('');
        const length = capped.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
        if (length < info.minQueryLength) { setResultsList('init'); }
        else { setResultsList('loading'); debouncedFetch(query); }
    };

    const mkResultsList = () => {
        if (resultsList instanceof LookupError) {
            return <LookupFailure error={resultsList} retry={() => fetchAuthors(searchString)} />;
        } else if (resultsList === 'init') { return ""; }
        else if (resultsList === 'loading') { return <Loading />; }
        return <React.Fragment>
            {resultsList.notice && <div className="lookup-notice">{resultsList.notice}</div>}
            {resultsList.suggestions.length === 0
                ? <span className="author-results-empty">no results found</span>
                : resultsList.suggestions.map(([hint, author]) =>
                    <div {...cls("author-result-item", "click-me")} key={author.id} title={hint}
                        onClick={() => {
                            debouncedFetch.cancel(); generation.current++; controller.current?.abort();
                            setEditing(false); props.setAuthor(author);
                        }}>{hint}</div>)}
        </React.Fragment>;
    };

    const renderMain = () => {
        if (!isEditing && props.author) {
            return <div className="author-name-ready">
                <span className="main-author-label">{props.author.name}</span>
                <div {...cls('author-edit-btn', 'click-me')} onClick={() => setEditing(true)}>
                    <FontAwesomeIcon icon={faPencil} />
                </div>
            </div>;
        } else {
            return <React.Fragment>
                <input className="author-name-input" type="search" value={searchString} onChange={handleTyping}
                    disabled={info === 'loading' || info instanceof LookupError} aria-label="Search for an author" />
                {isEditing ?
                    <div {...cls('author-cancel-btn', 'click-me')} onClick={() => setEditing(false)}>
                        <FontAwesomeIcon icon={faXmark} />
                    </div> : ""}
                <div {...cls('author-results-container', {
                    'author-results-empty': typeof resultsList === 'string' || resultsList instanceof LookupError
                        || resultsList.suggestions.length === 0
                })}> {mkResultsList()} </div>
            </React.Fragment>;
        }
    }

    return <div className="author-name-container">
        <span className="author-name-label">Main author:</span>
        {renderMain()}
        <div className="lookup-source lookup-notice">
            {info === 'loading' ? 'Loading data source information…'
                : info instanceof LookupError ? <LookupFailure error={info} retry={() => setInfoRetry(n => n + 1)} />
                    : `${info.label}${!props.author || isEditing ? ` · Search needs at least ${info.minQueryLength} letters or numbers.` : ''}`}
        </div>
    </div>;
}
