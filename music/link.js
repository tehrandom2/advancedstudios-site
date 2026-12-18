/* The one place the song-to-video matching rule lives (spec section 4).
   Loaded by /music/ and by /music-videos/. It holds no list of songs, videos or slugs:
   it is given the radio's catalogue and the video channels, and works the pairs out from them. */
(function () {
  'use strict';
  var RADIO = 'https://radio.advancedstudios.net';
  var MEDIA = 'https://media.advancedstudios.net';
  var GAME = 'greytide';   // the project name the radio gives its game music

  // 4.1 the normal form of a title, an artist or an album name
  function key(s) {
    return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function words(hay, needle) { return !!needle && !!hay && (' ' + hay + ' ').indexOf(' ' + needle + ' ') >= 0; }

  // 4.3 order: newest first, ties keep file order
  function stamp(t) { var v = new Date(t.rendered_at || (t.date + 'T00:00:00')).getTime(); return isNaN(v) ? 0 : v; }

  // both open the radio on the player (?play=), never on an info card
  function trackUrl(slug) { return RADIO + '/site/?play=' + encodeURIComponent(slug); }
  // album: the album object; starts on its first track and plays on in order (info page only if it has no tracks)
  function albumUrl(album) {
    var first = album && album.tracks && album.tracks[0];
    return first ? trackUrl(first) : RADIO + '/site/#/album/' + encodeURIComponent(album && album.slug || '');
  }
  function videoUrl(id) { return '/music-videos/#' + id; }
  function posterUrl(id) { return MEDIA + '/' + id + '/poster.jpg'; }
  function coverUrl(path) { return RADIO + '/tracks/' + path; }

  function build(index, channels) {
    index = index || {}; channels = channels || {};
    var tracks = (index.tracks || []).slice(), albums = (index.albums || []).slice();
    var chans = channels.channels || [];
    var bySlug = new Map(), albumOf = new Map();
    tracks.forEach(function (t, i) { t._i = i; t._ts = stamp(t); bySlug.set(t.slug, t); t.album = null; });
    albums.forEach(function (a) {
      a.items = [];
      (a.tracks || []).forEach(function (s) { var t = bySlug.get(s); if (t) { a.items.push(t); if (!albumOf.has(s)) albumOf.set(s, a); } });
      a._ts = a.items.reduce(function (m, t) { return Math.max(m, t._ts); }, 0);
    });
    tracks.forEach(function (t) { t.album = albumOf.get(t.slug) || null; });
    var isGame = function (x) { return x.project === GAME; };
    var newest = function (x, y) { return (y._ts - x._ts) || ((x._i || 0) - (y._i || 0)); };
    var songs = tracks.filter(function (t) { return !isGame(t); }).sort(newest);
    albums.forEach(function (a, i) { a._i = i; });
    var lp = albums.filter(function (a) { return !isGame(a); }).sort(newest);
    var gameAlbums = albums.filter(isGame).sort(function (x, y) {
      if (x.slug === GAME && y.slug !== GAME) return -1;
      if (y.slug === GAME && x.slug !== GAME) return 1;
      return String(x.title).localeCompare(String(y.title));
    });

    // 4.4 videos
    var cand = new Map();   // title key -> songs (not game music)
    songs.forEach(function (t) { var k = key(t.title); if (!k) return; if (!cand.has(k)) cand.set(k, []); cand.get(k).push(t); });
    var videos = [];
    chans.forEach(function (ch, ci) {
      (ch.videos || []).forEach(function (v) {
        var o = {}; for (var p in v) o[p] = v[p];
        o.channel = ch; o.num = ci + 1; o.match = null; videos.push(o);
      });
    });
    videos.forEach(function (v) {
      var list = cand.get(key(v.title)) || [];
      var a = key(v.artist), b = key(v.album);
      var ok = list.filter(function (t) {
        if (!t.project) return false;
        var p = key(t.project);
        return words(a, p) || words(b, p) || words(p, a);
      });
      if (!ok.length) return;
      ok.sort(function (x, y) {
        return ((y.album ? 1 : 0) - (x.album ? 1 : 0)) || String(x.date).localeCompare(String(y.date)) || String(x.slug).localeCompare(String(y.slug));
      });
      v.match = { type: 'track', track: ok[0], album: ok[0].album };
    });
    videos.forEach(function (v) {   // rule 5: the full films
      if (v.match || !v.album) return;
      var ka = key(v.album); if (!ka) return;
      var count = new Map();
      videos.forEach(function (o) {
        if (o === v || !o.match || o.match.type !== 'track' || key(o.album) !== ka || !o.match.album) return;
        count.set(o.match.album, (count.get(o.match.album) || 0) + 1);
      });
      var best = null, n = 0;
      count.forEach(function (c, al) { if (c > n || (c === n && best && String(al.slug) < String(best.slug))) { best = al; n = c; } });
      if (best) v.match = { type: 'album', album: best };
    });
    var byTrack = new Map(), byAlbum = new Map();
    videos.forEach(function (v) {
      if (!v.match) return;
      if (v.match.type === 'track') { if (!byTrack.has(v.match.track.slug)) byTrack.set(v.match.track.slug, v); }
      else if (!byAlbum.has(v.match.album.slug)) byAlbum.set(v.match.album.slug, v);
    });
    return {
      songs: songs, albums: lp,
      game: { tracks: tracks.filter(isGame), albums: gameAlbums },
      videos: videos, byTrack: byTrack, byAlbum: byAlbum, written: index.written
    };
  }

  window.ASMusic = {
    key: key, build: build, trackUrl: trackUrl, albumUrl: albumUrl, radioHome: RADIO + '/site/',
    videoUrl: videoUrl, posterUrl: posterUrl, coverUrl: coverUrl, indexUrl: RADIO + '/tracks/index.json', channelsUrl: MEDIA + '/channels.json'
  };
})();
