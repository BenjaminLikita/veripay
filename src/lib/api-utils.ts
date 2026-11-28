import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DuplicateFundingTxError, SupabaseConfigError } from "@/lib/supabase";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function formatZodError(error: ZodError): {
  error: string;
  issues: Array<{ path: string; message: string }>;
} {
  const issues = error.issues.map((issue) => ({
    path: issue.path.join(".") || "body",
    message: issue.message,
  }));
  const firstMessage = issues[0]?.message ?? "Invalid request payload.";
  return {
    error: firstMessage,
    issues,
  };
}

export function apiErrorResponse(error: unknown, fallbackStatus = 500) {
  if (error instanceof ZodError) {
    return NextResponse.json(formatZodError(error), { status: 400 });
  }
  if (error instanceof SupabaseConfigError) {
    return NextResponse.json(
      { error: error.message, code: "SUPABASE_NOT_CONFIGURED" },
      { status: 503 }
    );
  }
  if (error instanceof DuplicateFundingTxError) {
    return NextResponse.json(
      { error: error.message, code: "DUPLICATE_FUNDING_TX" },
      { status: 409 }
    );
  }

  const message =
    error instanceof Error ? error.message : "Unexpected server error.";
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
