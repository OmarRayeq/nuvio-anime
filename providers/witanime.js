// providers/witanime.js
// 1. Setup the Translator
const TMDB_API_KEY = "afab9a1cfcd043370e6a7ceb62949a8c"; 

// 2. Unpacker for the hidden video script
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

async function getStreams(tmdbId, mediaType, season, episode) {
    try {
        // Step A: Translate Nuvio's ID to the Anime Title
        const tmdbUrl = mediaType === 'movie' 
            ? `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${TMDB_API_KEY}`
            : `https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}`;
            
        const tmdbRes = await fetch(tmdbUrl);
        const tmdbData = await tmdbRes.json();
        const animeName = tmdbData.name || tmdbData.title;

        if (!animeName) throw new Error("TMDB Name not found.");

        // Step B: Search Witanime using the translated title
        const searchUrl = `https://witanime.you/?search_param=animes&s=${encodeURIComponent(animeName)}`;
        const searchRes = await fetch(searchUrl);
        const searchHtml = await searchRes.text();

        // Step C: Extract the specific anime page link from search results
        const animeLinkMatch = searchHtml.match(/<div class="anime-card-poster">\s*<div class="hover ehover6">\s*<a href="([^"]+)"/i);
        if (!animeLinkMatch) throw new Error("Anime not found on Witanime.");
        const animePageUrl = animeLinkMatch[1];

        // Step D: Open Anime Page & Find the exact Episode Link
        const animeRes = await fetch(animePageUrl);
        const animeHtml = await animeRes.text();
        
        const epNumber = episode || 1;
        const epRegex = new RegExp(`href="([^"]+-episode-${epNumber}/?)"`, "i");
        const epMatch = animeHtml.match(epRegex);
        if (!epMatch) throw new Error("Episode link not found.");
        const epUrl = epMatch[1];

        // Step E: Open Episode Page & Find Masukestin Iframe
        const epRes = await fetch(epUrl);
        const epHtml = await epRes.text();
        
        const base64Match = epHtml.match(/onclick="openEpisode\('([^']+)'\)"/);
        let iframeUrl = "";
        
        if (base64Match) {
            const decodedLink = Buffer.from(base64Match[1], 'base64').toString('utf-8');
            const decodedRes = await fetch(decodedLink);
            const decodedHtml = await decodedRes.text();
            const iframeMatch = decodedHtml.match(/src=["'](https:\/\/(?:masukestin\.com|streamwish\.[a-z]+)\/e\/[^"']+)["']/i);
            if (iframeMatch) iframeUrl = iframeMatch[1];
        }

        if (!iframeUrl) throw new Error("Masukestin iframe not found.");

        // Step F: Fetch Iframe, unpack script, and grab .m3u8 video file
        const iframeRes = await fetch(iframeUrl, { headers: { 'Referer': 'https://witanime.you/' } });
        const iframeHtml = await iframeRes.text();

        const evalMatch = iframeHtml.match(/eval\(function\(p,a,c,k,e,d\).*?\.split\('\|'\)\)\)/);
        if (!evalMatch) throw new Error("Eval script not found.");

        const unpacked = unpack(evalMatch[0]);
        const streamMatch = unpacked.match(/file\s*:\s*["'](https:\/\/[^"']+\.m3u8[^"']*)["']/);
        
        if (!streamMatch) throw new Error("m3u8 link not found inside unpacked script.");

        // Step G: Send the final video link back to Nuvio
        return [{
            name: "Witanime",
            title: "Auto",
            url: streamMatch[1],
            quality: "1080p"
        }];

    } catch (error) {
        console.error('[Witanime]', error.message);
        return [];
    }
}

module.exports = { getStreams };
