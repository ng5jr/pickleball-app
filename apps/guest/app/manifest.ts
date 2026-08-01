import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pickleball at Sea",
    short_name: "Pickleball",
    description: "Onboard pickleball scheduler, tournaments and ratings",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    orientation: "portrait",
  };
}
