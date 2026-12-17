import { redirect } from "next/navigation";
import { visibleSubjects } from "@/lib/content";

export default function LibraryIndex() {
  redirect(`/library/${visibleSubjects()[0].slug}`);
}
