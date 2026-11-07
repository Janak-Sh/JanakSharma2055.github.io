/* Homepage: latest posts (as cards) + right-rail "Recently Updated" and "Tags". */
(function () {
  var mount = document.getElementById('writing-list');
  var recentMount = document.getElementById('recent-list');
  var tagMount = document.getElementById('tag-cloud');
  if (!mount && !recentMount && !tagMount) return;

  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function fmt(iso) {
    var p = iso.split('-');
    return MONTHS[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10) + ', ' + p[0];
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function card(p) {
    var url = p.url || ('post.html?p=' + encodeURIComponent(p.slug));
    return '<li>' +
      '<a class="wl" href="' + url + '"><span class="wtitle">' + esc(p.title) + '</span></a>' +
      '<p class="wsum">' + esc(p.summary) + '</p>' +
      '<div class="wmeta"><span class="wdate">' + fmt(p.date) + '</span>' +
      '<span class="cat">' + esc(p.category) + '</span></div>' +
    '</li>';
  }

  fetch('posts/posts.json')
    .then(function (r) { return r.json(); })
    .then(function (posts) {
      if (mount) mount.innerHTML = posts.slice(0, 5).map(card).join('');

      if (recentMount) {
        recentMount.innerHTML = posts.slice(0, 5).map(function (p) {
          return '<li><a href="' + esc(p.url || ('post.html?p=' + encodeURIComponent(p.slug))) + '">' + esc(p.title) + '</a></li>';
        }).join('');
      }

      if (tagMount) {
        var cats = posts.map(function (p) { return p.category; })
          .filter(function (c, i, a) { return a.indexOf(c) === i; });
        tagMount.innerHTML = cats.map(function (c) {
          return '<a href="blog.html">' + esc(c) + '</a>';
        }).join('');
      }
    })
    .catch(function () {
      if (mount) mount.innerHTML = '<li><p class="wsum">Unable to load posts.</p></li>';
    });
})();
