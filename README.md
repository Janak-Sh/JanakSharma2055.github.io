# sharmajanak.com.np — Janak Sharma's portfolio

A fast, dependency-free **static** portfolio site. No build step, no framework:
plain HTML + CSS + a little vanilla JavaScript. Blog posts are written in
Markdown and rendered in the browser with [marked](https://marked.js.org/),
[highlight.js](https://highlightjs.org/), and [KaTeX](https://katex.org/)
(all vendored locally under `vendor/`, so there are no CDN dependencies).

## Structure

```
.
├── index.html                  # home (hero, about, skills, experience, projects, writing, learning)
├── blog.html                   # all posts, with category filters
├── post.html                   # renders a single post from ?p=<slug>
├── css/styles.css              # the entire design system (light + dark)
├── js/
│   ├── site.js                 # theme toggle, nav shadow, scroll reveals
│   ├── home.js                 # latest posts on the home page
│   ├── blog.js                 # blog index + filters
│   └── post.js                 # loads + renders a Markdown post
├── posts/
│   ├── posts.json              # the post manifest (metadata for every post)
│   └── <slug>/index.md         # one folder per post (+ any local images)
├── tutorials/                  # "Learning" — from-the-ground-up courses
│   └── deep-learning/
│       ├── index.html          # chapter list for the topic
│       └── chapter-1-*.html    # a chapter (copy this as a template)
├── vendor/                     # marked, highlight.js, KaTeX (offline copies)
├── assets/                     # avatar, résumé PDFs, post images
├── CNAME                       # custom domain
└── .nojekyll                   # tell GitHub Pages NOT to run Jekyll
```

## Add a blog post

1. Create `posts/<slug>/index.md` and write the post in Markdown.
   Put the post's images in its own folder, `posts/<slug>/images/`, and reference
   them relatively — e.g. `![alt](images/fig.png)`. (The renderer resolves relative
   paths against the post's folder, so images stay co-located with the post.)
2. Add an entry to the **top** of `posts/posts.json`:

   ```json
   {
     "slug": "my-new-post",
     "title": "My New Post",
     "date": "2026-07-21",
     "category": "Backend",
     "summary": "One-sentence description shown in the list.",
     "math": false
   }
   ```

   Set `"math": true` if the post uses `$…$` / `$$…$$` LaTeX.
That's it — the home page and blog index pick it up automatically.

## Add a "Learning" chapter

1. Copy `tutorials/deep-learning/chapter-1-what-is-a-neuron.html` to a new file.
2. Update the `<title>`, the eyebrow/`h1`, and write the lesson inside `.post-body`
   using plain HTML (`<h2>`/`<h3>`, `<p>`, `<pre><code>`, `<blockquote>`). Math works
   with `\( … \)` / `$ … $` (inline) and `$$ … $$` (display) via KaTeX.
3. Add a `<li>` for the chapter in that topic's `index.html`.

To start a whole new topic, duplicate the `tutorials/deep-learning/` folder and
add a `<a class="course">` card for it in the **Learning** section of `index.html`.

## Things to personalise

Placeholder content is marked with `<!-- TEMPLATE ... -->` / `<!-- EDIT ... -->`
comments — replace before sharing the site:

- **Education** block in the left sidebar of `index.html` (degree, institution, year).
- **Experience** and **Projects** sections in `index.html` (real roles and projects).

## Local preview

```
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deployment

Every push to `main` is published to GitHub Pages by
`.github/workflows/pages-deploy.yml` (it just uploads the repo as-is — no build).
In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.

## License

Published under the [MIT](LICENSE) License.
