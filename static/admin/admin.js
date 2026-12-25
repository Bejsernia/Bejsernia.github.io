const repo = '/repos/Bejsernia/Bejsernia.github.io';
const branch = 'main';
const $ = selector => document.querySelector(selector);
const form = $('#editor');
const fields = form.elements;
const drafts = 'blog-draft:';
const notice = $('#notice');
let token, head, tree, editing, profile;
let images = [];
let posts = [];
let busy = false;
try { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light'; } catch {}

async function request(path, data, method = 'POST') {
  const response = await fetch('https://api.github.com' + path, {
    method: data ? method : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: data && JSON.stringify(data),
    cache: 'no-store',
    redirect: 'error'
  });
  if (!response.ok) {
    const messages = {
      401: '令牌无效或已过期，请重新登录。',
      403: '请检查仓库权限或 GitHub 请求限额。',
      404: '无法访问仓库或文件，请检查授权。',
      409: '仓库有新提交，请先保存草稿并重新登录。',
      422: '提交失败，请检查分支保护和文件路径。'
    };
    throw new Error(messages[response.status] || 'GitHub 请求失败 (' + response.status + ')');
  }
  return path === '/markdown' ? response.text() : response.json();
}

async function run(action) {
  if (busy) return;
  busy = true;
  const buttons = document.querySelectorAll('button:not(:disabled)');
  buttons.forEach(button => button.disabled = true);
  document.querySelector('main').setAttribute('aria-busy', 'true');
  notice.classList.remove('error');
  notice.textContent = '处理中…';
  try {
    await action();
  } catch (error) {
    notice.classList.add('error');
    notice.textContent = error instanceof TypeError ? '连接失败，请检查网络后重试。' : error.message;
  } finally {
    busy = false;
    buttons.forEach(button => button.disabled = false);
    document.querySelector('main').removeAttribute('aria-busy');
  }
}

function show(id) {
  for (const section of ['login', 'library', 'editor']) {
    $('#' + section).hidden = section !== id;
  }
  $('#logout').hidden = id === 'login';
  notice.classList.remove('error');
  notice.textContent = '';
  window.scrollTo(0, 0);
}

async function snapshot() {
  head = (await request(repo + '/git/ref/heads/' + branch)).object.sha;
  const commit = await request(repo + '/git/commits/' + head);
  tree = commit.tree.sha;
}

async function read(path) {
  const file = await request(repo + '/contents/' + path + '?ref=' + head);
  const bytes = Uint8Array.from(atob(file.content), char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function list() {
  const term = $('#filter').value.toLowerCase();
  const items = $('#items');
  items.replaceChildren();
  const entries = posts.map(post => ({...post, slug: post.url.split('/')[2]}));
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(drafts)) continue;
    const draft = JSON.parse(localStorage.getItem(key));
    if (!entries.some(post => post.slug === draft.slug)) entries.unshift(draft);
  }
  for (const post of entries) {
    const draft = localStorage.getItem(drafts + post.slug);
    const title = draft ? JSON.parse(draft).title : post.title;
    if (![title, post.tags, post.categories].join(' ').toLowerCase().includes(term)) continue;
    const item = document.createElement('button');
    item.textContent = title || '未命名文章';
    const meta = document.createElement('small');
    meta.textContent = (draft ? '本机草稿 · ' : '') + (post.day || post.date) + ' · ' + post.slug;
    item.append(meta);
    item.onclick = () => run(() => openPost(post.slug));
    items.append(item);
  }
  if (!items.children.length) items.textContent = term ? '没有匹配的文章，请试试其他关键词。' : '暂无文章，点击“写文章”开始创作。';
}

$('#signin').onsubmit = event => {
  event.preventDefault();
  run(async () => {
    token = event.target.elements.token.value.trim();
    event.target.reset();
    const repository = await request(repo);
    if (!repository.permissions?.push) throw new Error('这个账号没有写入权限。');
    await snapshot();
    const files = await request(repo + '/contents/content?ref=' + head);
    const response = await fetch('/search.json', {cache: 'no-store'});
    const catalog = response.ok ? await response.json() : [];
    posts = files.filter(file => file.name.endsWith('.md'))
      .map(file => {
        const slug = file.name.slice(0, -3);
        const url = '/posts/' + slug + '/';
        return catalog.find(post => post.url === url) || {url, title: slug, day: '待部署'};
      })
      .sort((a, b) => b.day.localeCompare(a.day));
    show('library');
    list();
  });
};
$('#logout').onclick = () => location.reload();
$('#filter').oninput = list;

function openEditor(isProfile) {
  delete form.dataset.dirty;
  form.reset();
  $('#postFields').hidden = isProfile;
  $('#profileFields').hidden = !isProfile;
  $('#save').hidden = isProfile;
  for (const input of form.querySelectorAll('input,textarea')) {
    input.disabled = input.closest('#postFields, #profileFields').hidden;
  }
  $('iframe').hidden = true;
  show('editor');
}

async function openPost(slug) {
  const draft = slug && JSON.parse(localStorage.getItem(drafts + slug));
  const existing = posts.some(post => post.url === '/posts/' + slug + '/');
  let body = '';
  editing = {};
  if (existing) {
    const source = await read('content/' + slug + '.md');
    const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) throw new Error('文章格式无效，请在 GitHub 检查元数据。');
    editing = JSON.parse(match[1]);
    body = match[2].trimStart();
  }
  openEditor(false);
  images = draft?.images || [];
  fields.slug.value = slug || '';
  fields.slug.readOnly = Boolean(slug);
  fields.title.value = draft?.title ?? editing.title ?? '';
  fields.date.value = draft?.date || editing.date?.slice(0, 10) || new Date().toLocaleDateString('sv-SE');
  fields.body.value = draft?.body ?? body;
  for (const key of ['tags', 'categories']) {
    fields[key].value = draft?.[key] ?? editing[key]?.join('，') ?? '';
  }
  if (draft && draft.head !== head && existing) {
    notice.textContent = '草稿保存后仓库有更新，请核对原文再发布。';
  }
}

