import type { Metadata } from "next";
import { RarityRatesForm } from "@/components/rarity/rarity-rates-form";

export const metadata: Metadata = {
  title: "Rarity rates · Mystery Box Admin",
};

export default function RarityRatesAdminPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <RarityRatesForm />
    </div>
  );
}
