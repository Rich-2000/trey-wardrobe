"use client";
import { Toaster } from "sonner";
import { useTheme } from "./theme";

export function AppToaster() {
  const { resolved } = useTheme();
  return <Toaster position="top-center" theme={resolved} richColors closeButton toastOptions={{ className: "!rounded-2xl !font-sans" }} />;
}
