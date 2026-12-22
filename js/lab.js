const feed = document.querySelector('.feed');
if (feed) {
  const button = feed.querySelector('button');
  const input = feed.querySelector('input');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      button.textContent = '已复制';
    } catch {
      input.select();
      button.textContent = '已选中，请手动复制';
    }
  });
}

const catalog = document.querySelector('.catalog');
if (catalog) {
  catalog.querySelector('.catalog-tools').hidden = false;
  const entries = [...catalog.querySelectorAll('[data-key]')];
  const search = catalog.querySelector('input');
  const topic = catalog.querySelector('select');
  function filter() {
    const tokens = search.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    for (const item of entries) {
      const haystack = (item.textContent + ' ' + item.dataset.key).toLowerCase();
      const tracks = item.dataset.tracks || 'other';
      item.hidden = (topic.value && !tracks.split(' ').includes(topic.value)) ||
        !tokens.every(token => haystack.includes(token));
      if (!item.hidden) count++;
    }
    catalog.querySelector('[role=status]').textContent = count ? `共 ${count} 篇` : '没有匹配的文章，请更换关键词或专题。';
  }
  search.addEventListener('input', filter);
  topic.addEventListener('change', filter);
  window.addEventListener('pageshow', filter);
  filter();
}

const outline = document.querySelector('.outline');
if (outline) {
  const wide = matchMedia('(min-width: 1120px)');
  const links = [...outline.querySelectorAll('.toc-link')];
  const targets = links.map(a => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  let current;
  function highlight() {
    if (!outline.open) return;
    let active;
    targets.forEach((heading, i) => {
      if (heading && heading.getBoundingClientRect().top <= 100) active = links[i];
    });
    if (current === active) return;
    current?.removeAttribute('aria-current');
    current = active;
    current?.setAttribute('aria-current', 'location');
    if (wide.matches && current) {
      const {top, bottom} = current.getBoundingClientRect();
      const box = outline.getBoundingClientRect();
      if (top < box.top || bottom > box.bottom) outline.scrollTop += top - box.top - 56;
    }
  }
  outline.open = wide.matches;
  wide.addEventListener('change', () => { outline.open = wide.matches; });
  outline.addEventListener('toggle', highlight);
  outline.addEventListener('click', e => {
    if (!wide.matches && e.target.closest('a')) outline.open = false;
  });
  window.addEventListener('scroll', highlight, {passive:true});
  window.addEventListener('load', highlight);
}

for (const table of document.querySelectorAll('.post-content table, .page-body table')) {
  const frame = document.createElement('div');
  frame.className = 'table-scroll';
  table.before(frame);
  frame.append(table);
}

const blocks = document.querySelectorAll('.post-content pre > code');
const codeSize = blocks.length && new ResizeObserver(entries => {
  for (const {target: pre} of entries) {
    const toggle = pre.previousElementSibling.querySelector('.wrap-code');
    toggle.hidden = !pre.classList.contains('wrapped') && pre.scrollWidth <= pre.clientWidth;
  }
});
for (const block of blocks) {
  const pre = block.parentElement;
  const button = document.createElement('button');
  button.className = 'copy-code';
  button.textContent = '复制';
  const toggle = document.createElement('button');
  toggle.className = 'wrap-code';
  toggle.textContent = '自动换行';
  toggle.hidden = true;
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('click', () => {
    const wrapped = pre.classList.toggle('wrapped');
    toggle.setAttribute('aria-pressed', wrapped);
  });
  const wrap = document.createElement('div');
  wrap.className = 'code-wrap';
  const bar = document.createElement('div');
  bar.className = 'code-bar';
  const lang = [...block.classList].find(name => name !== 'hljs');
  bar.textContent = lang && !['plaintext', 'text'].includes(lang) ? lang : '文本';
  bar.append(toggle, button);
  pre.before(wrap);
  wrap.append(bar, pre);
  codeSize.observe(pre);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(block.textContent);
      button.textContent='已复制';
    } catch {
      window.getSelection().selectAllChildren(block);
      button.textContent='已选中';
    }
    setTimeout(()=>{button.textContent='复制';},1700);
  });
}
