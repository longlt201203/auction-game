import type { Metadata } from "next";
import { ItemCatalog } from "@/components/items/item-catalog";

export const metadata: Metadata = {
  title: "Item catalog · Mystery Box Admin",
};

export default function ItemsAdminPage() {
  return <ItemCatalog />;
}
