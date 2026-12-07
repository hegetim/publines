<!--- SPDX-FileCopyrightText: 2024 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
      SPDX-License-Identifier: CC-BY-SA-4.0
--->
Publines
========

Visualize joint publications with your coauthors.  Storyline visualizations show
interactions between a given set of characters over time.  Each character is
represented by an *x*-monotone curve.  A meeting among characters requires the
corresponding curves to form a continuous block.  Therefore, character curves may
have to cross each other.

Publines uses data from [dblp.org](https://dblp.org/) to build storylines where
the characters are authors and the meetings are joint publications.  We are
especially interested in visualizing a group of colleagues centered around an
author, the protagonist, who participates in all selected publications.

Play with our [demo instance](https://publines.github.io).


Host Your Own Instance
----------------------

Publines is a React webapp written in TypeScript and provides a webpack build
script. Building it requires Node.js and npm; serving publication data also
requires access to a compatible backend, as described below.

Download the repository and run

```
npm install
```

in order to download the required dependencies.

Then run
```
npm run build
```

to create a production build.

The resulting artifacts can be found in the `./build` directory for production
hosting. For local development, start tiny-dblp on `127.0.0.1:8080` (see
[Publication Data Backend](#publication-data-backend)), then run the development
server from the repository root:

```
TINY_DBLP_API_BASE=/tiny-dblp/api/v1/ npm start
```

Open `http://localhost:5173` in your browser.


Publication Data Backend
------------------------

The default provider is a DBLP snapshot served by
[tiny-dblp](https://github.com/hegetim/tiny-dblp). Production builds
use `https://hegetim.uber.space/tiny-dblp/api/v1/`. Override this at build time
with `TINY_DBLP_API_BASE` (an absolute URL or origin-relative path), for example:

```
TINY_DBLP_API_BASE=/tiny-dblp/api/v1/ npm run build
```

The build adds the configured backend origin to the Content Security Policy.
For cross-origin deployments the reverse proxy must allow the frontend origin
with CORS and expose `Retry-After`; TLS and compression also belong to the proxy.

The development command above uses an origin-relative API base. Webpack listens
on `0.0.0.0:5173` and proxies `/tiny-dblp/api/` to the backend on `127.0.0.1:8080`,
removing the `/tiny-dblp` prefix. Production hosting must provide its own reverse
proxy when using an origin-relative API base; the development proxy is not part
of the production build.

Settings still offers **dblp.org (legacy API)**, using the retained JSON/XML
adapter. It may fail while DBLP's anti-bot protection affects browser requests;
there is no automatic fallback to it. Existing shared links retain their encoding:
the original DBLP provider now selects the snapshot, and playground stays unchanged.
The legacy provider was appended without shifting existing enum positions.

Search waits for the backend's advertised settings, debounces requests, and shows
alias/affiliation and partial/truncated-result hints. Failed requests can be
retried manually, honoring `Retry-After`. Bibliographies are complete or an error;
there is no partial-data fallback or persistent browser bibliography cache.

Configure the Imprint
---------------------

The publines website shows a small imprint banner at the bottom of the page.
You can customize this by providing an `imprint.csv` file at the top level
of your publines distribution.  Every entry in the imprint banner is a triple
of an optional logo url, some text, and an optional link target:

```
./path/to/my/logo.svg,Example Organization,https://example.org
,additional notes (not a link),
```


Publication
-----------

Most of the algorithms are described in

Tim Hegemann, Alexander Wolff. [Storylines with a Protagonist.](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.GD.2024.26)
GD2024, vol. 320 of LIPIcs, pp. 26:1–26:22.


Contributors
------------

This library has been developed by the [algorithms and complexity group](https://www.informatik.uni-wuerzburg.de/algo/team/),
University of Würzburg, Germany.

For contact, you can write an email to ``hegemann *at* informatik *dot* uni-wuerzburg *dot* de``.


