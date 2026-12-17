import type { Metadata } from "next";
import CareerTargetsDashboard from "@/components/CareerTargetsDashboard";

export const metadata: Metadata = {
  title: "Career Apply Hub",
  description: "Software Engineer job emails, tech companies, and direct application portals.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ApplyPage() {
  return <CareerTargetsDashboard />;
}
