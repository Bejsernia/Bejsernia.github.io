"""Build a static, root-hosted site from Markdown bundles and a profile."""
import json
import re
import shutil
from datetime import datetime
from email.utils import format_datetime
from pathlib import Path
from urllib.parse import quote, urljoin, urlsplit
from xml.etree import ElementTree as xml

import bleach
import markdown
from bs4 import BeautifulSoup
from jinja2 import Environment, FileSystemLoader, select_autoescape
from pygments.formatters import HtmlFormatter

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "dist"
BASE = "https://bejsernia.github.io"
TITLE = "Bejsernia's Blog"
PROFILE = json.loads((ROOT / "profile.json").read_text(encoding="utf-8"))
TRANSLATIONS = json.loads((ROOT / "translations.json").read_text(encoding="utf-8"))
ENV = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=select_autoescape())
ENV.globals.update(profile=PROFILE, title=TITLE, base=BASE, year=datetime.now().year)
ENV.globals["icons"] = json.loads((ROOT / "templates/icons.json").read_text(encoding="utf-8"))
ENV.globals["brands"] = {
    "google scholar": "googlescholar", "orcid": "orcid", "researchgate": "researchgate",
    "github": "github", "linkedin": "linkedin", "email": "email",
}
TAGS = set(bleach.sanitizer.ALLOWED_TAGS) | set(
    "p br h1 h2 h3 h4 h5 h6 hr pre img div span table thead tbody tr th td del sup sub".split()
)
ATTR = {"a": ["href", "title"], "img": ["src", "alt", "width", "height"],
        "*": ["class", "id"], "ol": ["start"]}


def slugify(text, separator="-"):
    return re.sub(r"[^\w\s-]", "", text.lower()).strip().replace(" ", separator)


ENV.filters["slug"] = slugify


def render_markdown(body, url):
    md = markdown.Markdown(extensions=["extra", "sane_lists", "toc", "codehilite"],
                           extension_configs={"toc": {"slugify": slugify},
                                              "codehilite": {"guess_lang": False}})
    html = bleach.clean(md.convert(body), tags=TAGS, attributes=ATTR, strip=True)
    soup = BeautifulSoup(html, "html.parser")
    for link in soup.select("a[href]"):
        if not link.get_text(strip=True) and not link.find("img"):
            link.string = "查看原文链接"
    for heading in soup.select("h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]"):
        heading["id"] = re.sub(r"_(\d+)$", r"-\1", heading["id"])
        if heading.name == "h1":
            heading.name = "h2"
    for img in soup.find_all("img"):
        src = img.get("src", "")
        if not src.startswith(("https://", "http://", "/")):
            img["src"] = urljoin(url, src)
        img["loading"] = "lazy"
        img["decoding"] = "async"
    for table in soup.find_all("table"):
        table.wrap(soup.new_tag("div", attrs={"class": "table-wrap"}))
    headings = [(h["id"], h.get_text(" ", strip=True)) for h in soup.select("h2[id], h3[id]")]
    return str(soup), headings, soup.get_text(" ", strip=True)


def load_posts():
    posts = []
    for path in (ROOT / "content").glob("*.md"):
        if not re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", path.stem):
            raise ValueError(f"Invalid post path: {path}")
        initial, header, body = path.read_text(encoding="utf-8").split("---\n", 2)
        meta = json.loads(header)
        if initial.strip():
            raise ValueError(f"Invalid front matter: {path}")
        if meta.get("draft"):
            continue
        url = f"/posts/{path.stem}/"
        html, headings, text = render_markdown(body, url)
        date = datetime.fromisoformat(meta["date"])
        post = dict(meta, slug=path.stem, url=url, html=html, headings=headings, text=text,
                    published=date, day=date.strftime("%Y.%m.%d"),
                    excerpt=meta.get("description") or text[:125],
                    minutes=max(1, round((len(re.findall(r"[\u4e00-\u9fff]", text)) / 450)
                                         + len(re.findall("[A-Za-z]+", text)) / 200)))
        posts.append(post)
    return sorted(posts, key=lambda p: p["published"], reverse=True)


def save(path, data):
    target = OUTPUT / path.lstrip("/")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(data, encoding="utf-8")


def page(url, view, **context):
    for english in (False, True):
        prefix = "/en" if english else ""
        lang = "en" if english else "zh"
        localized = dict(context, en=english, prefix=prefix, lang=lang)
        localized["t"] = lambda zh, en: en if english else zh
        localized["bio"] = PROFILE["bio_en" if english else "bio"]
        localized["heading"] = context.get("heading_en" if english else "heading", context.get("heading", ""))
        localized["url"] = url
        localized["other"] = url if english else "/en" + url
        localized["label"] = lambda term: TRANSLATIONS["terms"].get(term, term) if english else term
        if view == "paper":
            path = ROOT / "research" / f"{context['paper']['slug']}.{lang}.md"
            sections = path.read_text(encoding="utf-8").split("<!--results-->", 1)
            localized["sections"] = [render_markdown(section, url)[0] for section in sections]
        path = prefix + url + ("index.html" if url.endswith("/") else "")
        save(path, ENV.get_template(view + ".html").render(**localized))


def load_papers():
    papers = []
    for path in sorted((ROOT / "research").glob("*.json")):
        paper = json.loads(path.read_text(encoding="utf-8"))
        papers.append(dict(paper, slug=path.stem, url=f"/research/{path.stem}/"))
    return sorted(papers, key=lambda p: p["year"], reverse=True)


