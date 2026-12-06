import { userDb, requireUser, errorResponse } from "@/lib/platform/server";
import { syncCredits } from "@/lib/platform/credits";
import { summarizeBalances } from "@/lib/platform/balance";
export async function GET() {
  try {
    const user = await requireUser();
    await syncCredits(user.id);
    const { data, error } = await (await userDb())
      .from("credit_balances")
      .select("*")
      .eq("user_id", user.id);
    if (error) throw error;
    return Response.json(summarizeBalances(data), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
