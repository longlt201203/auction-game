import type { Metadata } from "next";
import { BoxGenerator } from "@/components/boxes/box-generator";

export const metadata: Metadata = {
  title: "Box generator · Mystery Box Admin",
};

export default function BoxesAdminPage() {
  return <BoxGenerator />;
}
