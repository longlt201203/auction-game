import type { Metadata } from "next";
import { CategoryManager } from "@/components/categories/category-manager";

export const metadata: Metadata = {
  title: "Categories · Mystery Box Admin",
};

export default function CategoriesAdminPage() {
  return <CategoryManager />;
}
