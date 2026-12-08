/**
 * Search for a GIF using the configured Klipy API key.
 * Return null when the provider is unavailable or has no valid results.
 */
const searchGif = async function (query, key = process.env.KLIPY_API_KEY) {
    if (!key || typeof query !== "string" || !query.trim()) {
        return null;
    }

    try {
        const url = new URL("https://api.klipy.com/v2/search");
        url.search = new URLSearchParams({
            q: query,
            key,
            limit: "20",
            contentfilter: "high",
            random: "1"
        });

        const response = await fetch(url, {
            signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) {
            return null;
        }

        const data = await response.json();
        if (!Array.isArray(data.results)) {
            return null;
        }

        const candidates = [];
        for (const result of data.results) {
            if (result?.itemurl === "https://klipy.com/gifs/hatsune-miku-diddy") {
                continue;
            }
            const media = result?.media_formats?.gif?.url;
            if (typeof media !== "string" || !media.startsWith("https://")) {
                continue;
            }
            let link = result.itemurl;
            if (typeof link !== "string" || !link.startsWith("https://")) {
                link = media;
            }
            candidates.push({ url: link, shortURL: media });
        }

        if (!candidates.length) {
            return null;
        }
        return candidates[Math.floor(Math.random() * candidates.length)];
    } catch (error) {
        // Do not log request URLs, which contain the provider key.
        return null;
    }
};

module.exports = {
    searchGif
};
