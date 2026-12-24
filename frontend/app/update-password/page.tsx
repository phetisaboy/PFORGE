import { redirect } from "next/navigation";

export default function DisabledPasswordRoute(): never {
  redirect("/login");
}
