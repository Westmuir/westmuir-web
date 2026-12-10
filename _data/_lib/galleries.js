import fg from 'fast-glob';
import fs from 'fs';
import path from 'path';

export const GALLERY_ROOT = 'src/images/galleries';

export function scanGalleries() {
  const images = fg.sync([`${GALLERY_ROOT}/**/*.{jpg,jpeg,png,webp,avif}`, '!_site'], { onlyFiles: true });

  const byFolder = {};
  for (const filePath of images) {
    const dirPath = path.dirname(filePath);
    const folderName = path.basename(dirPath);
    const fileName = path.basename(filePath, path.extname(filePath));
    if (fileName === 'captions' || fileName === 'meta') continue;

    (byFolder[folderName] ??= []).push({ filePath, fileName, dirPath });
  }
  return byFolder;
}

export function readJson(p, fallback = {}) {
  if (!fs.existsSync(p)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    console.error(`Parse error: ${p}`, e);
    return fallback;
  }
}

export function readCaptions(dirPath) {
  return readJson(path.join(dirPath, 'captions.json'));
}

export function readMeta(dirPath) {
  return readJson(path.join(dirPath, 'meta.json'));
}

export function prettySlug(slug) {
  return slug.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
