import type { Metadata } from "next";
import { RarityValueRangesForm } from "@/components/rarity/rarity-value-ranges-form";

export const metadata: Metadata = {
  title: "Rarity values · Mystery Box Admin",
};

export default function RarityValuesAdminPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <RarityValueRangesForm />
    </div>
  );
}