$('#new').onclick = () => openPost('');
function addLink(item = {}) {
  const row = $('#linkRow').content.firstElementChild.cloneNode(true);
  row.querySelector('[name=linkLabel]').value = item.label || '';
  row.querySelector('[name=linkUrl]').value = item.url || '';
  row.querySelector('button').onclick = () => {
    row.remove();
    form.dataset.dirty = 'true';
  };
  $('#profileLinks').append(row);
  return row;
}
$('#addLink').onclick = () => {
  addLink().querySelector('input').focus();
  form.dataset.dirty = 'true';
};
$('#profile').onclick = () => run(async () => {
  profile = JSON.parse(await read('profile.json'));
  openEditor(true);
  for (const name of ['author', 'bio', 'bio_en', 'github', 'email']) fields[name].value = profile[name];
  $('#profileLinks').replaceChildren();
  for (const link of profile.links) addLink(link);
});
$('#back').onclick = () => {
  if (form.matches('[data-dirty]') && !confirm('返回列表？未保存的更改将丢失。')) return;
  show('library');
  list();
};

form.oninput = () => form.dataset.dirty = 'true';
window.addEventListener('beforeunload', event => {
  if (!form.hidden && form.matches('[data-dirty]')) event.preventDefault();
});
function storeDraft() {
  if (!fields.slug.reportValidity()) return false;
  if (!editing.title && posts.some(post => post.url === '/posts/' + fields.slug.value + '/')) {
    notice.textContent = '请为草稿选择一个未使用的文章地址。';
    return false;
  }
  const data = Object.fromEntries(new FormData(form));
  try {
    localStorage.setItem(drafts + data.slug, JSON.stringify({...data, images, head}));
    delete form.dataset.dirty;
    notice.textContent = '已保存到本机浏览器。';
    return true;
  } catch {
    notice.textContent = '浏览器空间不足，请先备份正文或减少图片大小。';
    return false;
  }
}
$('#save').onclick = storeDraft;
$('#image').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!fields.slug.reportValidity()) return;
  if (file.size > 2 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    notice.textContent = '请选择不超过 2 MB 的 PNG、JPEG 或 WebP 图片。';
    return;
  }
  run(async () => {
    const fileName = crypto.randomUUID() + '.' + file.type.split('/')[1];
    const path = 'posts/' + fields.slug.value + '/' + fileName;
    const reader = new FileReader();
    const data = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    fields.slug.readOnly = true;
    form.dataset.dirty = 'true';
    images.push({path, data});
    fields.body.setRangeText('\n![](/' + path + ')\n', fields.body.selectionStart, fields.body.selectionEnd, 'end');
    notice.textContent = '图片已插入，提交发布时会一起上传。';
  });
};

