const videoId = /^[A-Za-z0-9_-]{11}$/;
const youtubeHosts = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
]);

export function youtubeId(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return;
  let id: string | undefined | null;
  if (url.hostname === "youtu.be") {
    id = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1];
  } else if (youtubeHosts.has(url.hostname)) {
    id =
      url.pathname === "/watch" && url.searchParams.getAll("v").length === 1
        ? url.searchParams.get("v")
        : /^\/(?:embed|live|shorts)\/([A-Za-z0-9_-]{11})\/?$/.exec(
            url.pathname,
          )?.[1];
  } else if (url.hostname === "www.youtube-nocookie.com") {
    id = /^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1];
  }
  return id && videoId.test(id) ? id : undefined;
}

export const youtubeWatch = (id: string) =>
  "https://www.youtube.com/watch?v=" + id;
export const youtubeEmbed = (id: string) =>
  "https://www.youtube-nocookie.com/embed/" + id;
