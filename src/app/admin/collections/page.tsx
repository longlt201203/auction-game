import type { Metadata } from "next";
import { CollectionManager } from "@/components/collections/collection-manager";

export const metadata: Metadata = {
  title: "Collections · Mystery Box Admin",
};

export default function CollectionsAdminPage() {
  return <CollectionManager />;
}
