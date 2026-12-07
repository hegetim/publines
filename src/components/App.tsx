/* SPDX-FileCopyrightText: 2024 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import React, { useCallback, useEffect, useState } from 'react';
import './App.css';
import _ from 'lodash';
import * as Lookup from '../model/AuthorLookup';
import { LookupError, lookupError } from '../model/TinyDblp';
import { LookupFailure } from './LookupFailure';
import { Author, Publication, YearFilter, loadAuthor, mkFilter, saveAuthor } from '../model/Metadata';
import { MainAuthor } from './MainAuthor';
import { StorylineComponent } from './StorylineComponent';
import * as Conf from '../model/UserConfig';
import { Settings } from './Settings';
import { mkStoryline } from '../model/Storyline';
import { Playground, PlaygroundData, fakeMainAuthor, fakePublications, fromStoryline } from './Playground';
import { Bibliography } from './Bibliography';
import { Loading } from './Loading';
import { Imprint } from './Imprint';

const App = () => {
    const [config, setConfig] = useState(Conf.configDefaults);
    const [mainAuthor, setMainAuthor] = useState<Author | undefined>();
    const [publications, setPublications] = useState<FetchedPublications>();
    const [playgroundData, setPlaygroundData] = useState<PlaygroundData>({ meetings: [] });

    const [loadAttempt, setLoadAttempt] = useState(0);
    const [notice, setNotice] = useState('');

    const handleAuthorChanged = useCallback((author: Author) => {
        setPublications('loading');
        setMainAuthor(author);
        setLoadAttempt(n => n + 1);
        saveToUrl(author, undefined);
    }, []);

    useEffect(() => {
        if (!mainAuthor) { setPublications(undefined); setNotice(''); return; }
        if (config.data.source === 'playground') { return; }
        const controller = new AbortController();
        setPublications('loading');
        setNotice('');
        Lookup.loadPublications(config.data.source, mainAuthor, controller.signal).then(result => {
            if (controller.signal.aborted) { return; }
            setMainAuthor(result.author);
            setNotice(result.notice);
            setPublications(_.sortBy(result.publications, p => p.year));
        }).catch(error => {
            if (!controller.signal.aborted) { setPublications(lookupError(error)); }
        });
        return () => controller.abort();
    }, [mainAuthor?.id, config.data.source, loadAttempt]);

    const handlePlaygroundRevert = useCallback(() => {
        if (Array.isArray(publications) && mainAuthor) {
            const { story } = handlePublications(publications, mainAuthor, config);
            return fromStoryline(story);
        } else {
            return { meetings: [] };
        }
    }, [publications, mainAuthor, config]);

    const updateConfig = useCallback((f: (c: Conf.UserConfig) => Conf.UserConfig) => {
        setConfig((c: Conf.UserConfig) => {
            const newConfig = f(c);
            saveToUrl(undefined, newConfig);
            return newConfig;
        });
    }, [setConfig]);

    const applyFromUrl = useCallback(() => {
        restoreFromUrl().then(res => {
            setMainAuthor(current => current?.id === res.mainAuthor?.id ? current : res.mainAuthor);
            setConfig(res.settings ?? Conf.configDefaults);
        })
    }, []);

    useEffect(() => {
        applyFromUrl();
        const listener = applyFromUrl;
        window.addEventListener('popstate', listener);
        return () => window.removeEventListener('popstate', listener);
    }, []);

    return <div className="App">
        <h1>Publines</h1>
        <p className='intro-par'>Visualize joint publications with your coauthors over time.</p>
        {config.data.source !== 'playground'
            ? <MainAuthor key={config.data.source} author={mainAuthor} setAuthor={handleAuthorChanged} source={config.data.source} />
            : <Playground data={playgroundData} setData={setPlaygroundData} rebuildData={handlePlaygroundRevert} />}
        <Settings config={config} updateConfig={updateConfig} />
        {config.data.source !== 'playground'
            ? <React.Fragment>
                {notice && Array.isArray(publications) && <p className="lookup-notice">{notice}</p>}
                <PublicationsComponent publications={publications} mainAuthor={mainAuthor} config={config}
                    setMainAuthor={handleAuthorChanged} retry={() => setLoadAttempt(n => n + 1)} />
            </React.Fragment>
            : <PublicationsComponent publications={fakePublications(playgroundData)} mainAuthor={fakeMainAuthor}
                config={config} setMainAuthor={handleAuthorChanged} retry={() => {}} />}
        <Imprint />
    </div>;
}

type FetchedPublications = Publication[] | LookupError | 'loading' | undefined;

const PublicationsComponent = (props: {
    publications: FetchedPublications,
    mainAuthor: Author | undefined,
    setMainAuthor: (a: Author) => void,
    config: Conf.UserConfig,
    retry: () => void,
}) => {
    if (!props.publications || !props.mainAuthor) {
        return [];
    } else if (props.publications instanceof LookupError) {
        return <div className='story-main-error'><LookupFailure error={props.publications} retry={props.retry} /></div>;
    } else if (props.publications === 'loading') {
        return <Loading className={['story-main-loading']} />;
    } else if (props.publications.length === 0) {
        return <span className='story-main-empty'>{`${props.mainAuthor.name} has no publications`}</span>;
    } else {
        const res = handlePublications(props.publications, props.mainAuthor, props.config);
        // console.log('rendered publication component (this builds a storyline)')
        return <React.Fragment>
            <StorylineComponent config={props.config} protagonist={props.mainAuthor} publications={res.filtered}
                story={res.story} authors={res.authors} />
            <Bibliography enumStyle={props.config.style.enumerationStyle} publications={res.filtered}
                setMainAuthor={props.setMainAuthor} />
        </React.Fragment>
    }
}

const handlePublications = (publications: Publication[], mainAuthor: Author, config: Conf.UserConfig) => {
    const filtered = mkFilter(config.data.excludeInformal, mkYearFilter(config.data.excludeOld))(publications);
    const [story, authors] = mkStoryline(filtered, mainAuthor, config.data.coauthorCap);
    return { filtered, story, authors };
}

const mkYearFilter = (excludeOld: Conf.DataConfig['excludeOld']): YearFilter => {
    if (excludeOld === false) { return false; }
    const currentYear = new Date().getFullYear();
    return { fromIncl: currentYear - excludeOld, toIncl: currentYear };
}

const saveToUrl = async (mainAuthor: Author | undefined, settings: Conf.UserConfig | undefined) => {
    if (!mainAuthor && !settings) { return; }
    const settingsString = settings ? await Conf.store(settings) : undefined;
    const url = new URL(window.location.href);
    var dirty = false;
    if (mainAuthor) {
        const authorString = saveAuthor(mainAuthor);
        if (url.searchParams.get('p') !== authorString) {
            url.searchParams.set('p', authorString);
            // console.log("updated protagonist url");
            dirty = true;
        }
    }
    if (settingsString !== undefined) {
        if (url.searchParams.get('s') !== settingsString) {
            url.searchParams.set('s', settingsString);
            // console.log("updated settings url");
            dirty = true;
        }
    }
    if (dirty) window.history.pushState({}, "", url);
}

const restoreFromUrl = async () => {
    const params = new URLSearchParams(window.location.search);
    const res: { mainAuthor?: Author | undefined, settings?: Conf.UserConfig | undefined } = {};
    if (params.has('p')) { res.mainAuthor = loadAuthor(params.get('p') ?? 'undefined') }
    if (params.has('s')) { res.settings = await Conf.loadWithDefaults(params.get('s') ?? undefined) }
    return res;
}

export default App;
