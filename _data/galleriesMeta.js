import { prettySlug, readCaptions, readMeta, scanGalleries } from './_lib/galleries.js';

const byFolder = scanGalleries();
const meta = {};

for (const [slug, items] of Object.entries(byFolder)) {
  const dirPath = items[0].dirPath;
  const captions = readCaptions(dirPath);
  const m = readMeta(dirPath);

  // Resolve cover image: meta.cover (stem) → first file by name
  const coverStem = m.cover;
  const coverItem =
    (coverStem && items.find(i => i.fileName === coverStem)) ||
    [...items].sort((a, b) => a.fileName.localeCompare(b.fileName))[0];

  const coverEntry = coverItem ? captions[coverItem.fileName] : null;
  const coverTitle =
    (typeof coverEntry === 'string' ? coverEntry : coverEntry?.title) || coverItem?.fileName.replace(/[-_]/g, ' ');

  meta[slug] = {
    slug,
    title: m.title ?? prettySlug(slug),
    description: m.description ?? '',
    defaultLayout: m.defaultLayout ?? 'grid',
    featured: m.featured === true,
    coverSrc: coverItem ? '/' + coverItem.filePath.replace(/^src\//, '') : null,
    coverAlt: coverTitle ?? m.title ?? prettySlug(slug),
    count: items.length,
  };
}

export default Object.values(meta).sort((a, b) => {
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  return a.title.localeCompare(b.title);
});
