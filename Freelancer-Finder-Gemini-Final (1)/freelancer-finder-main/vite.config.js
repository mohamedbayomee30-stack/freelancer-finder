import { defineConfig } from "vite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

// Build every existing HTML page so production keeps the current multi-page UI.
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(root, "index.html"),
        jobRequest: resolve(root, "job-request.html"),
        freelancerProfile: resolve(root, "freelancer-profile.html"),
        freelancerPublicProfile: resolve(root, "freelancer-public-profile.html"),
        adminDashboard: resolve(root, "admin-dashboard.html"),
        freelancerOnboarding: resolve(root, "freelancer-onboarding.html"),
        clientDashboard: resolve(root, "client-dashboard.html"),
        clientFreelancers: resolve(root, "client-freelancers.html"),
        clientProjects: resolve(root, "client-projects.html"),
        clientOffers: resolve(root, "client-offers.html"),
        clientChats: resolve(root, "client-chats.html"),
        freelancerPortfolio: resolve(root, "freelancer-portfolio.html"),
        freelancerOpportunities: resolve(root, "freelancer-opportunities.html"),
        freelancerMessages: resolve(root, "freelancer-messages.html"),
        freelancerAccount: resolve(root, "freelancer-account.html"),
        community: resolve(root, "community.html")
      }
    }
  }
});