$('#preview').onclick = () => run(async () => {
  let html = await request('/markdown', {text: fields.body.value, mode: 'gfm'});
  for (const img of images) html = html.replaceAll('/' + img.path, img.data);
  const frame = $('iframe');
  frame.srcdoc = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: \'self\'; style-src \'self\'"><link rel="stylesheet" href="/admin/preview.css">' + html;
  frame.hidden = false;
  notice.textContent = '这是 GitHub Markdown 预览，发布后的排版以博客为准。';
});

async function commit(files, message) {
  const entries = [];
  for (const file of files) {
    const payload = file.data
      ? {content: file.data.split(',')[1], encoding: 'base64'}
      : {content: file.content, encoding: 'utf-8'};
    const blob = await request(repo + '/git/blobs', payload);
    entries.push({path: file.path, mode: '100644', type: 'blob', sha: blob.sha});
  }
  const next = await request(repo + '/git/trees', {base_tree: tree, tree: entries});
  const result = await request(repo + '/git/commits', {message, tree: next.sha, parents: [head]});
  await request(repo + '/git/refs/heads/' + branch, {sha: result.sha, force: false}, 'PATCH');
  head = result.sha;
  tree = next.sha;
}

function terms(input) {
  return [...new Set(input.split(/[,，]/).map(s => s.trim()).filter(Boolean))];
}

form.onsubmit = event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (!confirm('提交到 GitHub 的 main 分支并触发公开发布？')) return;
  run(async () => {
    if (!$('#profileFields').hidden) {
      const {author, bio, bio_en, github, email} = data;
      const links = [...document.querySelectorAll('.link-row')].map(row => ({
        label: row.querySelector('[name=linkLabel]').value.trim(),
        url: row.querySelector('[name=linkUrl]').value.trim()
      }));
      if (links.some(link => !link.label || !link.url.startsWith('https://'))) {
        throw new Error('请填写链接名称和 HTTPS 地址。');
      }
      if (!github.startsWith('https://github.com/')) throw new Error('请填写 GitHub 主页地址。');
      await commit([
        {path: 'profile.json', content: JSON.stringify({...profile, author, bio, bio_en, github, email, links}, null, 2) + '\n'}
      ], '更新个人资料');
    } else {
      const {slug, title, date, tags, categories, body} = data;
      const url = '/posts/' + slug + '/';
      if (!editing.title && posts.some(post => post.url === url)) {
        throw new Error('该地址已存在，请更换文章地址。');
      }
      const metadata = {...editing, title: title.trim(), draft: false,
        date: editing.date?.startsWith(date) ? editing.date : date + 'T00:00:00+08:00',
        tags: terms(tags), categories: terms(categories)};
      if (!metadata.title || !body.trim()) throw new Error('标题和正文不能为空。');
      if ([...metadata.tags, ...metadata.categories].some(term => !/[\p{L}\p{N}_]/u.test(term))) {
        throw new Error('分类和标签需要包含文字或数字。');
      }
      if (editing.title) metadata.lastmod = new Date().toISOString();
      const content = '---\n' + JSON.stringify(metadata, null, 2) + '\n---\n\n' + body.trim() + '\n';
      const files = [{path: 'content/' + slug + '.md', content}];
      for (const img of images) {
        if (body.includes('/' + img.path)) files.push({...img, path: 'static/' + img.path});
      }
      await commit(files, '发布文章：' + title);
      localStorage.removeItem(drafts + slug);
      posts = posts.filter(post => post.url !== url);
      posts.unshift({...metadata, day: date, url});
    }
    delete form.dataset.dirty;
    show('library');
    list();
    notice.textContent = '已提交至 GitHub，等待 Pages 构建完成。';
  });
};
