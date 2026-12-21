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
