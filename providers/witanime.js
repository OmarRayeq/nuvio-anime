const TMDB_API_KEY = afab9a1cfcd043370e6a7ceb62949a8c; 

function unpack(code) {
    let unpacked = code;
    try {
        const payload = code.match(/}\('(.*)', *(\d+), *(\d+), *'(.*?)'\.split\('\|'\)/);
        if (payload) {
            const p = payload[1];
            const a = parseInt(payload[2], 10);
            const k = payload[4].split('|');
            const e = c => (c < a ? '' : e(parseInt(c / a))) + ((c = c % a) > 35 ? String.fromCharCode(c + 29) : c.toString(36));
            unpacked = p.replace(/\b\w+\b/g, x => k[e(x)] || x);
        }
    } catch (err) {
        console.error("Unpacking failed");
    }
    return unpacked;
}

function getStreams(tmdbId, mediaType, season, episode) {
    const tmdbUrl = mediaType === 'movie' 
        ? 'https://api.themoviedb.org/3/movie/' + tmdbId + '?api_key=' + TMDB_API_KEY
        : 'https://api.themoviedb.org/3/tv/' + tmdbId + '?api_key=' + TMDB_API_KEY;

    return fetch(tmdbUrl)
        .then(res => res.json())
        .then(tmdbData => {
            const animeName = tmdbData.name || tmdbData.title;
            if (!animeName) throw new Error("TMDB Name not found.");

            const searchUrl = 'https://witanime.you/?search_param=animes&s=' + encodeURIComponent(animeName);
            return fetch(searchUrl);
        })
        .then(res => res.text())
        .then(searchHtml => {
            const animeLinkMatch = searchHtml.match(/<div class="anime-card-poster">\s*<div class="hover ehover6">\s*<a href="([^"]+)"/i);
            if (!animeLinkMatch) throw new Error("Anime not found on Witanime.");
            return fetch(animeLinkMatch[1]);
        })
        .then(res => res.text())
        .then(animeHtml => {
            const epNumber = episode || 1;
            const epRegex = new RegExp(`href="([^"]+-episode-${epNumber}/?)"`, "i");
            const epMatch = animeHtml.match(epRegex);
            if (!epMatch) throw new Error("Episode link not found.");
            return fetch(epMatch[1]);
        })
        .then(res => res.text())
        .then(epHtml => {
            const base64Match = epHtml.match(/onclick="openEpisode\('([^']+)'\)"/);
            if (!base64Match) throw new Error("Base64 iframe link not found.");
            
            // Use standard browser atob() instead of Buffer for mobile compatibility
            let decodedLink = atob(base64Match[1]);
            return fetch(decodedLink);
        })
        .then(res => res.text())
        .then(decodedHtml => {
            const iframeMatch = decodedHtml.match(/src=["'](https:\/\/(?:masukestin\.com|streamwish\.[a-z]+)\/e\/[^"']+)["']/i);
            if (!iframeMatch) throw new Error("Iframe URL not found.");
            return fetch(iframeMatch[1], { headers: { 'Referer': 'https://witanime.you/' } });
        })
        .then(res => res.text())
        .then(iframeHtml => {
            const evalMatch = iframeHtml.match(/eval\(function\(p,a,c,k,e,d\).*?\.split\('\|'\)\)\)/);
            if (!evalMatch) throw new Error("Eval script not found.");

            const unpacked = unpack(evalMatch[0]);
            const streamMatch = unpacked.match(/file\s*:\s*["'](https:\/\/[^"']+\.m3u8[^"']*)["']/);
            
            if (!streamMatch) throw new Error("m3u8 link not found inside unpacked script.");

            return [{
                name: "Witanime",
                title: "Auto",
                url: streamMatch[1],
                quality: "1080p"
            }];
        })
        .catch(error => {
            console.error('[Witanime]', error.message);
            return [];
        });
}

module.exports = { getStreams };
