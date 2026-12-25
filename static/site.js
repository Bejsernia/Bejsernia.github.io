const en = document.documentElement.lang === 'en';
const t = (zh, english) => en ? english : zh;

const tabs = [...document.querySelectorAll('[data-swipe] a')];
if (tabs.length) {
  const current = tabs.findIndex(link => link.hasAttribute('aria-current'));
  let start;
  const passive = {passive: true};
  document.addEventListener('touchstart', event => {
    start = null;
    if (event.touches.length !== 1 || event.target.closest('dialog, input, textarea, button, select, pre, .table-wrap')) return;
    const {clientX: x, clientY: y} = event.touches[0];
    // Leave the screen edges to the browser's history gestures.
    if (x < 24 || x > innerWidth - 24 || window.visualViewport?.scale > 1) return;
    start = {x, y, time: event.timeStamp};
  }, passive);
  document.addEventListener('touchmove', event => {
    if (start && (event.touches.length !== 1 || Math.abs(event.touches[0].clientY - start.y) > 42)) start = null;
  }, passive);
  document.addEventListener('touchcancel', () => { start = null; }, passive);
  document.addEventListener('touchend', event => {
    if (!start || event.touches.length || event.timeStamp - start.time > 650 || !getSelection().isCollapsed) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) < Math.max(64, innerWidth * .16) || Math.abs(dx) < Math.abs(dy) * 2) return;
    const next = tabs[current + (dx < 0 ? 1 : -1)];
    if (next) location.assign(next.href);
  }, passive);
}

const dialog = document.querySelector('#search-panel');
const query = dialog.querySelector('input');
const results = dialog.querySelector('.results');
const status = dialog.querySelector('[role=status]');
const retry = dialog.querySelector('.retry');
const topLink = document.querySelector('.back-top');
const observer = new IntersectionObserver(([entry]) => {
  topLink.hidden = entry.isIntersecting;
});
observer.observe(document.querySelector('#top'));
topLink.onclick = () => document.querySelector('.brand').focus({preventScroll: true});
let posts;
let loading = false;
function search() {
  if (!posts) return;
  const keywords = query.value.toLowerCase().trim().split(/\s+/);
  const found = posts.filter(post => keywords.every(word => post.search.includes(word)));
  status.textContent = found.length ? t(`共 ${found.length} 条结果`, `${found.length} results`) : t('没有找到博客，请试试其他关键词。', 'No matches. Try a different search.');
  results.replaceChildren(...found.map(post => {
    const link = document.createElement('a');
    link.href = (en ? '/en' : '') + post.url;
    link.textContent = t(post.title, post.title_en);
    const date = document.createElement('time');
    date.textContent = post.day;
    link.append(date);
    return link;
  }));
}
async function loadPosts() {
  if (posts || loading) return;
  loading = true;
  retry.hidden = true;
  results.setAttribute('aria-busy', 'true');
  status.textContent = t('正在加载博客…', 'Loading…');
  try {
    const responses = await Promise.all(['/search.json', '/research.json'].map(url => fetch(url)));
    if (responses.some(response => !response.ok)) throw new Error();
    const [blog, papers] = await Promise.all(responses.map(response => response.json()));
    posts = [...papers.map(paper => ({...paper, day: paper.journal + ' · ' + paper.year,
      text: [paper.summary, paper.summary_en, paper.doi, paper.pmid, paper.authors].join(' ')})), ...blog];
    for (const post of posts) {
      post.search = [post.title, post.title_en, post.tags, post.categories, post.text].join(' ').toLowerCase();
    }
    search();
  } catch {
    status.textContent = t('博客加载失败，请检查网络连接。', 'Could not load results. Check your connection.');
    retry.hidden = false;
  } finally {
    loading = false;
    results.removeAttribute('aria-busy');
  }
}
retry.onclick = loadPosts;
document.querySelector('#search').onclick = () => {
  dialog.showModal();
  query.focus();
  loadPosts();
};
dialog.querySelector('button').onclick = () => dialog.close();
dialog.addEventListener('keydown', event => {
  if (event.key === 'Escape') dialog.close();
});
query.oninput = search;
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

for (const block of document.querySelectorAll('.prose pre, .table-wrap')) {
  if (block.scrollWidth > block.clientWidth) {
    block.tabIndex = 0;
    block.setAttribute('role', 'region');
    block.setAttribute('aria-label', block.matches('pre') ? t('代码块','Code') : t('表格','Table'));
  }
  if (!navigator.clipboard || !block.matches('pre')) continue;
  const copy = document.querySelector('#copy-template').content.firstElementChild.cloneNode(true);
  const label = copy.querySelector('span');
  let timeout;
  copy.onclick = async () => {
    copy.disabled = true;
    clearTimeout(timeout);
    try {
      await navigator.clipboard.writeText(block.textContent);
      label.textContent = t('已复制','Copied');
    } catch { label.textContent = t('复制失败，请手动选择','Select the text to copy it'); }
    copy.disabled = false;
    timeout = setTimeout(() => { label.textContent = t('复制代码','Copy code'); }, 1800);
  };
  block.before(copy);
}

const share = document.querySelector('#share');
const compare = document.querySelector('#compare');
if (compare) {
  compare.hidden = false;
  compare.onclick = () => {
    const show = compare.getAttribute('aria-pressed') !== 'true';
    compare.setAttribute('aria-pressed', String(show));
    compare.textContent = show ? t('隐藏 EGNv2','Hide EGNv2') : t('对比 EGNv2','Compare with EGNv2');
    document.querySelectorAll('.baseline').forEach(row => row.hidden = !show);
  };
}
if (share && (navigator.share || navigator.clipboard)) {
  share.hidden = false;
  share.textContent = navigator.share ? t('分享博客','Share') : t('复制博客链接','Copy link');
  const label = share.textContent;
  share.onclick = async () => {
    share.disabled = true;
    try {
      if (navigator.share) {
        await navigator.share({title: document.title, url: location.href});
      } else {
        await navigator.clipboard.writeText(location.href);
        share.textContent = t('链接已复制','Link copied');
      }
    } catch (error) {
      if (error.name !== 'AbortError') share.textContent = t('请手动复制地址栏链接','Copy the URL from your browser');
    } finally {
      share.disabled = false;
      setTimeout(() => share.textContent = label, 2000);
    }
  };
}

const zoom = document.querySelector('#zoom');
if (zoom) {
  const large = zoom.querySelector('img');
  zoom.querySelector('button').onclick = () => zoom.close();
  zoom.onclick = event => { if (event.target === zoom) zoom.close(); };
  for (const image of document.querySelectorAll('.prose img')) {
    if (image.closest('a')) continue;
    const button = document.createElement('button');
    button.className = 'zoom-trigger';
    button.setAttribute('aria-label', t('放大图片 ','Zoom image ') + image.alt);
    image.replaceWith(button);
    button.append(image);
    button.onclick = () => {
      large.src = image.src;
      large.alt = image.alt;
      zoom.showModal();
    };
  }
}

const shareForm = document.querySelector('.share-form');
if (shareForm) {
  const params = new URLSearchParams(location.hash.slice(1));
  const {text, domain} = shareForm.elements;
  text.value = [params.get('title'), params.get('url') || location.origin].filter(Boolean).join('\n');
  shareForm.onsubmit = event => {
    event.preventDefault();
    const target = new URL('https://' + domain.value + '/share');
    target.searchParams.set('text', text.value);
    location.assign(target);
  };
}
