/* SPDX-FileCopyrightText: 2026 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import React, { useEffect, useState } from 'react';
import { LookupError } from '../model/TinyDblp';

export const LookupFailure = (props: { error: LookupError, retry: () => void }) => {
    const [, tick] = useState(0);
    useEffect(() => {
        const remaining = props.error.retryAt - Date.now();
        if (remaining <= 0) { return; }
        const timer = window.setTimeout(() => tick(n => n + 1), remaining + 1);
        return () => window.clearTimeout(timer);
    }, [props.error]);
    const waiting = Date.now() < props.error.retryAt;
    return <span role="alert">
        {props.error.message}{' '}
        <button type="button" disabled={waiting} onClick={props.retry}>{waiting ? 'Please wait…' : 'Retry'}</button>
    </span>;
};
