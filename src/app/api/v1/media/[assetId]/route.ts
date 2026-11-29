import { mediaResource } from "@/server/http/media-http";
export const { get: GET, remove: DELETE } = mediaResource("organizer");
