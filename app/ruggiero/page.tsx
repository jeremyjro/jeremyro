import type { Metadata } from "next";
import RuggieroHero from "./ruggiero-hero";

export const metadata: Metadata = {
  title: "Jeremy Ro",
  robots: { index: false, follow: false },
};

export default function RuggieroPage() {
  return <RuggieroHero />;
}
