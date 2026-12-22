export { draftCampaignRecommendationHandler as POST } from "@/features/marketing/server";
// The search takes up to 13 seconds, then follow at most four AI answers of 10 seconds each.
export const maxDuration = 60;
