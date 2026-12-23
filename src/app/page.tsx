import { LandingHero } from "@/components/landing/LandingHero";
import { LandingSections } from "@/components/landing/LandingSections";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#FFFFFF] text-[#1D1D1F]">
      <LandingHero />
      <LandingSections />
    </main>
  );
}