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
  catalog.querySelector('label').hidden = false;
  const entries = [...catalog.querySelectorAll('[data-key]')];
  const search = catalog.querySelector('input');
  function filter() {
    const tokens = search.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    for (const item of entries) {
      const haystack = (item.textContent + ' ' + item.dataset.key).toLowerCase();
      item.hidden = !tokens.every(token => haystack.includes(token));
      if (!item.hidden) count++;
    }
    catalog.querySelector('[role=status]').textContent = count ? `共 ${count} 篇` : '没有匹配的文章，试试其他关键词。';
  }
  search.addEventListener('input', filter);
  filter();
}

for (const block of document.querySelectorAll('.post-content pre > code')) {
  const button = document.createElement('button');
  button.className = 'copy-code';
  button.textContent = '复制';
  const wrap = document.createElement('div');
  wrap.className = 'code-wrap';
  const pre = block.parentElement;
  pre.before(wrap);
  wrap.append(pre, button);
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
