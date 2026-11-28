import { planningResource } from "@/server/http/planning-http";

export const { GET, PATCH, DELETE } = planningResource("expenses");
