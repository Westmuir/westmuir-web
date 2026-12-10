import { readCaptions, scanGalleries } from './_lib/galleries.js';

const byFolder = scanGalleries();
const galleries = {};

for (const [folderName, items] of Object.entries(byFolder)) {
  const dirPath = items[0].dirPath;
  const customCaptions = readCaptions(dirPath);
  const jsonOrderMap = Object.keys(customCaptions);

  let hasFeature = false;
  let mediumCount = 0;

  const processedItems = items.map((item, fileIndex) => {
    let titleText = item.fileName.replace(/[-_]/g, ' ');
    let descText = '';
    let customSize = '';
    let shouldHoist = true;

    const entry = customCaptions[item.fileName];
    if (typeof entry === 'string') {
      titleText = entry;
    } else if (entry && typeof entry === 'object') {
      titleText = entry.title || entry.text || titleText;
      descText = entry.desc || entry.description || '';
      if (entry.hoist === false) shouldHoist = false;
      if (entry.size === 'feature' || entry.bentoSize === 'feature') {
        customSize = 'feature';
        hasFeature = true;
      } else if (entry.size === 'medium' || entry.bentoSize === 'medium') {
        customSize = 'medium';
        mediumCount++;
      } else if (entry.size === 'standard') {
        customSize = 'standard';
      }
    }

    return {
      src: '/' + item.filePath.replace(/^src\//, ''),
      alt: titleText,
      title: titleText,
      desc: descText,
      bentoSize: customSize,
      hadCustomSize: customSize !== '',
      shouldHoist,
      jsonSequenceIndex: jsonOrderMap.indexOf(item.fileName),
      fileIndex,
    };
  });

  // Size backfill
  for (const item of processedItems) {
    if (item.hadCustomSize) {
      if (item.bentoSize === 'standard') item.bentoSize = '';
      continue;
    }
    if (!hasFeature) {
      item.bentoSize = 'feature';
      hasFeature = true;
    } else if (mediumCount < 2) {
      item.bentoSize = 'medium';
      mediumCount++;
    } else item.bentoSize = '';
  }

  // Sorting
  processedItems.sort((a, b) => {
    const aIn = a.jsonSequenceIndex !== -1;
    const bIn = b.jsonSequenceIndex !== -1;
    if (aIn && bIn) return a.jsonSequenceIndex - b.jsonSequenceIndex;
    if (aIn) return -1;
    if (bIn) return 1;
    if (a.shouldHoist !== b.shouldHoist) return a.shouldHoist ? -1 : 1;
    if (a.shouldHoist && b.shouldHoist) {
      const w = { feature: 3, medium: 2, '': 0 };
      const d = (w[b.bentoSize] || 0) - (w[a.bentoSize] || 0);
      if (d) return d;
    }
    return a.fileIndex - b.fileIndex;
  });

  galleries[folderName] = processedItems;
}

export default galleries;
