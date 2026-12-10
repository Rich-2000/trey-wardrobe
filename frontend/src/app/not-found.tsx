import type { Metadata } from "next";
import StoreLayout from "./(store)/layout";
import { NotFoundContent } from "@/components/store/NotFoundContent";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Unknown URLs land here (outside the store route group), so wrap them in the store's own chrome. */
export default function NotFound() {
  return (
    <StoreLayout>
      <NotFoundContent />
    </StoreLayout>
  );
}
