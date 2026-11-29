import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Make My Marriage",
    short_name: "My Marriage",
    description: "Plan together. Celebrate together.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#722F43",
    icons: [
      {
        src: "/pwa-icon/192",
        type: "image/png",
        sizes: "192x192",
        purpose: "any",
      },
      {
        src: "/pwa-icon/512",
        type: "image/png",
        sizes: "512x512",
        purpose: "any",
      },
    ],
  };
}
