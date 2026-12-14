# Snapshots

Sources that are web pages rather than downloadable files are kept here as fixed snapshots, so their
checksums can be pinned in `../sources.json` like every other source.

## cross-references.zip

The [OpenBible.info cross references](https://a.openbible.info/data/cross-references.zip)
are shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The original archive dated 2026-12-14 is preserved here because its voting data changes.
The build ranks positive votes, removes five links outside KJV numbering and keeps up to
12 per verse. This dataset supplies Related only. It does not change Scripture.

When refreshing, compare the rows with this snapshot, review all unmatched references,
update the expected counts and pin the reviewed SHA-256 in sources.json. Run `pnpm data`
and `pnpm data:verify` before committing the new snapshot.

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

## map-outline.json

The coastlines, lakes and rivers of the Bible lands the places map is drawn on, cut from Natural Earth's
1:10m data (public domain, https://www.naturalearthdata.com/about/terms-of-use/) at a pinned commit of
github.com/nvkelso/natural-earth-vector, and simplified twice: once for the whole region and once in finer
detail for the land of Israel.

To refresh it: `pnpm tsx packages/bible-data/snapshot-map.ts`, look at the map, then write the new
checksum into `sources.json`.
