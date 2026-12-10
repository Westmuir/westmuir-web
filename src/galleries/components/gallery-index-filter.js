const root = document.querySelector('.galleries-index');
if (root) {
  const filter = root.querySelector('.galleries-filter');
  const input = root.querySelector('.galleries-filter-input');
  const count = root.querySelector('.galleries-filter-count');
  const items = [...root.querySelectorAll('.gallery-card-item')];
  const empty = root.querySelector('.galleries-empty');

  // Reveal the filter UI only now that we know JS is running
  filter.hidden = false;

  const update = () => {
    const tokens = input.value.toLowerCase().split(/\s+/).filter(Boolean);

    let visible = 0;
    for (const item of items) {
      const haystack = item.dataset.search || '';
      const match = tokens.every(t => haystack.includes(t));
      item.hidden = !match;
      if (match) visible++;
    }

    count.textContent = tokens.length ? `${visible} of ${items.length} galleries` : '';
    empty.hidden = visible !== 0;
  };

  input.addEventListener('input', update);
  update();
}
