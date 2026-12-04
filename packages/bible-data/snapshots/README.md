# Snapshots

Sources that are web pages rather than downloadable files are kept here as fixed snapshots, so their
checksums can be pinned in `../sources.json` like every other source.

## genekim-commentary.json.gz

Dr. Gene Kim's verse-by-verse commentary: the 185 posts in the "commentary" series on
[realbiblebelievers.com](https://realbiblebelievers.com/), with each post's title, link, date, writer,
categories, HTML and the title and channel of its YouTube video.

**Licence: Creative Commons Attribution-ShareAlike**, per Real Bible Believers'
[copyright statement](https://realbiblebelievers.com/copyright-statements) ("unless otherwise stated, all
articles, videos, and related multimedia content ... are licensed under the Creative Commons
Attribution-ShareAlike License"). This file and the notes built from it are shared under the same licence,
not under Study Buddy's own licence. Credit: Dr. Gene Kim, Real Bible Believers (Bible Baptist Church,
San Jose).

To refresh it: `pnpm tsx packages/bible-data/snapshot-genekim.ts`, then `pnpm data:notes && pnpm data:verify`,
read the changes, and only then write the new checksum into `sources.json`.