def feeds(posts):
    rss = xml.Element("rss", version="2.0")
    channel = xml.SubElement(rss, "channel")
    atom = xml.Element("feed", xmlns="http://www.w3.org/2005/Atom")
    for root in (channel, atom):
        xml.SubElement(root, "title").text = TITLE
    xml.SubElement(channel, "link").text = BASE + "/"
    xml.SubElement(channel, "description").text = PROFILE["bio"]
    xml.SubElement(atom, "id").text = BASE + "/"
    xml.SubElement(atom, "link", href=BASE + "/")
    xml.SubElement(atom, "link", href=BASE + "/atom.xml", rel="self")
    xml.SubElement(atom, "updated").text = max(
        (p.get("lastmod", p["date"]) for p in posts), default=datetime.now().astimezone().isoformat()
    )
    xml.SubElement(xml.SubElement(atom, "author"), "name").text = PROFILE["name"]
    for post in posts:
        link = BASE + post["url"]
        item = xml.SubElement(channel, "item")
        entry = xml.SubElement(atom, "entry")
        for root in (item, entry):
            xml.SubElement(root, "title").text = post["title"]
        xml.SubElement(item, "guid").text = link
        xml.SubElement(item, "link").text = link
        xml.SubElement(item, "pubDate").text = format_datetime(post["published"])
        content = BeautifulSoup(post["html"], "html.parser")
        for element in content.select("[src], [href]"):
            attr = "src" if element.has_attr("src") else "href"
            element[attr] = urljoin(link, element[attr])
        xml.SubElement(item, "description").text = str(content)
        xml.SubElement(entry, "id").text = link
        xml.SubElement(entry, "link", href=link)
        xml.SubElement(entry, "updated").text = post.get("lastmod", post["date"])
        xml.SubElement(entry, "published").text = post["date"]
        xml.SubElement(entry, "content", type="html").text = str(content)
    for path, root in (("rss.xml", rss), ("atom.xml", atom)):
        save(path, xml.tostring(root, encoding="unicode", xml_declaration=True))


def build():
    posts = load_posts()
    for post in posts:
        post["title_en"] = TRANSLATIONS["posts"].get(post["slug"], post["title"])
    papers = load_papers()
    for link in PROFILE["links"]:
        url = urlsplit(link["url"])
        if url.scheme != "https" or not url.hostname:
            raise ValueError(f"Invalid profile link: {link['label']}")
    if OUTPUT.is_symlink():
        raise ValueError("dist must be a local directory")
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)
    shutil.copytree(ROOT / "static", OUTPUT)
    save("admin/index.html", ENV.get_template("admin.html").render())
    save("code.css", HtmlFormatter(style="native").get_style_defs(".codehilite"))
    save(".nojekyll", "")
    page("/", "home", posts=posts[:5], papers=papers[:3])
    page("/research/", "research", papers=papers, heading="研究成果", heading_en="Research")
    for paper in papers:
        page(paper["url"], "paper", paper=paper, heading=paper["title"], heading_en=paper["title_en"])
    page("/posts/", "archive", posts=posts, heading="博客归档", heading_en="Blog archive")
    page("/404.html", "404", heading="页面未找到", heading_en="Page not found")
    page("/fedishare.html", "fedishare", heading="分享到 Mastodon", heading_en="Share on Mastodon")
    for index, post in enumerate(posts):
        tags = set(post.get("tags", []))
        related = [p for p in posts if p != post and tags.intersection(p.get("tags", []))]
        related.sort(key=lambda p: len(tags.intersection(p["tags"])), reverse=True)
        page(post["url"], "article", post=post, heading=post["title"], heading_en=post["title_en"],
             related=related[:3],
             newer=posts[index - 1] if index else None,
             older=posts[index + 1] if index < len(posts) - 1 else None)
    for key, title in (("tags", "标签"), ("categories", "分类")):
        terms = {}
        for post in posts:
            for term in post.get(key, []):
                group = terms.setdefault(slugify(term), {"label": term, "posts": []})
                if post not in group["posts"]:
                    group["posts"].append(post)
        for term, matches in terms.items():
            if not term:
                raise ValueError("Empty taxonomy slug")
            page(f"/{key}/{term}/", "archive", posts=matches["posts"], heading=matches["label"],
                 heading_en=TRANSLATIONS["terms"].get(matches["label"], matches["label"]))
        page(f"/{key}/", "terms", terms=terms, key=key, heading=title,
             heading_en="Tags" if key == "tags" else "Categories")
    for i in range(1, (len(posts) + 4) // 5 + 1):
        page(f"/page/{i}/", "archive", posts=posts[(i - 1) * 5:i * 5], heading=f"博客 · 第 {i} 页",
             heading_en=f"Blog · Page {i}")
    fields = ("title", "title_en", "url", "date", "day", "text", "tags", "categories")
    save("search.json", json.dumps([{k: p.get(k) for k in fields} for p in posts], ensure_ascii=False))
    save("research.json", json.dumps(papers, ensure_ascii=False))
    feeds(posts)
    sitemap = xml.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for path in sorted(OUTPUT.rglob("index.html")):
        relative = path.parent.relative_to(OUTPUT).as_posix()
        if relative != "admin":
            url = "/" if relative == "." else f"/{relative}/"
            xml.SubElement(xml.SubElement(sitemap, "url"), "loc").text = BASE + quote(url)
    save("sitemap.xml", xml.tostring(sitemap, encoding="unicode", xml_declaration=True))
    save("robots.txt", f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
    print(f"Published {len(posts)} posts in {OUTPUT}")


if __name__ == "__main__":
    build()
