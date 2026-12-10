import { redirect } from "next/navigation";

// old URL kept working for anyone with a saved link
export default function TryOnRedirect() {
  redirect("/fit-finder");
}
