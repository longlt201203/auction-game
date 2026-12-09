import type { Metadata } from "next";
import { BoxSizeForm } from "@/components/box-size/box-size-form";

export const metadata: Metadata = {
  title: "Box size · Mystery Box Admin",
};

export default function BoxSizeAdminPage() {
  return (
    <div className="mx-auto w-full max-w-xl">
      <BoxSizeForm />
    </div>
  );
}
